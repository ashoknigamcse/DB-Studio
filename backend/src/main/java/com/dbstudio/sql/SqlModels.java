package com.dbstudio.sql;

import jakarta.validation.constraints.NotBlank;

import java.util.List;

public class SqlModels {

    public record ExecuteSqlRequest(@NotBlank String sql) {
    }

    public record SqlExecutionResult(
            boolean isResultSet,
            List<String> columns,
            List<List<Object>> rows,
            int rowCount,
            boolean truncated,
            long executionTimeMs,
            String message
    ) {
    }
}
