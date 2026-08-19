package com.dbstudio.dataimport;

import java.io.IOException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

/** Streams a table from an already-open JDBC connection (SQLite / MS Access file) row by row. */
public class DbFileTableRowSource implements RowSource {

    private final Connection connection;
    private final String tableName;

    public DbFileTableRowSource(Connection connection, String tableName) {
        this.connection = connection;
        this.tableName = tableName;
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        String sql = "SELECT * FROM \"" + tableName.replace("\"", "\"\"") + "\"";
        try (PreparedStatement stmt = connection.prepareStatement(sql)) {
            stmt.setFetchSize(500);
            try (ResultSet rs = stmt.executeQuery()) {
                ResultSetMetaData meta = rs.getMetaData();
                int columnCount = meta.getColumnCount();
                List<String> header = new ArrayList<>(columnCount);
                for (int i = 1; i <= columnCount; i++) {
                    header.add(meta.getColumnLabel(i));
                }
                if (!consumer.accept(header)) return;

                while (rs.next()) {
                    List<String> row = new ArrayList<>(columnCount);
                    for (int i = 1; i <= columnCount; i++) {
                        Object value = rs.getObject(i);
                        row.add(value == null ? null : value.toString());
                    }
                    if (!consumer.accept(row)) break;
                }
            }
        } catch (SQLException e) {
            throw new IOException("Failed to read table '" + tableName + "': " + e.getMessage(), e);
        }
    }
}
