package com.dbstudio.sync;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.dialect.ColumnDefinition;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.entity.SyncJob;
import com.dbstudio.repository.SyncJobRepository;
import com.dbstudio.schema.SchemaIntrospectionService;
import com.dbstudio.schema.SchemaModels.TableSummary;
import com.dbstudio.sync.SyncDtos.SyncJobResponse;
import com.dbstudio.sync.SyncDtos.SyncRequest;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Copies whole tables from any connected source database into the built-in local H2
 * database, streaming rows in batches so the copy is not bound by JVM heap size. */
@Service
public class SyncService {

    private static final int BATCH_SIZE = 1000;

    private final SyncJobRepository jobRepository;
    private final ConnectionService connectionService;
    private final SchemaIntrospectionService introspectionService;
    private final DialectFactory dialectFactory;

    public SyncService(SyncJobRepository jobRepository, ConnectionService connectionService,
                        SchemaIntrospectionService introspectionService, DialectFactory dialectFactory) {
        this.jobRepository = jobRepository;
        this.connectionService = connectionService;
        this.introspectionService = introspectionService;
        this.dialectFactory = dialectFactory;
    }

    public List<SyncJobResponse> listJobs() {
        return jobRepository.findAll().stream().map(this::toResponse).collect(Collectors.toList());
    }

    public List<SyncJobResponse> sync(SyncRequest req) {
        List<String> tables = req.tables();
        if (tables == null || tables.isEmpty()) {
            // Excludes only views rather than allow-listing "TABLE" - H2 (now a valid sync source too, for
            // syncing back) reports its own tables as "BASE TABLE", not "TABLE".
            tables = introspectionService.listTables(req.sourceConnectionId(), req.sourceSchema()).stream()
                    .filter(t -> !"VIEW".equalsIgnoreCase(t.type()))
                    .map(TableSummary::name)
                    .collect(Collectors.toList());
        }
        Long destinationId = req.destinationConnectionId() != null ? req.destinationConnectionId() : connectionService.localDatabaseConnectionId();
        List<SyncJobResponse> results = new ArrayList<>();
        for (String table : tables) {
            SyncJob job = jobRepository
                    .findBySourceConnectionIdAndSourceSchemaAndSourceTableAndDestinationConnectionId(
                            req.sourceConnectionId(), req.sourceSchema(), table, destinationId)
                    .orElseGet(() -> {
                        SyncJob j = new SyncJob();
                        j.setSourceConnectionId(req.sourceConnectionId());
                        j.setSourceSchema(req.sourceSchema());
                        j.setSourceTable(table);
                        j.setDestinationTable(table);
                        j.setDestinationConnectionId(destinationId);
                        return j;
                    });
            results.add(runSync(job));
        }
        return results;
    }

    public SyncJobResponse rerun(Long jobId) {
        SyncJob job = jobRepository.findById(jobId).orElseThrow(() -> new EntityNotFoundException("Sync job not found: " + jobId));
        return runSync(job);
    }

    public void delete(Long jobId) {
        if (!jobRepository.existsById(jobId)) {
            throw new EntityNotFoundException("Sync job not found: " + jobId);
        }
        jobRepository.deleteById(jobId);
    }

    private SyncJobResponse runSync(SyncJob job) {
        // Falls back to the default local database for jobs created before a per-job destination existed.
        // The destination no longer has to be the local H2 database at all - "sync back" (local -> the
        // original server, or any connection -> any other) works the same way, just resolving the
        // destination's own dialect instead of always assuming H2.
        Long destConnectionId = job.getDestinationConnectionId() != null
                ? job.getDestinationConnectionId()
                : connectionService.localDatabaseConnectionId();
        SavedConnection sourceEntity = connectionService.findEntity(job.getSourceConnectionId());
        SavedConnection destEntity = connectionService.findEntity(destConnectionId);
        DbDialect sourceDialect = dialectFactory.get(sourceEntity.getEngine());
        DbDialect destDialect = dialectFactory.get(destEntity.getEngine());
        String destSchema = destDialect.defaultSchema(destEntity.getUsername());
        String qualifiedDest = destSchema != null && !destSchema.isBlank()
                ? destDialect.quoteIdentifier(destSchema) + "." + destDialect.quoteIdentifier(job.getDestinationTable())
                : destDialect.quoteIdentifier(job.getDestinationTable());

        String qualifiedSource = job.getSourceSchema() != null && !job.getSourceSchema().isBlank()
                ? sourceDialect.quoteIdentifier(job.getSourceSchema()) + "." + sourceDialect.quoteIdentifier(job.getSourceTable())
                : sourceDialect.quoteIdentifier(job.getSourceTable());

        try (Connection src = connectionService.openConnection(job.getSourceConnectionId());
             Connection dest = connectionService.openConnection(destConnectionId)) {

            Set<String> primaryKeys = new HashSet<>();
            DatabaseMetaData srcMeta = src.getMetaData();
            try (ResultSet rs = srcMeta.getPrimaryKeys(src.getCatalog(), job.getSourceSchema(), job.getSourceTable())) {
                while (rs.next()) {
                    primaryKeys.add(rs.getString("COLUMN_NAME"));
                }
            }

            long rowCount;
            try (Statement srcStmt = src.createStatement()) {
                srcStmt.setFetchSize(BATCH_SIZE);
                try (ResultSet rs = srcStmt.executeQuery("SELECT * FROM " + qualifiedSource)) {
                    ResultSetMetaData rsMeta = rs.getMetaData();
                    List<ColumnDefinition> columns = toColumnDefinitions(rsMeta, primaryKeys);

                    try (Statement destStmt = dest.createStatement()) {
                        destStmt.execute("DROP TABLE IF EXISTS " + qualifiedDest);
                        destStmt.execute(destDialect.createTableSql(destSchema, job.getDestinationTable(), columns));
                    }

                    String insertSql = buildInsertSql(qualifiedDest, destDialect, columns);
                    dest.setAutoCommit(false);
                    rowCount = 0;
                    try (PreparedStatement insert = dest.prepareStatement(insertSql)) {
                        int colCount = rsMeta.getColumnCount();
                        while (rs.next()) {
                            for (int i = 1; i <= colCount; i++) {
                                insert.setObject(i, rs.getObject(i));
                            }
                            insert.addBatch();
                            rowCount++;
                            if (rowCount % BATCH_SIZE == 0) {
                                insert.executeBatch();
                            }
                        }
                        insert.executeBatch();
                        dest.commit();
                    } catch (SQLException e) {
                        dest.rollback();
                        throw e;
                    }
                }
            }

            job.setLastSyncedAt(Instant.now());
            job.setLastRowCount(rowCount);
            job.setLastError(null);
            return toResponse(jobRepository.save(job));
        } catch (SQLException e) {
            job.setLastError(e.getMessage());
            jobRepository.save(job);
            throw new IllegalStateException("Sync failed for " + job.getSourceTable() + ": " + e.getMessage(), e);
        }
    }

    private List<ColumnDefinition> toColumnDefinitions(ResultSetMetaData meta, Set<String> primaryKeys) throws SQLException {
        List<ColumnDefinition> columns = new ArrayList<>();
        for (int i = 1; i <= meta.getColumnCount(); i++) {
            String name = meta.getColumnLabel(i);
            ColumnDefinition col = new ColumnDefinition();
            col.setName(name);
            col.setNullable(meta.isNullable(i) != ResultSetMetaData.columnNoNulls);
            col.setPrimaryKey(primaryKeys.contains(name));
            col.setAutoIncrement(false); // rows are copied with explicit values, including any source id column
            applyGenericType(col, meta.getColumnType(i), meta.getPrecision(i), meta.getScale(i));
            columns.add(col);
        }
        return columns;
    }

    private void applyGenericType(ColumnDefinition col, int sqlType, int precision, int scale) {
        switch (sqlType) {
            case Types.INTEGER, Types.SMALLINT, Types.TINYINT -> col.setType("INTEGER");
            case Types.BIGINT -> col.setType("BIGINT");
            case Types.FLOAT, Types.REAL, Types.DOUBLE -> col.setType("DOUBLE");
            case Types.DECIMAL, Types.NUMERIC -> {
                col.setType("NUMERIC");
                col.setPrecision(precision > 0 && precision <= 38 ? precision : 18);
                col.setScale(scale >= 0 && scale <= col.getPrecision() ? scale : 2);
            }
            case Types.BOOLEAN, Types.BIT -> col.setType("BOOLEAN");
            case Types.DATE -> col.setType("DATE");
            case Types.TIMESTAMP, Types.TIMESTAMP_WITH_TIMEZONE -> col.setType("TIMESTAMP");
            case Types.CLOB, Types.NCLOB, Types.LONGVARCHAR, Types.LONGNVARCHAR -> col.setType("TEXT");
            case Types.CHAR, Types.VARCHAR, Types.NCHAR, Types.NVARCHAR -> {
                if (precision <= 0 || precision > 4000) {
                    col.setType("TEXT");
                } else {
                    col.setType("VARCHAR");
                    col.setLength(precision);
                }
            }
            default -> {
                col.setType("VARCHAR");
                col.setLength(255);
            }
        }
    }

    private String buildInsertSql(String qualifiedTable, DbDialect dialect, List<ColumnDefinition> columns) {
        String cols = columns.stream().map(c -> dialect.quoteIdentifier(c.getName())).collect(Collectors.joining(", "));
        String placeholders = columns.stream().map(c -> "?").collect(Collectors.joining(", "));
        return "INSERT INTO " + qualifiedTable + " (" + cols + ") VALUES (" + placeholders + ")";
    }

    private SyncJobResponse toResponse(SyncJob j) {
        String sourceName;
        try {
            sourceName = connectionService.get(j.getSourceConnectionId()).name();
        } catch (EntityNotFoundException e) {
            sourceName = "(deleted connection)";
        }
        String destinationName;
        try {
            destinationName = j.getDestinationConnectionId() != null
                    ? connectionService.get(j.getDestinationConnectionId()).name()
                    : connectionService.get(connectionService.localDatabaseConnectionId()).name();
        } catch (RuntimeException e) {
            destinationName = "(deleted connection)";
        }
        return new SyncJobResponse(j.getId(), j.getSourceConnectionId(), sourceName, j.getSourceSchema(),
                j.getSourceTable(), j.getDestinationConnectionId(), destinationName, j.getDestinationTable(),
                j.getLastSyncedAt(), j.getLastRowCount(), j.getLastError(), j.getCreatedAt());
    }
}
