package com.dbstudio.schema;

import com.dbstudio.schema.ErDiagramModels.SchemaGraph;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ErDiagramController {

    private final ErDiagramService erDiagramService;

    public ErDiagramController(ErDiagramService erDiagramService) {
        this.erDiagramService = erDiagramService;
    }

    @GetMapping("/api/connections/{connectionId}/er-diagram")
    public SchemaGraph get(@PathVariable Long connectionId, @RequestParam(required = false) String schema) {
        return erDiagramService.buildGraph(connectionId, schema);
    }
}
