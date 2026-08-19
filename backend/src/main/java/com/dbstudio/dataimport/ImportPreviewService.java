package com.dbstudio.dataimport;

import com.dbstudio.dataimport.ImportModels.ImportFormat;
import com.dbstudio.dataimport.ImportModels.ImportOptions;
import com.dbstudio.dataimport.ImportModels.ImportPreview;
import com.dbstudio.schema.SchemaDdlModels.ColumnDefinitionDto;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;

@Service
public class ImportPreviewService {

    private static final int SAMPLE_ROWS = 50;

    private final TypeInferenceService typeInferenceService;
    private final DbFileService dbFileService;

    public ImportPreviewService(TypeInferenceService typeInferenceService, DbFileService dbFileService) {
        this.typeInferenceService = typeInferenceService;
        this.dbFileService = dbFileService;
    }

    public ImportPreview preview(MultipartFile file, boolean hasHeaderRowParam, ImportOptions options) {
        ImportFormat format = options != null && options.format() != null
                ? options.format() : ImportFileFormat.guessFormat(file.getOriginalFilename());
        boolean hasHeaderRow = ImportFileFormat.emitsSyntheticHeader(format) || hasHeaderRowParam;
        boolean isFileDatabase = format == ImportFormat.SQLITE || format == ImportFormat.ACCESS;
        hasHeaderRow = hasHeaderRow || isFileDatabase; // DbFileTableRowSource also emits a synthetic header

        List<List<String>> sample = new ArrayList<>();
        try {
            if (isFileDatabase) {
                sample.addAll(previewDbFile(file, format, options));
            } else {
                try (var input = file.getInputStream()) {
                    RowSource source = ImportFileFormat.sourceFor(file.getOriginalFilename(), input, options);
                    source.forEachRow(row -> {
                        sample.add(row);
                        return sample.size() < SAMPLE_ROWS;
                    });
                }
            }
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read file for preview: " + e.getMessage(), e);
        }

        if (sample.isEmpty()) {
            throw new IllegalArgumentException("File appears to be empty");
        }

        List<String> columnNames;
        List<List<String>> dataRows;
        if (hasHeaderRow) {
            columnNames = sample.get(0);
            dataRows = sample.subList(1, sample.size());
        } else {
            int columnCount = sample.get(0).size();
            columnNames = new ArrayList<>();
            for (int i = 0; i < columnCount; i++) {
                columnNames.add("column_" + (i + 1));
            }
            dataRows = sample;
        }

        List<ColumnDefinitionDto> inferred = new ArrayList<>();
        for (int col = 0; col < columnNames.size(); col++) {
            List<String> values = new ArrayList<>();
            for (List<String> row : dataRows) {
                if (col < row.size()) values.add(row.get(col));
            }
            String type = typeInferenceService.inferType(values);
            inferred.add(new ColumnDefinitionDto(columnNames.get(col), type, type.equals("VARCHAR") ? 255 : null,
                    null, null, true, false, false, null));
        }

        return new ImportPreview(columnNames, inferred, dataRows, hasHeaderRow);
    }

    private List<List<String>> previewDbFile(MultipartFile file, ImportFormat format, ImportOptions options) throws IOException {
        String sourceTable = options != null ? options.sourceTable() : null;
        if (sourceTable == null || sourceTable.isBlank()) {
            throw new IllegalArgumentException(format + " preview requires options.sourceTable");
        }
        Path staged = dbFileService.stage(file);
        try {
            List<List<String>> sample = new ArrayList<>();
            try (Connection conn = dbFileService.open(staged, format)) {
                new DbFileTableRowSource(conn, sourceTable).forEachRow(row -> {
                    sample.add(row);
                    return sample.size() < SAMPLE_ROWS;
                });
            } catch (java.sql.SQLException e) {
                throw new IllegalStateException("Failed to read table '" + sourceTable + "': " + e.getMessage(), e);
            }
            return sample;
        } finally {
            Files.deleteIfExists(staged);
        }
    }
}
