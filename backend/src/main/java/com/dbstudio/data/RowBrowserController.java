package com.dbstudio.data;

import com.dbstudio.data.DataModels.DeleteRowsRequest;
import com.dbstudio.data.DataModels.InsertRowRequest;
import com.dbstudio.data.DataModels.RowPage;
import com.dbstudio.data.DataModels.RowQueryRequest;
import com.dbstudio.data.DataModels.UpdateRowRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class RowBrowserController {

    private final RowBrowserService rowBrowserService;

    public RowBrowserController(RowBrowserService rowBrowserService) {
        this.rowBrowserService = rowBrowserService;
    }

    @PostMapping("/api/connections/{connectionId}/tables/{table}/rows/query")
    public RowPage query(@PathVariable Long connectionId, @PathVariable String table,
                          @RequestParam(required = false) String schema,
                          @RequestBody RowQueryRequest req) {
        return rowBrowserService.listRows(connectionId, schema, table, req);
    }

    @GetMapping("/api/connections/{connectionId}/tables/{table}/primary-key")
    public List<String> primaryKey(@PathVariable Long connectionId, @PathVariable String table,
                                    @RequestParam(required = false) String schema) {
        return rowBrowserService.primaryKeyColumns(connectionId, schema, table);
    }

    @GetMapping("/api/connections/{connectionId}/tables/{table}/columns/{column}/distinct-values")
    public DataModels.DistinctValuesResponse distinctValues(@PathVariable Long connectionId, @PathVariable String table,
                                                              @PathVariable String column,
                                                              @RequestParam(required = false) String schema) {
        return rowBrowserService.distinctValues(connectionId, schema, table, column);
    }

    @PostMapping("/api/connections/{connectionId}/tables/{table}/rows")
    @ResponseStatus(HttpStatus.CREATED)
    public void insert(@PathVariable Long connectionId, @PathVariable String table,
                        @RequestParam(required = false) String schema,
                        @RequestBody InsertRowRequest req) {
        rowBrowserService.insertRow(connectionId, schema, table, req);
    }

    @PutMapping("/api/connections/{connectionId}/tables/{table}/rows")
    public void update(@PathVariable Long connectionId, @PathVariable String table,
                        @RequestParam(required = false) String schema,
                        @RequestBody UpdateRowRequest req) {
        rowBrowserService.updateRow(connectionId, schema, table, req);
    }

    /** Destructive: caller must pass confirm=true. */
    @DeleteMapping("/api/connections/{connectionId}/tables/{table}/rows")
    public Map<String, Integer> delete(@PathVariable Long connectionId, @PathVariable String table,
                                        @RequestParam(required = false) String schema,
                                        @RequestParam(defaultValue = "false") boolean confirm,
                                        @RequestBody DeleteRowsRequest req) {
        if (!confirm) {
            throw new IllegalArgumentException("Deleting rows requires confirm=true");
        }
        int deleted = rowBrowserService.deleteRows(connectionId, schema, table, req);
        return Map.of("deleted", deleted);
    }
}
