package com.dbstudio.schema;

import com.dbstudio.schema.ErDiagramModels.Relationship;
import com.dbstudio.schema.ErDiagramModels.SchemaGraph;
import com.dbstudio.schema.ErDiagramModels.TableNode;
import com.dbstudio.schema.SchemaModels.TableDetail;
import com.dbstudio.schema.SchemaModels.TableSummary;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/** Aggregates every table's columns and foreign keys in a schema into one graph for the ER diagram view. */
@Service
public class ErDiagramService {

    private final SchemaIntrospectionService introspectionService;

    public ErDiagramService(SchemaIntrospectionService introspectionService) {
        this.introspectionService = introspectionService;
    }

    public SchemaGraph buildGraph(Long connectionId, String schema) {
        List<TableSummary> tables = introspectionService.listTables(connectionId, schema);
        List<TableNode> nodes = new ArrayList<>();
        List<Relationship> relationships = new ArrayList<>();

        for (TableSummary summary : tables) {
            TableDetail detail = introspectionService.describeTable(connectionId, summary.schema(), summary.name());
            nodes.add(new TableNode(detail.schema(), detail.name(), detail.columns()));
            detail.foreignKeys().forEach(fk -> relationships.add(new Relationship(
                    fk.name(), detail.name(), fk.columnName(), fk.referencedSchema(), fk.referencedTable(), fk.referencedColumn())));
        }

        return new SchemaGraph(nodes, relationships);
    }
}
