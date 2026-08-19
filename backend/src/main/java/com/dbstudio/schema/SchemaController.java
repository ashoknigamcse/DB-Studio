package com.dbstudio.schema;

import com.dbstudio.schema.SchemaModels.TableDetail;
import com.dbstudio.schema.SchemaModels.TableSummary;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class SchemaController {

    private final SchemaIntrospectionService introspectionService;

    public SchemaController(SchemaIntrospectionService introspectionService) {
        this.introspectionService = introspectionService;
    }

    @GetMapping("/api/connections/{connectionId}/schemas")
    public List<String> listSchemas(@PathVariable Long connectionId) {
        return introspectionService.listSchemas(connectionId);
    }

    @GetMapping("/api/connections/{connectionId}/tables")
    public List<TableSummary> listTables(@PathVariable Long connectionId,
                                          @RequestParam(required = false) String schema) {
        return introspectionService.listTables(connectionId, schema);
    }

    @GetMapping("/api/connections/{connectionId}/tables/{table}")
    public TableDetail describeTable(@PathVariable Long connectionId,
                                      @PathVariable String table,
                                      @RequestParam(required = false) String schema) {
        return introspectionService.describeTable(connectionId, schema, table);
    }
}
