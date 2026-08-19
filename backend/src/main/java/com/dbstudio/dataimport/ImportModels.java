package com.dbstudio.dataimport;

import com.dbstudio.schema.SchemaDdlModels.ColumnDefinitionDto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public class ImportModels {

    public enum ImportMode {
        CREATE_NEW,
        APPEND
    }

    /** Source shape of the uploaded file. Auto-detected from extension when not given explicitly. */
    public enum ImportFormat {
        DELIMITED,    // CSV / TSV / pipe / any single-character separator
        FIXED_WIDTH,  // column positions defined by fixedWidthLengths
        JSON,         // array-of-objects or JSON Lines (ndjson)
        XML,          // repeating element per record
        EXCEL,        // .xlsx
        SQLITE,       // .db/.sqlite - a source table is read via JDBC, see DbFileController
        ACCESS,       // .mdb/.accdb
        DBF           // dBase
    }

    /**
     * Format-specific parsing knobs. Only the fields relevant to the chosen format are used:
     * delimiter for DELIMITED, fixedWidthLengths for FIXED_WIDTH, jsonRecordPath for JSON,
     * xmlRecordElement for XML, sourceTable for SQLITE/ACCESS.
     */
    public record ImportOptions(
            ImportFormat format,
            String delimiter,
            List<Integer> fixedWidthLengths,
            String jsonRecordPath,
            String xmlRecordElement,
            String sourceTable
    ) {
        public static ImportOptions defaultFor(ImportFormat format) {
            return new ImportOptions(format, ",", null, null, null, null);
        }
    }

    public record ImportPreview(
            List<String> columnNames,
            List<ColumnDefinitionDto> inferredColumns,
            List<List<String>> sampleRows,
            boolean hasHeaderRow
    ) {
    }

    public record StartImportRequest(
            String schema,
            @NotBlank String targetTable,
            ImportMode mode,
            boolean hasHeaderRow,
            @NotEmpty List<ColumnDefinitionDto> columns,
            Integer batchSize,
            ImportOptions options
    ) {
    }

    public enum JobStatus {
        RUNNING, COMPLETED, FAILED
    }

    public record ImportJobStatusResponse(
            String jobId,
            JobStatus status,
            long processedRows,
            long insertedRows,
            long errorRows,
            List<String> sampleErrors,
            Long elapsedMs,
            String failureMessage
    ) {
    }
}
