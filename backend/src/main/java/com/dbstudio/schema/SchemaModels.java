package com.dbstudio.schema;

import java.util.List;

public class SchemaModels {

    public record TableSummary(String schema, String name, String type) {
    }

    public record ColumnInfo(
            String name,
            String dataType,
            Integer size,
            boolean nullable,
            String defaultValue,
            boolean primaryKey
    ) {
    }

    public record IndexInfo(String name, List<String> columns, boolean unique) {
    }

    public record ForeignKeyInfo(
            String name,
            String columnName,
            String referencedSchema,
            String referencedTable,
            String referencedColumn
    ) {
    }

    public record TableDetail(
            String schema,
            String name,
            List<ColumnInfo> columns,
            List<IndexInfo> indexes,
            List<ForeignKeyInfo> foreignKeys
    ) {
    }
}
