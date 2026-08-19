package com.dbstudio.connection;

import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.schema.SchemaDdlService;
import com.dbstudio.schema.SchemaIntrospectionService;
import com.dbstudio.schema.SchemaModels.TableSummary;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;

@Service
public class DatabaseAdminService {

    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;
    private final SchemaIntrospectionService introspectionService;
    private final SchemaDdlService ddlService;

    public DatabaseAdminService(ConnectionService connectionService, DialectFactory dialectFactory,
                                 SchemaIntrospectionService introspectionService, SchemaDdlService ddlService) {
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
        this.introspectionService = introspectionService;
        this.ddlService = ddlService;
    }

    /** Drops every table in a connection's default schema - "clean the local database" for an embedded H2
     * connection, where there's no server-level DROP DATABASE to fall back to (see H2Dialect): each
     * connection already is its own single-file database, so emptying it means dropping its tables one by
     * one instead. Works against any connection, not just H2, but the UI only exposes this for local
     * databases - clearing every table of a real external database by accident would be a much bigger deal. */
    public int clearAllTables(Long connectionId) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        DbDialect dialect = dialectFactory.get(entity.getEngine());
        String schema = dialect.defaultSchema(entity.getUsername());
        List<TableSummary> tables = introspectionService.listTables(connectionId, schema);
        int dropped = 0;
        for (TableSummary t : tables) {
            // listTables only ever returns "TABLE"/"VIEW" JDBC types to begin with (see
            // SchemaIntrospectionService) - just excluding views here is enough, and avoids having to
            // enumerate every engine's own spelling of "table" (H2 reports "BASE TABLE", not "TABLE").
            if ("VIEW".equalsIgnoreCase(t.type())) continue;
            ddlService.dropTable(connectionId, t.schema(), t.name());
            dropped++;
        }
        return dropped;
    }

    public void createDatabase(Long connectionId, String databaseName) {
        execute(connectionId, dialect(connectionId).createDatabaseSql(databaseName));
    }

    public void dropDatabase(Long connectionId, String databaseName) {
        execute(connectionId, dialect(connectionId).dropDatabaseSql(databaseName));
    }

    private DbDialect dialect(Long connectionId) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        return dialectFactory.get(entity.getEngine());
    }

    private void execute(Long connectionId, String sql) {
        try (Connection conn = connectionService.openMaintenanceConnection(connectionId);
             Statement stmt = conn.createStatement()) {
            stmt.execute(sql);
        } catch (SQLException e) {
            throw new IllegalStateException("Database operation failed: " + e.getMessage() + " (SQL: " + sql + ")", e);
        }
    }
}
