package com.dbstudio.dialect;

import java.util.List;

/**
 * Engine-specific behavior (JDBC URL shape, identifier quoting, DDL syntax, type mapping).
 * Schema introspection is handled uniformly via JDBC DatabaseMetaData in SchemaIntrospectionService;
 * this layer covers the places where Postgres/MySQL/MSSQL genuinely diverge.
 */
public interface DbDialect {

    DbEngine engine();

    String driverClassName();

    String buildJdbcUrl(String host, int port, String database, boolean ssl);

    /** Cheap query used for connection health checks. */
    String validationQuery();

    String quoteIdentifier(String identifier);

    /** The schema/catalog name operations default to when the user doesn't pick one. */
    String defaultSchema(String username);

    /** A database guaranteed to exist, used to connect when creating/dropping the target database itself. */
    String maintenanceDatabase();

    String createDatabaseSql(String databaseName);

    String dropDatabaseSql(String databaseName);

    /** Renders a logical column definition (type/length/nullable/default) into this engine's SQL type. */
    String renderColumnType(ColumnDefinition column);

    String createTableSql(String schema, String table, List<ColumnDefinition> columns);

    String dropTableSql(String schema, String table);

    String addColumnSql(String schema, String table, ColumnDefinition column);

    String dropColumnSql(String schema, String table, String columnName);

    String renameTableSql(String schema, String table, String newName);

    String renameColumnSql(String schema, String table, String columnName, String newName);

    /**
     * Builds "SELECT * FROM {qualifiedTable} {whereClause} ..." with pagination applied.
     * whereClause is either "" or " WHERE ...". orderByColumn/direction may be null (no explicit sort);
     * MSSQL requires an ORDER BY for OFFSET/FETCH, so implementations must supply a fallback (e.g. first PK column).
     */
    String paginatedSelect(String qualifiedTable, String whereClause, String orderByColumn, String direction,
                            String fallbackOrderColumn, int pageSize, int offset);
}
