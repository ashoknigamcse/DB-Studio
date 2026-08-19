package com.dbstudio.querybuilder;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public class QueryBuilderModels {

    public enum JoinType {
        INNER, LEFT, RIGHT, FULL, CROSS
    }

    public enum Aggregate {
        NONE, COUNT, SUM, AVG, MIN, MAX
    }

    public record TableRef(String schema, @NotBlank String name, @NotBlank String alias) {
    }

    public record ColumnRef(@NotBlank String tableAlias, @NotBlank String column) {
    }

    /** onLeft/onRight are only required for non-CROSS joins - a CROSS JOIN has no ON clause. */
    public record JoinSpec(@NotNull JoinType type, @NotNull TableRef table, ColumnRef onLeft, ColumnRef onRight) {
    }

    /** condition is optional - when present, this column's aggregate only counts/sums rows matching it (conditional aggregation), e.g. COUNT(CASE WHEN age >= 60 THEN 1 END). */
    public record SelectedColumn(@NotBlank String tableAlias, @NotBlank String column, String alias, Aggregate aggregate,
                                  ConditionSpec condition) {
    }

    /** A single-condition filter scoped to one SELECT column's aggregate (not the query-wide WHERE). Same operator vocabulary as FilterSpec. */
    public record ConditionSpec(@NotBlank String tableAlias, @NotBlank String column, @NotBlank String operator,
                                 Object value, List<Object> values) {
    }

    /** WHERE-clause condition against a raw table column. For IN/NOT IN/BETWEEN/NOT BETWEEN use `values`; otherwise `value`. */
    public record FilterSpec(@NotBlank String tableAlias, @NotBlank String column, @NotBlank String operator,
                              Object value, List<Object> values) {
    }

    /** HAVING-clause condition against one of the query's own SELECT output aliases (post-aggregation). */
    public record HavingSpec(@NotBlank String columnAlias, @NotBlank String operator, Object value, List<Object> values) {
    }

    public record OrderSpec(@NotBlank String tableAlias, @NotBlank String column, String direction) {
    }

    /** When baseSavedQueryId is set, the query's FROM source is another saved query's result (chained/nested
     * queries) rather than a raw table - baseTable.alias() still names it for column references, but its
     * schema/name are ignored since there is no real table backing it. */
    public record QuerySpec(
            @NotNull TableRef baseTable,
            Long baseSavedQueryId,
            List<JoinSpec> joins,
            @NotEmpty List<SelectedColumn> columns,
            boolean distinct,
            List<FilterSpec> filters,
            List<ColumnRef> groupBy,
            List<HavingSpec> having,
            List<OrderSpec> orderBy,
            Integer limit,
            Integer offset
    ) {
    }

    public record GeneratedSql(String sql) {
    }

    public record SaveQueryRequest(@NotBlank String name, @NotNull QuerySpec spec) {
    }

    public record SavedQueryResponse(Long id, String name, QuerySpec spec, String generatedSql, java.time.Instant createdAt) {
    }
}
