package com.dbstudio.dialect;

import org.springframework.stereotype.Component;

@Component
public class PostgresDialect extends AbstractDialect {

    @Override
    public DbEngine engine() {
        return DbEngine.POSTGRESQL;
    }

    @Override
    public String driverClassName() {
        return "org.postgresql.Driver";
    }

    @Override
    public String buildJdbcUrl(String host, int port, String database, boolean ssl) {
        String sslParam = ssl ? "?sslmode=require" : "?sslmode=prefer";
        return "jdbc:postgresql://" + host + ":" + port + "/" + database + sslParam;
    }

    @Override
    public String validationQuery() {
        return "SELECT 1";
    }

    @Override
    public String quoteIdentifier(String identifier) {
        return "\"" + identifier.replace("\"", "\"\"") + "\"";
    }

    @Override
    public String defaultSchema(String username) {
        return "public";
    }

    @Override
    public String maintenanceDatabase() {
        return "postgres";
    }

    @Override
    public String renderColumnType(ColumnDefinition c) {
        String type = c.getType().toUpperCase();
        return switch (type) {
            case "TEXT" -> "TEXT";
            case "VARCHAR", "STRING" -> "VARCHAR(" + (c.getLength() != null ? c.getLength() : 255) + ")";
            case "INT", "INTEGER" -> c.isAutoIncrement() ? "SERIAL" : "INTEGER";
            case "BIGINT" -> c.isAutoIncrement() ? "BIGSERIAL" : "BIGINT";
            case "FLOAT", "DOUBLE" -> "DOUBLE PRECISION";
            case "DECIMAL", "NUMERIC" -> "NUMERIC(" + (c.getPrecision() != null ? c.getPrecision() : 18) + "," + (c.getScale() != null ? c.getScale() : 2) + ")";
            case "BOOLEAN", "BOOL" -> "BOOLEAN";
            case "DATE" -> "DATE";
            case "TIMESTAMP", "DATETIME" -> "TIMESTAMP";
            default -> type;
        };
    }

    @Override
    public String renameTableSql(String schema, String table, String newName) {
        return "ALTER TABLE " + qualify(schema, table) + " RENAME TO " + quoteIdentifier(newName);
    }

    @Override
    public String renameColumnSql(String schema, String table, String columnName, String newName) {
        return "ALTER TABLE " + qualify(schema, table) + " RENAME COLUMN " + quoteIdentifier(columnName) + " TO " + quoteIdentifier(newName);
    }
}
