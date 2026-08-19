package com.dbstudio.dialect;

import org.springframework.stereotype.Component;

@Component
public class MsSqlDialect extends AbstractDialect {

    @Override
    public DbEngine engine() {
        return DbEngine.MSSQL;
    }

    @Override
    public String driverClassName() {
        return "com.microsoft.sqlserver.jdbc.SQLServerDriver";
    }

    @Override
    public String buildJdbcUrl(String host, int port, String database, boolean ssl) {
        return "jdbc:sqlserver://" + host + ":" + port + ";databaseName=" + database
                + ";encrypt=" + ssl + ";trustServerCertificate=" + !ssl;
    }

    @Override
    public String validationQuery() {
        return "SELECT 1";
    }

    @Override
    public String quoteIdentifier(String identifier) {
        return "[" + identifier.replace("]", "]]") + "]";
    }

    @Override
    public String defaultSchema(String username) {
        return "dbo";
    }

    @Override
    public String maintenanceDatabase() {
        return "master";
    }

    @Override
    public String renderColumnType(ColumnDefinition c) {
        String type = c.getType().toUpperCase();
        return switch (type) {
            case "TEXT" -> "NVARCHAR(MAX)";
            case "VARCHAR", "STRING" -> "NVARCHAR(" + (c.getLength() != null ? c.getLength() : 255) + ")";
            case "INT", "INTEGER" -> c.isAutoIncrement() ? "INT IDENTITY(1,1)" : "INT";
            case "BIGINT" -> c.isAutoIncrement() ? "BIGINT IDENTITY(1,1)" : "BIGINT";
            case "FLOAT" -> "FLOAT(24)";
            case "DOUBLE" -> "FLOAT(53)";
            case "DECIMAL", "NUMERIC" -> "DECIMAL(" + (c.getPrecision() != null ? c.getPrecision() : 18) + "," + (c.getScale() != null ? c.getScale() : 2) + ")";
            case "BOOLEAN", "BOOL" -> "BIT";
            case "DATE" -> "DATE";
            case "TIMESTAMP", "DATETIME" -> "DATETIME2";
            default -> type;
        };
    }

    @Override
    public String paginatedSelect(String qualifiedTable, String whereClause, String orderByColumn, String direction,
                                   String fallbackOrderColumn, int pageSize, int offset) {
        String col = orderByColumn != null ? orderByColumn : fallbackOrderColumn;
        if (col == null) {
            throw new IllegalArgumentException("MSSQL pagination requires an ORDER BY column (no sortable column available)");
        }
        String dir = "DESC".equalsIgnoreCase(direction) ? "DESC" : "ASC";
        return "SELECT * FROM " + qualifiedTable + whereClause
                + " ORDER BY " + quoteIdentifier(col) + " " + dir
                + " OFFSET " + offset + " ROWS FETCH NEXT " + pageSize + " ROWS ONLY";
    }

    @Override
    public String renameTableSql(String schema, String table, String newName) {
        return "EXEC sp_rename '" + (schema != null ? schema + "." : "") + table + "', '" + newName + "'";
    }

    @Override
    public String renameColumnSql(String schema, String table, String columnName, String newName) {
        String full = (schema != null ? schema + "." : "") + table + "." + columnName;
        return "EXEC sp_rename '" + full + "', '" + newName + "', 'COLUMN'";
    }
}
