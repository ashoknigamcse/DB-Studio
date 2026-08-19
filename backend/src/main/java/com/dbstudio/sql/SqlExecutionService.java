package com.dbstudio.sql;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.sql.SqlModels.SqlExecutionResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

/**
 * Executes user-supplied SQL against the active connection with a row cap and timeout,
 * so a runaway or accidental full-table query can't hang the app or blow up memory.
 */
@Service
public class SqlExecutionService {

    private final ConnectionService connectionService;
    private final int maxRows;
    private final int queryTimeoutSeconds;

    public SqlExecutionService(ConnectionService connectionService,
                                @Value("${app.sql.max-rows:1000}") int maxRows,
                                @Value("${app.sql.query-timeout-seconds:30}") int queryTimeoutSeconds) {
        this.connectionService = connectionService;
        this.maxRows = maxRows;
        this.queryTimeoutSeconds = queryTimeoutSeconds;
    }

    public SqlExecutionResult execute(Long connectionId, String sql) {
        long start = System.currentTimeMillis();
        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setQueryTimeout(queryTimeoutSeconds);
            stmt.setMaxRows(maxRows + 1); // fetch one extra row to detect truncation

            boolean hasResultSet = stmt.execute();
            long elapsed = System.currentTimeMillis() - start;

            if (hasResultSet) {
                try (ResultSet rs = stmt.getResultSet()) {
                    return readResultSet(rs, elapsed);
                }
            } else {
                int updateCount = stmt.getUpdateCount();
                return new SqlModels.SqlExecutionResult(false, List.of(), List.of(), updateCount, false, elapsed,
                        updateCount + " row(s) affected");
            }
        } catch (SQLException e) {
            throw new IllegalStateException("SQL execution failed: " + e.getMessage(), e);
        }
    }

    private SqlExecutionResult readResultSet(ResultSet rs, long elapsedMs) throws SQLException {
        ResultSetMetaData meta = rs.getMetaData();
        int columnCount = meta.getColumnCount();
        List<String> columns = new ArrayList<>();
        for (int i = 1; i <= columnCount; i++) {
            columns.add(meta.getColumnLabel(i));
        }

        List<List<Object>> rows = new ArrayList<>();
        int count = 0;
        while (rs.next() && count < maxRows) {
            List<Object> row = new ArrayList<>(columnCount);
            for (int i = 1; i <= columnCount; i++) {
                row.add(rs.getObject(i));
            }
            rows.add(row);
            count++;
        }
        boolean truncated = count == maxRows && rs.next();

        return new SqlModels.SqlExecutionResult(true, columns, rows, rows.size(), truncated, elapsedMs, null);
    }
}
