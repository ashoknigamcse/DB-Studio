package com.dbstudio.dataimport;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.dataimport.ImportModels.ImportFormat;
import com.dbstudio.dataimport.ImportModels.ImportJobStatusResponse;
import com.dbstudio.dataimport.ImportModels.ImportMode;
import com.dbstudio.dataimport.ImportModels.JobStatus;
import com.dbstudio.dataimport.ImportModels.StartImportRequest;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.schema.SchemaDdlModels.ColumnDefinitionDto;
import com.dbstudio.schema.SchemaDdlModels.CreateTableRequest;
import com.dbstudio.schema.SchemaDdlService;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Service
public class ImportJobService {

    private static final int DEFAULT_BATCH_SIZE = 2000;

    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;
    private final SchemaDdlService schemaDdlService;
    private final DbFileService dbFileService;
    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private final Map<String, ImportJob> jobs = new ConcurrentHashMap<>();

    public ImportJobService(ConnectionService connectionService, DialectFactory dialectFactory,
                             SchemaDdlService schemaDdlService, DbFileService dbFileService) {
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
        this.schemaDdlService = schemaDdlService;
        this.dbFileService = dbFileService;
    }

    public String startImport(Long connectionId, MultipartFile file, StartImportRequest req) {
        Path tempFile;
        try {
            tempFile = Files.createTempFile("dbstudio-import-", "-" + safeName(file.getOriginalFilename()));
            file.transferTo(tempFile);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to stage uploaded file: " + e.getMessage(), e);
        }

        String jobId = UUID.randomUUID().toString();
        ImportJob job = new ImportJob(jobId);
        jobs.put(jobId, job);

        executor.submit(() -> runImport(connectionId, tempFile, file.getOriginalFilename(), req, job));
        return jobId;
    }

    public ImportJobStatusResponse getStatus(String jobId) {
        ImportJob job = jobs.get(jobId);
        if (job == null) {
            throw new EntityNotFoundException("Import job not found: " + jobId);
        }
        return new ImportJobStatusResponse(job.id, job.status, job.processedRows.get(), job.insertedRows.get(),
                job.errorRows.get(), List.copyOf(job.sampleErrors), job.elapsedMs(), job.failureMessage);
    }

    private void runImport(Long connectionId, Path tempFile, String originalFilename, StartImportRequest req, ImportJob job) {
        int batchSize = req.batchSize() != null ? Math.max(100, Math.min(req.batchSize(), 5000)) : DEFAULT_BATCH_SIZE;
        try {
            if (req.mode() == ImportMode.CREATE_NEW) {
                schemaDdlService.createTable(connectionId, new CreateTableRequest(req.schema(), req.targetTable(), req.columns()));
            }

            SavedConnection entity = connectionService.findEntity(connectionId);
            DbDialect dialect = dialectFactory.get(entity.getEngine());
            String qualifiedTable = req.schema() != null && !req.schema().isBlank()
                    ? dialect.quoteIdentifier(req.schema()) + "." + dialect.quoteIdentifier(req.targetTable())
                    : dialect.quoteIdentifier(req.targetTable());

            List<ColumnDefinitionDto> columns = req.columns();
            String columnList = columns.stream().map(c -> dialect.quoteIdentifier(c.name()))
                    .reduce((a, b) -> a + ", " + b).orElseThrow();
            String placeholders = columns.stream().map(c -> "?").reduce((a, b) -> a + ", " + b).orElseThrow();
            String insertSql = "INSERT INTO " + qualifiedTable + " (" + columnList + ") VALUES (" + placeholders + ")";

            ImportFormat format = req.options() != null && req.options().format() != null
                    ? req.options().format() : ImportFileFormat.guessFormat(originalFilename);
            boolean skipFirstRow = ImportFileFormat.emitsSyntheticHeader(format) || req.hasHeaderRow();

            boolean isFileDatabase = format == ImportFormat.SQLITE || format == ImportFormat.ACCESS;

            try (Connection conn = connectionService.openConnection(connectionId);
                 SourceHandle handle = openSource(format, tempFile, originalFilename, req)) {
                conn.setAutoCommit(false);
                RowSource source = handle.rowSource();
                try (PreparedStatement stmt = conn.prepareStatement(insertSql)) {
                    int[] pending = {0};
                    boolean[] first = {true};
                    source.forEachRow(row -> {
                        if ((skipFirstRow || isFileDatabase) && first[0]) {
                            first[0] = false;
                            return true; // skip header row
                        }
                        first[0] = false;
                        job.processedRows.incrementAndGet();
                        try {
                            bindRow(stmt, columns, row);
                            stmt.addBatch();
                            pending[0]++;
                            if (pending[0] >= batchSize) {
                                flushBatch(stmt, conn, job, pending);
                            }
                        } catch (Exception e) {
                            job.addError("Row " + job.processedRows.get() + ": " + e.getMessage());
                        }
                        return true;
                    });
                    if (pending[0] > 0) {
                        flushBatch(stmt, conn, job, pending);
                    }
                }
            }

            job.status = JobStatus.COMPLETED;
        } catch (Exception e) {
            job.status = JobStatus.FAILED;
            job.failureMessage = e.getMessage();
        } finally {
            job.finishedAt = System.currentTimeMillis();
            try {
                Files.deleteIfExists(tempFile);
            } catch (IOException ignored) {
            }
        }
    }

    /** Bundles a RowSource with whatever underlying resource (stream or JDBC connection) backs it, so both close together. */
    private record SourceHandle(RowSource rowSource, AutoCloseable underlying) implements AutoCloseable {
        @Override
        public void close() throws Exception {
            underlying.close();
        }
    }

    private SourceHandle openSource(ImportFormat format, Path tempFile, String originalFilename, StartImportRequest req) throws Exception {
        if (format == ImportFormat.SQLITE || format == ImportFormat.ACCESS) {
            String sourceTable = req.options() != null ? req.options().sourceTable() : null;
            if (sourceTable == null || sourceTable.isBlank()) {
                throw new IllegalArgumentException(format + " import requires options.sourceTable");
            }
            Connection sourceConn = dbFileService.open(tempFile, format);
            return new SourceHandle(new DbFileTableRowSource(sourceConn, sourceTable), sourceConn);
        }
        InputStream in = Files.newInputStream(tempFile);
        return new SourceHandle(ImportFileFormat.sourceFor(originalFilename, in, req.options()), in);
    }

    private void flushBatch(PreparedStatement stmt, Connection conn, ImportJob job, int[] pending) {
        try {
            int[] results = stmt.executeBatch();
            conn.commit();
            for (int r : results) {
                if (r >= 0 || r == java.sql.Statement.SUCCESS_NO_INFO) {
                    job.insertedRows.incrementAndGet();
                }
            }
        } catch (SQLException e) {
            job.addError("Batch failed: " + e.getMessage());
            try {
                conn.rollback();
            } catch (SQLException ignored) {
            }
        } finally {
            pending[0] = 0;
        }
    }

    private void bindRow(PreparedStatement stmt, List<ColumnDefinitionDto> columns, List<String> row) throws SQLException {
        for (int i = 0; i < columns.size(); i++) {
            String raw = i < row.size() ? row.get(i) : null;
            stmt.setObject(i + 1, parseValue(raw, columns.get(i).type()));
        }
    }

    private Object parseValue(String raw, String type) {
        if (raw == null || raw.isBlank()) return null;
        String v = raw.trim();
        try {
            return switch (type.toUpperCase()) {
                case "INTEGER", "INT" -> Integer.parseInt(v);
                case "BIGINT" -> Long.parseLong(v);
                case "DECIMAL", "NUMERIC", "FLOAT", "DOUBLE" -> new BigDecimal(v);
                case "BOOLEAN", "BOOL" -> Boolean.parseBoolean(v);
                case "DATE" -> Date.valueOf(v);
                case "TIMESTAMP", "DATETIME" -> Timestamp.valueOf(v.replace("T", " "));
                default -> v;
            };
        } catch (Exception e) {
            throw new IllegalArgumentException("Cannot parse '" + raw + "' as " + type);
        }
    }

    private String safeName(String name) {
        if (name == null) return "upload";
        return name.replaceAll("[^a-zA-Z0-9._-]", "_");
    }
}
