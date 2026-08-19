package com.dbstudio.schema;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.dialect.ColumnDefinition;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.schema.SchemaDdlModels.ColumnDefinitionDto;
import com.dbstudio.schema.SchemaDdlModels.CreateTableRequest;
import com.dbstudio.schema.SchemaDdlModels.DdlResult;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class SchemaDdlService {

    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;

    public SchemaDdlService(ConnectionService connectionService, DialectFactory dialectFactory) {
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
    }

    public DdlResult createTable(Long connectionId, CreateTableRequest req) {
        DbDialect dialect = dialectFor(connectionId);
        List<ColumnDefinition> columns = req.columns().stream().map(this::toColumnDefinition).collect(Collectors.toList());
        String sql = dialect.createTableSql(req.schema(), req.tableName(), columns);
        return execute(connectionId, sql);
    }

    public DdlResult dropTable(Long connectionId, String schema, String table) {
        DbDialect dialect = dialectFor(connectionId);
        String sql = dialect.dropTableSql(schema, table);
        return execute(connectionId, sql);
    }

    public DdlResult renameTable(Long connectionId, String schema, String table, String newName) {
        DbDialect dialect = dialectFor(connectionId);
        String sql = dialect.renameTableSql(schema, table, newName);
        return execute(connectionId, sql);
    }

    public DdlResult addColumn(Long connectionId, String schema, String table, ColumnDefinitionDto columnDto) {
        DbDialect dialect = dialectFor(connectionId);
        String sql = dialect.addColumnSql(schema, table, toColumnDefinition(columnDto));
        return execute(connectionId, sql);
    }

    public DdlResult dropColumn(Long connectionId, String schema, String table, String columnName) {
        DbDialect dialect = dialectFor(connectionId);
        String sql = dialect.dropColumnSql(schema, table, columnName);
        return execute(connectionId, sql);
    }

    public DdlResult renameColumn(Long connectionId, String schema, String table, String columnName, String newName) {
        DbDialect dialect = dialectFor(connectionId);
        String sql = dialect.renameColumnSql(schema, table, columnName, newName);
        return execute(connectionId, sql);
    }

    private DbDialect dialectFor(Long connectionId) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        return dialectFactory.get(entity.getEngine());
    }

    private DdlResult execute(Long connectionId, String sql) {
        try (Connection conn = connectionService.openConnection(connectionId);
             Statement stmt = conn.createStatement()) {
            stmt.execute(sql);
            return new DdlResult(true, sql);
        } catch (SQLException e) {
            throw new IllegalStateException("DDL execution failed: " + e.getMessage() + " (SQL: " + sql + ")", e);
        }
    }

    private ColumnDefinition toColumnDefinition(ColumnDefinitionDto dto) {
        ColumnDefinition col = new ColumnDefinition(dto.name(), dto.type());
        col.setLength(dto.length());
        col.setPrecision(dto.precision());
        col.setScale(dto.scale());
        col.setNullable(dto.nullable());
        col.setPrimaryKey(dto.primaryKey());
        col.setAutoIncrement(dto.autoIncrement());
        col.setDefaultValue(dto.defaultValue());
        return col;
    }
}
