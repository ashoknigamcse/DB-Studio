package com.dbstudio.schema;

import com.dbstudio.schema.SchemaDdlModels.AddColumnRequest;
import com.dbstudio.schema.SchemaDdlModels.CreateTableRequest;
import com.dbstudio.schema.SchemaDdlModels.DdlResult;
import com.dbstudio.schema.SchemaDdlModels.RenameRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SchemaDdlController {

    private final SchemaDdlService ddlService;

    public SchemaDdlController(SchemaDdlService ddlService) {
        this.ddlService = ddlService;
    }

    @PostMapping("/api/connections/{connectionId}/ddl/tables")
    public DdlResult createTable(@PathVariable Long connectionId, @Valid @RequestBody CreateTableRequest req) {
        return ddlService.createTable(connectionId, req);
    }

    /** Destructive: caller must pass confirm=true, enforced here (not just in the UI). */
    @DeleteMapping("/api/connections/{connectionId}/ddl/tables/{table}")
    public DdlResult dropTable(@PathVariable Long connectionId, @PathVariable String table,
                                @RequestParam(required = false) String schema,
                                @RequestParam(defaultValue = "false") boolean confirm) {
        requireConfirmation(confirm, "drop table");
        return ddlService.dropTable(connectionId, schema, table);
    }

    @PutMapping("/api/connections/{connectionId}/ddl/tables/{table}/rename")
    public DdlResult renameTable(@PathVariable Long connectionId, @PathVariable String table,
                                  @RequestParam(required = false) String schema,
                                  @Valid @RequestBody RenameRequest req) {
        return ddlService.renameTable(connectionId, schema, table, req.newName());
    }

    @PostMapping("/api/connections/{connectionId}/ddl/tables/{table}/columns")
    public DdlResult addColumn(@PathVariable Long connectionId, @PathVariable String table,
                                @RequestParam(required = false) String schema,
                                @Valid @RequestBody AddColumnRequest req) {
        return ddlService.addColumn(connectionId, schema, table, req.column());
    }

    /** Destructive: caller must pass confirm=true. */
    @DeleteMapping("/api/connections/{connectionId}/ddl/tables/{table}/columns/{columnName}")
    public DdlResult dropColumn(@PathVariable Long connectionId, @PathVariable String table,
                                 @PathVariable String columnName,
                                 @RequestParam(required = false) String schema,
                                 @RequestParam(defaultValue = "false") boolean confirm) {
        requireConfirmation(confirm, "drop column");
        return ddlService.dropColumn(connectionId, schema, table, columnName);
    }

    @PutMapping("/api/connections/{connectionId}/ddl/tables/{table}/columns/{columnName}/rename")
    public DdlResult renameColumn(@PathVariable Long connectionId, @PathVariable String table,
                                   @PathVariable String columnName,
                                   @RequestParam(required = false) String schema,
                                   @Valid @RequestBody RenameRequest req) {
        return ddlService.renameColumn(connectionId, schema, table, columnName, req.newName());
    }

    private void requireConfirmation(boolean confirm, String action) {
        if (!confirm) {
            throw new IllegalArgumentException("Destructive operation '" + action + "' requires confirm=true");
        }
    }
}
