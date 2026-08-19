package com.dbstudio.dataimport;

import com.dbstudio.dataimport.ImportModels.ImportFormat;
import com.dbstudio.dataimport.ImportModels.ImportOptions;

import java.io.IOException;
import java.io.InputStream;

class ImportFileFormat {

    static ImportFormat guessFormat(String filename) {
        String lower = filename == null ? "" : filename.toLowerCase();
        if (lower.endsWith(".xlsx")) return ImportFormat.EXCEL;
        if (lower.endsWith(".json") || lower.endsWith(".ndjson") || lower.endsWith(".jsonl")) return ImportFormat.JSON;
        if (lower.endsWith(".xml")) return ImportFormat.XML;
        if (lower.endsWith(".db") || lower.endsWith(".sqlite") || lower.endsWith(".sqlite3")) return ImportFormat.SQLITE;
        if (lower.endsWith(".mdb") || lower.endsWith(".accdb")) return ImportFormat.ACCESS;
        if (lower.endsWith(".dbf")) return ImportFormat.DBF;
        return ImportFormat.DELIMITED; // .csv, .txt, .tsv, or unknown - user-specified delimiter applies
    }

    /** JSON/XML/DBF records are self-describing - their RowSource always emits a synthetic header row first. */
    static boolean emitsSyntheticHeader(ImportFormat format) {
        return format == ImportFormat.JSON || format == ImportFormat.XML || format == ImportFormat.DBF;
    }

    static RowSource sourceFor(String filename, InputStream inputStream, ImportOptions options) throws IOException {
        ImportFormat format = options != null && options.format() != null ? options.format() : guessFormat(filename);
        return switch (format) {
            case EXCEL -> new ExcelRowSource(inputStream);
            case JSON -> new JsonRowSource(inputStream, options != null ? options.jsonRecordPath() : null);
            case XML -> new XmlRowSource(inputStream, requireOption(options != null ? options.xmlRecordElement() : null, "xmlRecordElement"));
            case FIXED_WIDTH -> new FixedWidthRowSource(inputStream, requireLengths(options));
            case DELIMITED -> new CsvRowSource(inputStream, delimiterOf(options));
            case DBF -> new DbfRowSource(inputStream);
            case SQLITE, ACCESS -> throw new IllegalArgumentException(
                    format + " files are database containers, not row streams - use the source-table import flow instead.");
        };
    }

    private static char delimiterOf(ImportOptions options) {
        if (options == null || options.delimiter() == null || options.delimiter().isEmpty()) {
            return ',';
        }
        String d = options.delimiter();
        return switch (d) {
            case "\\t", "TAB", "tab" -> '\t';
            default -> d.charAt(0);
        };
    }

    private static java.util.List<Integer> requireLengths(ImportOptions options) {
        if (options == null || options.fixedWidthLengths() == null || options.fixedWidthLengths().isEmpty()) {
            throw new IllegalArgumentException("Fixed-width import requires column lengths");
        }
        return options.fixedWidthLengths();
    }

    private static String requireOption(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("XML import requires " + name);
        }
        return value;
    }
}
