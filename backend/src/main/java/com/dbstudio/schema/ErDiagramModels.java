package com.dbstudio.schema;

import com.dbstudio.schema.SchemaModels.ColumnInfo;

import java.util.List;

public class ErDiagramModels {

    public record TableNode(String schema, String name, List<ColumnInfo> columns) {
    }

    public record Relationship(
            String name,
            String fromTable,
            String fromColumn,
            String toSchema,
            String toTable,
            String toColumn
    ) {
    }

    public record SchemaGraph(List<TableNode> tables, List<Relationship> relationships) {
    }
}
