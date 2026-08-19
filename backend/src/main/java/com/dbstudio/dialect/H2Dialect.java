package com.dbstudio.dialect;

import org.springframework.stereotype.Component;

/**
 * Embedded file-based H2, used for the built-in local sync database. Unlike the
 * host/port engines, "database" here is a file path (e.g. "./data/dbstudio-local") -
 * host/port/ssl are unused. Database-level create/drop don't apply to a single-file
 * embedded engine, so those operations are rejected rather than silently no-op'd.
 */
@Component
public class H2Dialect extends AbstractDialect {

    @Override
    public DbEngine engine() {
        return DbEngine.H2;
    }

    @Override
    public String driverClassName() {
        return "org.h2.Driver";
    }

    @Override
    public String buildJdbcUrl(String host, int port, String database, boolean ssl) {
        return "jdbc:h2:file:" + database + ";AUTO_SERVER=TRUE";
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
        return "PUBLIC";
    }

    @Override
    public String maintenanceDatabase() {
        throw new UnsupportedOperationException("The local H2 database does not support database-level operations");
    }

    @Override
    public String createDatabaseSql(String databaseName) {
        throw new UnsupportedOperationException("The local H2 database does not support database-level operations");
    }

    @Override
    public String dropDatabaseSql(String databaseName) {
        throw new UnsupportedOperationException("The local H2 database does not support database-level operations");
    }

    @Override
    public String renderColumnType(ColumnDefinition c) {
        String type = c.getType().toUpperCase();
        return switch (type) {
            case "TEXT" -> "CLOB";
            case "VARCHAR", "STRING" -> "VARCHAR(" + (c.getLength() != null ? c.getLength() : 255) + ")";
            case "INT", "INTEGER" -> "INTEGER" + (c.isAutoIncrement() ? " AUTO_INCREMENT" : "");
            case "BIGINT" -> "BIGINT" + (c.isAutoIncrement() ? " AUTO_INCREMENT" : "");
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
