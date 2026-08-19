package com.dbstudio.schema;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public class SchemaDdlModels {

    public record ColumnDefinitionDto(
            @NotBlank String name,
            @NotBlank String type,
            Integer length,
            Integer precision,
            Integer scale,
            boolean nullable,
            boolean primaryKey,
            boolean autoIncrement,
            String defaultValue
    ) {
    }

    public record CreateTableRequest(
            String schema,
            @NotBlank String tableName,
            @NotEmpty @Valid List<ColumnDefinitionDto> columns
    ) {
    }

    public record AddColumnRequest(@Valid ColumnDefinitionDto column) {
    }

    public record RenameRequest(@NotBlank String newName) {
    }

    public record DdlResult(boolean success, String executedSql) {
    }
}
