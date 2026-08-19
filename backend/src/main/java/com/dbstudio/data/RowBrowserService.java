package com.dbstudio.data;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.data.DataModels.DeleteRowsRequest;
import com.dbstudio.data.DataModels.FilterCondition;
import com.dbstudio.data.DataModels.InsertRowRequest;
import com.dbstudio.data.DataModels.RowPage;
import com.dbstudio.data.DataModels.RowQueryRequest;
import com.dbstudio.data.DataModels.UpdateRowRequest;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.schema.SchemaIntrospectionService;
import com.dbstudio.schema.SchemaModels.TableDetail;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class RowBrowserService {

    private static final Set<String> ALLOWED_OPERATORS = Set.of(
            "=", "!=", ">", "<", ">=", "<=", "LIKE", "IS NULL", "IS NOT NULL");

    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;
    private final SchemaIntrospectionService introspectionService;

    public RowBrowserService(ConnectionService connectionService, DialectFactory dialectFactory,
                              SchemaIntrospectionService introspectionService) {
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
        this.introspectionService = introspectionService;
    }

    public RowPage listRows(Long connectionId, String schema, String table, RowQueryRequest req) {
        DbDialect dialect = dialectFor(connectionId);
        int page = Math.max(req.page(), 0);
        int pageSize = req.pageSize() <= 0 ? 100 : Math.min(req.pageSize(), 1000);
        String qualifiedTable = qualify(dialect, schema, table);

        StringBuilder where = new StringBuilder();
        List<Object> params = new ArrayList<>();
        appendWhere(dialect, req.filters(), where, params);

        try (Connection conn = connectionService.openConnection(connectionId)) {
            long total = count(conn, qualifiedTable, where.toString(), params);

            String fallbackOrderColumn = null;
            if (req.sortColumn() == null || req.sortColumn().isBlank()) {
                List<String> pkColumns = primaryKeyColumns(connectionId, schema, table);
                fallbackOrderColumn = pkColumns.isEmpty() ? null : pkColumns.get(0);
            }
            String sql = dialect.paginatedSelect(qualifiedTable, where.toString(), req.sortColumn(),
                    req.sortDirection(), fallbackOrderColumn, pageSize, page * pageSize);

            try (PreparedStatement stmt = conn.prepareStatement(sql)) {
                bindParams(stmt, params);
                try (ResultSet rs = stmt.executeQuery()) {
                    return toRowPage(rs, total, page, pageSize);
                }
            }
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to load rows: " + e.getMessage(), e);
        }
    }

    public void insertRow(Long connectionId, String schema, String table, InsertRowRequest req) {
        DbDialect dialect = dialectFor(connectionId);
        String qualifiedTable = qualify(dialect, schema, table);
        List<String> columns = new ArrayList<>(req.values().keySet());
        String columnList = columns.stream().map(dialect::quoteIdentifier).reduce((a, b) -> a + ", " + b).orElse("");
        String placeholders = columns.stream().map(c -> "?").reduce((a, b) -> a + ", " + b).orElse("");
        String sql = "INSERT INTO " + qualifiedTable + " (" + columnList + ") VALUES (" + placeholders + ")";

        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            for (int i = 0; i < columns.size(); i++) {
                stmt.setObject(i + 1, req.values().get(columns.get(i)));
            }
            stmt.executeUpdate();
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to insert row: " + e.getMessage(), e);
        }
    }

    public void updateRow(Long connectionId, String schema, String table, UpdateRowRequest req) {
        DbDialect dialect = dialectFor(connectionId);
        String qualifiedTable = qualify(dialect, schema, table);
        List<String> setColumns = new ArrayList<>(req.values().keySet());
        List<String> pkColumns = new ArrayList<>(req.primaryKey().keySet());
        if (pkColumns.isEmpty()) {
            throw new IllegalArgumentException("Updating a row requires primary key values");
        }

        String setClause = setColumns.stream()
                .map(c -> dialect.quoteIdentifier(c) + " = ?")
                .reduce((a, b) -> a + ", " + b).orElse("");
        String whereClause = pkColumns.stream()
                .map(c -> dialect.quoteIdentifier(c) + " = ?")
                .reduce((a, b) -> a + " AND " + b).orElse("");
        String sql = "UPDATE " + qualifiedTable + " SET " + setClause + " WHERE " + whereClause;

        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            int i = 1;
            for (String col : setColumns) {
                stmt.setObject(i++, req.values().get(col));
            }
            for (String col : pkColumns) {
                stmt.setObject(i++, req.primaryKey().get(col));
            }
            stmt.executeUpdate();
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to update row: " + e.getMessage(), e);
        }
    }

    public int deleteRows(Long connectionId, String schema, String table, DeleteRowsRequest req) {
        if (req.primaryKeys() == null || req.primaryKeys().isEmpty()) {
            throw new IllegalArgumentException("No rows specified for deletion");
        }
        DbDialect dialect = dialectFor(connectionId);
        String qualifiedTable = qualify(dialect, schema, table);

        int deleted = 0;
        try (Connection conn = connectionService.openConnection(connectionId)) {
            for (Map<String, Object> pk : req.primaryKeys()) {
                List<String> pkColumns = new ArrayList<>(pk.keySet());
                String whereClause = pkColumns.stream()
                        .map(c -> dialect.quoteIdentifier(c) + " = ?")
                        .reduce((a, b) -> a + " AND " + b).orElse("");
                String sql = "DELETE FROM " + qualifiedTable + " WHERE " + whereClause;
                try (PreparedStatement stmt = conn.prepareStatement(sql)) {
                    int i = 1;
                    for (String col : pkColumns) {
                        stmt.setObject(i++, pk.get(col));
                    }
                    deleted += stmt.executeUpdate();
                }
            }
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to delete rows: " + e.getMessage(), e);
        }
        return deleted;
    }

    /** Convenience for the frontend: fetch PK column names so it knows what to send back on edit/delete. */
    public List<String> primaryKeyColumns(Long connectionId, String schema, String table) {
        TableDetail detail = introspectionService.describeTable(connectionId, schema, table);
        return detail.columns().stream().filter(c -> c.primaryKey()).map(c -> c.name()).toList();
    }

    /**
     * A column's real distinct values are returned in full whenever practical, so filter UIs can
     * suggest exact values (correct casing, actual spelling) instead of users guessing and silently
     * matching zero rows. HARD_CAP exists only as a safety ceiling for pathological cases (e.g. a
     * unique-ID column with millions of distinct values) - the response says so via `truncated`.
     */
    private static final int DISTINCT_VALUES_HARD_CAP = 5000;

    public com.dbstudio.data.DataModels.DistinctValuesResponse distinctValues(
            Long connectionId, String schema, String table, String column) {
        DbDialect dialect = dialectFor(connectionId);
        String qualifiedTable = qualify(dialect, schema, table);
        String col = dialect.quoteIdentifier(column);

        try (Connection conn = connectionService.openConnection(connectionId)) {
            long totalDistinctCount;
            try (PreparedStatement countStmt = conn.prepareStatement(
                    "SELECT COUNT(DISTINCT " + col + ") FROM " + qualifiedTable);
                 ResultSet countRs = countStmt.executeQuery()) {
                totalDistinctCount = countRs.next() ? countRs.getLong(1) : 0;
            }

            String sql = dialect.engine() == com.dbstudio.dialect.DbEngine.MSSQL
                    ? "SELECT DISTINCT TOP " + DISTINCT_VALUES_HARD_CAP + " " + col + " FROM " + qualifiedTable + " ORDER BY " + col
                    : "SELECT DISTINCT " + col + " FROM " + qualifiedTable + " ORDER BY " + col + " LIMIT " + DISTINCT_VALUES_HARD_CAP;

            List<String> values = new ArrayList<>();
            try (PreparedStatement stmt = conn.prepareStatement(sql);
                 ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    Object value = rs.getObject(1);
                    if (value != null) {
                        values.add(value.toString());
                    }
                }
            }
            return new com.dbstudio.data.DataModels.DistinctValuesResponse(
                    values, totalDistinctCount, totalDistinctCount > values.size());
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to load distinct values: " + e.getMessage(), e);
        }
    }

    private void appendWhere(DbDialect dialect, List<FilterCondition> filters, StringBuilder where, List<Object> params) {
        if (filters == null || filters.isEmpty()) {
            return;
        }
        where.append(" WHERE ");
        boolean first = true;
        for (FilterCondition f : filters) {
            String op = f.operator() == null ? "=" : f.operator().toUpperCase();
            if (!ALLOWED_OPERATORS.contains(op)) {
                throw new IllegalArgumentException("Unsupported filter operator: " + f.operator());
            }
            if (!first) {
                where.append(" AND ");
            }
            first = false;
            where.append(dialect.quoteIdentifier(f.column())).append(" ").append(op);
            if (!op.contains("NULL")) {
                where.append(" ?");
                params.add(f.value());
            }
        }
    }

    private long count(Connection conn, String qualifiedTable, String where, List<Object> params) throws SQLException {
        String sql = "SELECT COUNT(*) FROM " + qualifiedTable + where;
        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            bindParams(stmt, params);
            try (ResultSet rs = stmt.executeQuery()) {
                return rs.next() ? rs.getLong(1) : 0;
            }
        }
    }

    private void bindParams(PreparedStatement stmt, List<Object> params) throws SQLException {
        for (int i = 0; i < params.size(); i++) {
            stmt.setObject(i + 1, params.get(i));
        }
    }

    private RowPage toRowPage(ResultSet rs, long total, int page, int pageSize) throws SQLException {
        ResultSetMetaData meta = rs.getMetaData();
        int columnCount = meta.getColumnCount();
        List<String> columns = new ArrayList<>();
        for (int i = 1; i <= columnCount; i++) {
            columns.add(meta.getColumnLabel(i));
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        while (rs.next()) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (int i = 1; i <= columnCount; i++) {
                row.put(columns.get(i - 1), rs.getObject(i));
            }
            rows.add(row);
        }
        return new RowPage(columns, rows, total, page, pageSize);
    }

    private DbDialect dialectFor(Long connectionId) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        return dialectFactory.get(entity.getEngine());
    }

    private String qualify(DbDialect dialect, String schema, String table) {
        if (schema == null || schema.isBlank()) {
            return dialect.quoteIdentifier(table);
        }
        return dialect.quoteIdentifier(schema) + "." + dialect.quoteIdentifier(table);
    }
}
