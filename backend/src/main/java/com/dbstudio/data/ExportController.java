package com.dbstudio.data;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

@RestController
public class ExportController {

    private final ExportService exportService;

    public ExportController(ExportService exportService) {
        this.exportService = exportService;
    }

    public record ExportQueryRequest(String sql, String format) {
    }

    @GetMapping("/api/connections/{connectionId}/tables/{table}/export")
    public void exportTable(@PathVariable Long connectionId, @PathVariable String table,
                             @RequestParam(required = false) String schema,
                             @RequestParam(defaultValue = "csv") String format,
                             HttpServletResponse response) throws IOException {
        String sql = exportService.buildTableSelectSql(connectionId, schema, table);
        stream(connectionId, sql, format, table, response);
    }

    @PostMapping("/api/connections/{connectionId}/sql/export")
    public void exportQuery(@PathVariable Long connectionId, @RequestBody ExportQueryRequest req,
                             HttpServletResponse response) throws IOException {
        stream(connectionId, req.sql(), req.format() != null ? req.format() : "csv", "query_result", response);
    }

    private void stream(Long connectionId, String sql, String format, String baseName, HttpServletResponse response) throws IOException {
        boolean xlsx = "xlsx".equalsIgnoreCase(format);
        String filename = baseName + (xlsx ? ".xlsx" : ".csv");
        response.setContentType(xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv");
        response.setHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");
        if (xlsx) {
            exportService.exportXlsx(connectionId, sql, response.getOutputStream());
        } else {
            exportService.exportCsv(connectionId, sql, response.getOutputStream());
        }
    }
}
