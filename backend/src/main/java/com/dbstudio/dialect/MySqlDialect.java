package com.dbstudio.dialect;

import org.springframework.stereotype.Component;

@Component
public class MySqlDialect extends AbstractDialect {

    @Override
    public DbEngine engine() {
        return DbEngine.MYSQL;
    }

    @Override
    public String driverClassName() {
        return "com.mysql.cj.jdbc.Driver";
    }

    @Override
    public String buildJdbcUrl(String host, int port, String database, boolean ssl) {
        return "jdbc:mysql://" + host + ":" + port + "/" + database
                + "?useSSL=" + ssl + "&allowPublicKeyRetrieval=true&serverTimezone=UTC";
    }

    @Override
    public String validationQuery() {
        return "SELECT 1";
    }

    @Override
    public String quoteIdentifier(String identifier) {
        return "`" + identifier.replace("`", "``") + "`";
    }

    @Override
    public String defaultSchema(String username) {
        return null; // MySQL uses the database itself as the namespace
    }

    @Override
    public String maintenanceDatabase() {
        return "information_schema";
    }

    @Override
    public String renderColumnType(ColumnDefinition c) {
        String type = c.getType().toUpperCase();
        String base = switch (type) {
            case "TEXT" -> "TEXT";
            case "VARCHAR", "STRING" -> "VARCHAR(" + (c.getLength() != null ? c.getLength() : 255) + ")";
            case "INT", "INTEGER" -> "INT";
            case "BIGINT" -> "BIGINT";
            case "FLOAT" -> "FLOAT";
            case "DOUBLE" -> "DOUBLE";
            case "DECIMAL", "NUMERIC" -> "DECIMAL(" + (c.getPrecision() != null ? c.getPrecision() : 18) + "," + (c.getScale() != null ? c.getScale() : 2) + ")";
            case "BOOLEAN", "BOOL" -> "TINYINT(1)";
            case "DATE" -> "DATE";
            case "TIMESTAMP", "DATETIME" -> "DATETIME";
            default -> type;
        };
        return c.isAutoIncrement() ? base + " AUTO_INCREMENT" : base;
    }

    @Override
    public String renameTableSql(String schema, String table, String newName) {
        return "RENAME TABLE " + qualify(schema, table) + " TO " + quoteIdentifier(newName);
    }

    @Override
    public String renameColumnSql(String schema, String table, String columnName, String newName) {
        return "ALTER TABLE " + qualify(schema, table) + " RENAME COLUMN " + quoteIdentifier(columnName) + " TO " + quoteIdentifier(newName);
    }
}
