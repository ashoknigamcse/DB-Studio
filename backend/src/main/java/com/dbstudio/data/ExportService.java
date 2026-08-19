package com.dbstudio.data;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;

/** Streams query/table results straight to the HTTP response - never buffers the full result set in memory. */
@Service
public class ExportService {

    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;

    public ExportService(ConnectionService connectionService, DialectFactory dialectFactory) {
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
    }

    public void exportCsv(Long connectionId, String sql, OutputStream out) {
        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setFetchSize(1000);
            try (ResultSet rs = stmt.executeQuery();
                 OutputStreamWriter writer = new OutputStreamWriter(out, StandardCharsets.UTF_8);
                 CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT)) {
                ResultSetMetaData meta = rs.getMetaData();
                int columnCount = meta.getColumnCount();
                for (int i = 1; i <= columnCount; i++) {
                    printer.print(meta.getColumnLabel(i));
                }
                printer.println();
                while (rs.next()) {
                    for (int i = 1; i <= columnCount; i++) {
                        printer.print(rs.getObject(i));
                    }
                    printer.println();
                }
            }
        } catch (SQLException | IOException e) {
            throw new IllegalStateException("Export failed: " + e.getMessage(), e);
        }
    }

    public void exportXlsx(Long connectionId, String sql, OutputStream out) {
        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setFetchSize(1000);
            try (ResultSet rs = stmt.executeQuery();
                 SXSSFWorkbook workbook = new SXSSFWorkbook(100)) {
                SXSSFSheet sheet = workbook.createSheet("Export");
                ResultSetMetaData meta = rs.getMetaData();
                int columnCount = meta.getColumnCount();

                Row header = sheet.createRow(0);
                for (int i = 1; i <= columnCount; i++) {
                    header.createCell(i - 1).setCellValue(meta.getColumnLabel(i));
                }

                int rowNum = 1;
                while (rs.next()) {
                    Row row = sheet.createRow(rowNum++);
                    for (int i = 1; i <= columnCount; i++) {
                        Object value = rs.getObject(i);
                        row.createCell(i - 1).setCellValue(value == null ? "" : value.toString());
                    }
                }
                workbook.write(out);
                workbook.dispose();
            }
        } catch (SQLException | IOException e) {
            throw new IllegalStateException("Export failed: " + e.getMessage(), e);
        }
    }

    public String buildTableSelectSql(Long connectionId, String schema, String table) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        DbDialect dialect = dialectFactory.get(entity.getEngine());
        String qualified = (schema != null && !schema.isBlank())
                ? dialect.quoteIdentifier(schema) + "." + dialect.quoteIdentifier(table)
                : dialect.quoteIdentifier(table);
        return "SELECT * FROM " + qualified;
    }
}
