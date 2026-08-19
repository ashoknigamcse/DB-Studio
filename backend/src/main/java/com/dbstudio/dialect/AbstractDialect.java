package com.dbstudio.dialect;

import java.util.List;
import java.util.stream.Collectors;

public abstract class AbstractDialect implements DbDialect {

    protected String columnDefSql(ColumnDefinition c) {
        StringBuilder sb = new StringBuilder();
        sb.append(quoteIdentifier(c.getName())).append(" ").append(renderColumnType(c));
        if (!c.isNullable()) {
            sb.append(" NOT NULL");
        }
        if (c.getDefaultValue() != null && !c.getDefaultValue().isBlank()) {
            sb.append(" DEFAULT ").append(c.getDefaultValue());
        }
        return sb.toString();
    }

    protected String qualify(String schema, String table) {
        if (schema == null || schema.isBlank()) {
            return quoteIdentifier(table);
        }
        return quoteIdentifier(schema) + "." + quoteIdentifier(table);
    }

    @Override
    public String createTableSql(String schema, String table, List<ColumnDefinition> columns) {
        List<String> colDefs = columns.stream().map(this::columnDefSql).collect(Collectors.toList());
        List<String> pkCols = columns.stream().filter(ColumnDefinition::isPrimaryKey)
                .map(c -> quoteIdentifier(c.getName())).collect(Collectors.toList());
        StringBuilder sb = new StringBuilder("CREATE TABLE ").append(qualify(schema, table)).append(" (\n  ");
        sb.append(String.join(",\n  ", colDefs));
        if (!pkCols.isEmpty()) {
            sb.append(",\n  PRIMARY KEY (").append(String.join(", ", pkCols)).append(")");
        }
        sb.append("\n)");
        return sb.toString();
    }

    @Override
    public String dropTableSql(String schema, String table) {
        return "DROP TABLE " + qualify(schema, table);
    }

    @Override
    public String addColumnSql(String schema, String table, ColumnDefinition column) {
        return "ALTER TABLE " + qualify(schema, table) + " ADD COLUMN " + columnDefSql(column);
    }

    @Override
    public String dropColumnSql(String schema, String table, String columnName) {
        return "ALTER TABLE " + qualify(schema, table) + " DROP COLUMN " + quoteIdentifier(columnName);
    }

    /** Postgres/MySQL share LIMIT/OFFSET syntax; MSSQL overrides this. */
    @Override
    public String paginatedSelect(String qualifiedTable, String whereClause, String orderByColumn, String direction,
                                   String fallbackOrderColumn, int pageSize, int offset) {
        StringBuilder sql = new StringBuilder("SELECT * FROM ").append(qualifiedTable).append(whereClause);
        String col = orderByColumn != null ? orderByColumn : fallbackOrderColumn;
        if (col != null) {
            String dir = "DESC".equalsIgnoreCase(direction) ? "DESC" : "ASC";
            sql.append(" ORDER BY ").append(quoteIdentifier(col)).append(" ").append(dir);
        }
        sql.append(" LIMIT ").append(pageSize).append(" OFFSET ").append(offset);
        return sql.toString();
    }

    @Override
    public String createDatabaseSql(String databaseName) {
        return "CREATE DATABASE " + quoteIdentifier(databaseName);
    }

    @Override
    public String dropDatabaseSql(String databaseName) {
        return "DROP DATABASE " + quoteIdentifier(databaseName);
    }
}
