package com.dbstudio.dashboard;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.dashboard.DashboardModels.BlendSpec;
import com.dbstudio.dashboard.DashboardModels.FilterParam;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DbEngine;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.Dashboard;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.entity.SavedQuery;
import com.dbstudio.entity.Widget;
import com.dbstudio.entity.Widget.DataSourceType;
import com.dbstudio.repository.DashboardRepository;
import com.dbstudio.repository.SavedQueryRepository;
import com.dbstudio.sql.SqlExecutionService;
import com.dbstudio.sql.SqlModels;
import com.dbstudio.sql.SqlModels.SqlExecutionResult;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Re-runs a widget's underlying query live, so dashboards always show current data rather than a stale snapshot. */
@Service
public class WidgetDataService {

    /** Operators allowed in dashboard-level filter controls - deliberately smaller than the query builder's set. */
    private static final Set<String> ALLOWED_OPERATORS = Set.of("=", "IN", "LIKE", "BETWEEN");

    /** Output column name for a COUNT aggregate - COUNT(*) has no natural column of its own to alias as,
     * unlike SUM/AVG/MIN/MAX which keep the original column's name. The frontend saves yColumns as exactly
     * this literal when it sets Aggregate=COUNT, so the widget's existing chart-rendering code (which reads
     * data by column name) needs no changes to handle the COUNT case. */
    private static final String COUNT_ALIAS = "record_count";

    /** Safety ceiling for fetchDistinctValues() - mirrors RowBrowserService's DISTINCT_VALUES_HARD_CAP,
     * just smaller since this backs interactive filter dropdowns rather than a data-browsing UI. */
    private static final int DISTINCT_VALUES_HARD_CAP = 2000;

    private final DashboardService dashboardService;
    private final DashboardRepository dashboardRepository;
    private final SavedQueryRepository savedQueryRepository;
    private final SqlExecutionService sqlExecutionService;
    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;
    private final ObjectMapper objectMapper;
    private final int maxRows;
    private final int queryTimeoutSeconds;

    public WidgetDataService(DashboardService dashboardService, DashboardRepository dashboardRepository,
                              SavedQueryRepository savedQueryRepository, SqlExecutionService sqlExecutionService,
                              ConnectionService connectionService, DialectFactory dialectFactory, ObjectMapper objectMapper,
                              @Value("${app.sql.max-rows:1000}") int maxRows,
                              @Value("${app.sql.query-timeout-seconds:30}") int queryTimeoutSeconds) {
        this.dashboardService = dashboardService;
        this.dashboardRepository = dashboardRepository;
        this.savedQueryRepository = savedQueryRepository;
        this.sqlExecutionService = sqlExecutionService;
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
        this.objectMapper = objectMapper;
        this.maxRows = maxRows;
        this.queryTimeoutSeconds = queryTimeoutSeconds;
    }

    public SqlExecutionResult fetchData(Long widgetId, List<FilterParam> dashboardFilters, Integer offset) {
        Widget widget = dashboardService.findWidgetEntity(widgetId);
        Dashboard dashboard = dashboardRepository.findById(widget.getDashboardId())
                .orElseThrow(() -> new EntityNotFoundException("Dashboard not found: " + widget.getDashboardId()));
        Long connectionId = dashboard.getConnectionId();
        DbDialect dialect = dialectFor(connectionId);

        String sql = buildSourceSql(widget, dialect, connectionId);
        // A saved-query source already has its own LIMIT baked in and needs none of ours - unless blending
        // turned it into a fresh combined row set, which does.
        boolean needsOwnLimit = widget.getDataSourceType() != DataSourceType.SAVED_QUERY || hasAnyBlend(widget);

        // Widget-level filters (baked into the widget itself) always apply; dashboard filter controls
        // stack on top of them, both against the same restricted, parameterized operator set.
        List<FilterParam> allFilters = new ArrayList<>(readFilters(widget.getFiltersJson()));
        if (dashboardFilters != null) {
            allFilters.addAll(dashboardFilters);
        }

        List<Object> params = new ArrayList<>();
        if (!allFilters.isEmpty()) {
            StringBuilder wrapped = new StringBuilder("SELECT * FROM (").append(sql).append(") AS widget_source WHERE ");
            List<String> conditions = allFilters.stream().map(f -> renderCondition(dialect, f, params)).collect(Collectors.toList());
            wrapped.append(String.join(" AND ", conditions));
            sql = wrapped.toString();
        }

        boolean sortApplied = widget.getSortColumn() != null && !widget.getSortColumn().isBlank();

        // Aggregation: groups by xColumn (or, if the widget has none - KPI/GAUGE - collapses to one scalar
        // row across everything so far) before any sort/limit apply, so those act on the aggregated result.
        // A widget with bucket ranges configured always aggregates too - grouping by the bucket label
        // instead of xColumn's raw values, with a plain COUNT regardless of the widget's own Aggregate
        // setting (custom ranges only support "count of records per range" for now).
        List<DashboardModels.BucketRange> bucketRanges = readBucketRanges(widget.getBucketRangesJson());
        boolean hasBuckets = !bucketRanges.isEmpty() && widget.getXColumn() != null && !widget.getXColumn().isBlank();
        boolean hasAggregate = hasBuckets || (widget.getAggregate() != null && widget.getAggregate() != Widget.Aggregate.NONE
                && (widget.getAggregate() == Widget.Aggregate.COUNT || !readYColumns(widget.getYColumnsJson()).isEmpty()));
        if (hasAggregate) {
            // Only fall back to ordering buckets by their own definition order when the widget has no
            // explicit sort column of its own - an explicit sort (applied right below) always wins.
            sql = applyAggregate(dialect, sql, widget, hasBuckets ? bucketRanges : List.of(), !sortApplied);
            needsOwnLimit = true;
            // A widget's sortColumn can be stale relative to its current shape - e.g. it was a TABLE/chart
            // widget with an explicit sort, then got switched to SCORECARD/CUSTOM_TEXT (no xColumn at all,
            // just a scalar COUNT/aggregate row) without the sort being cleared. Post-aggregation, only the
            // group column (if any) and the aggregate output columns actually exist to sort by - ordering by
            // anything else (a raw source column that collapsed into the aggregate) is invalid SQL: with no
            // GROUP BY it's not in scope at all, and even with one it'd need to be the grouped column itself.
            if (sortApplied && !sortColumnValidAfterAggregate(widget, hasBuckets)) {
                sortApplied = false;
            }
        }

        if (sortApplied) {
            sql += "\nORDER BY " + dialect.quoteIdentifier(widget.getSortColumn())
                    + ("DESC".equalsIgnoreCase(widget.getSortDirection()) ? " DESC" : " ASC");
        }

        // Paging (offset != null, used by TABLE widgets) fetches one row past the page size so we can
        // tell the caller whether another page exists without a separate COUNT(*) - trimmed back off below.
        // Non-paged widgets (offset == null) keep the exact prior single-shot LIMIT behavior untouched.
        if (offset != null) {
            sql = applyPagedLimit(dialect, sql, widget.getRowLimit() + 1, offset, sortApplied);
        } else if (needsOwnLimit) {
            sql = applyLimit(dialect, sql, widget.getRowLimit());
        }

        SqlExecutionResult result = params.isEmpty()
                ? sqlExecutionService.execute(connectionId, sql)
                : executeWithParams(connectionId, sql, params);

        return offset != null ? trimToPage(result, widget.getRowLimit()) : result;
    }

    /** Every distinct value of a filter widget's target column, across its own source + any blends (no
     * dashboard filters applied - a filter control should offer every possible value, same as the
     * authenticated single-table distinct-values endpoint this mirrors for TABLE-only widgets). Backs both
     * the authenticated and public filter-control dropdowns; unlike the table-only endpoint, this also
     * works for SAVED_QUERY-sourced and blended widgets since it reuses the same source-building logic
     * fetchData() uses. */
    public com.dbstudio.data.DataModels.DistinctValuesResponse fetchDistinctValues(Long widgetId) {
        Widget widget = dashboardService.findWidgetEntity(widgetId);
        String column = widget.getXColumn();
        if (column == null || column.isBlank()) {
            return new com.dbstudio.data.DataModels.DistinctValuesResponse(List.of(), 0, false);
        }
        Dashboard dashboard = dashboardRepository.findById(widget.getDashboardId())
                .orElseThrow(() -> new EntityNotFoundException("Dashboard not found: " + widget.getDashboardId()));
        Long connectionId = dashboard.getConnectionId();
        DbDialect dialect = dialectFor(connectionId);

        String sourceSql = buildSourceSql(widget, dialect, connectionId);
        String col = dialect.quoteIdentifier(column);
        String sql = dialect.engine() == DbEngine.MSSQL
                ? "SELECT DISTINCT TOP " + DISTINCT_VALUES_HARD_CAP + " " + col + " FROM (" + sourceSql + ") AS distinct_source ORDER BY " + col
                : "SELECT DISTINCT " + col + " FROM (" + sourceSql + ") AS distinct_source ORDER BY " + col + " LIMIT " + DISTINCT_VALUES_HARD_CAP;

        SqlExecutionResult result = sqlExecutionService.execute(connectionId, sql);
        List<String> values = new ArrayList<>();
        for (List<Object> row : result.rows()) {
            Object v = row.get(0);
            if (v != null) {
                values.add(v.toString());
            }
        }
        return new com.dbstudio.data.DataModels.DistinctValuesResponse(values, values.size(), result.truncated());
    }

    /** MIN/MAX of a filter widget's target column - lets FILTER_RANGE/FILTER_DATE_RANGE default their
     * bounds to the data's real span instead of starting blank. Reuses buildSourceSql() the same way
     * fetchDistinctValues() does, so it's correct for TABLE, SAVED_QUERY, and blended widgets alike. */
    public com.dbstudio.data.DataModels.ColumnRangeResponse fetchColumnRange(Long widgetId) {
        Widget widget = dashboardService.findWidgetEntity(widgetId);
        String column = widget.getXColumn();
        if (column == null || column.isBlank()) {
            return new com.dbstudio.data.DataModels.ColumnRangeResponse(null, null);
        }
        Dashboard dashboard = dashboardRepository.findById(widget.getDashboardId())
                .orElseThrow(() -> new EntityNotFoundException("Dashboard not found: " + widget.getDashboardId()));
        Long connectionId = dashboard.getConnectionId();
        DbDialect dialect = dialectFor(connectionId);

        String sourceSql = buildSourceSql(widget, dialect, connectionId);
        String col = dialect.quoteIdentifier(column);
        String sql = "SELECT MIN(" + col + ") AS range_min, MAX(" + col + ") AS range_max FROM (" + sourceSql + ") AS range_source";

        SqlExecutionResult result = sqlExecutionService.execute(connectionId, sql);
        if (result.rows().isEmpty()) {
            return new com.dbstudio.data.DataModels.ColumnRangeResponse(null, null);
        }
        List<Object> row = result.rows().get(0);
        Object min = row.get(0);
        Object max = row.get(1);
        return new com.dbstudio.data.DataModels.ColumnRangeResponse(min != null ? min.toString() : null, max != null ? max.toString() : null);
    }

    /** True if this widget blends in a second (or third, ...) data source, in which case its combined
     * result is a fresh row set regardless of whether the primary source had its own row limit. */
    private boolean hasAnyBlend(Widget widget) {
        return (widget.getBlendSourceType() != null && widget.getBlendKey() != null && widget.getBlendForeignKey() != null)
                || !readBlends(widget.getExtraBlendsJson()).isEmpty();
    }

    /** Builds the widget's source query - its own table/saved query, LEFT JOINed with every blend in order
     * - with no filters/aggregation/sort/limit applied yet. Shared by fetchData() and fetchDistinctValues()
     * so both see exactly the same rows a chart on this widget would.
     *
     * A blend's join key column (e.g. "courseid") almost always exists under the same name on both sides -
     * that's how the two tables relate - so a naive "SELECT * FROM (left) JOIN (right)" collides on it (and
     * on any other same-named column) and the database rejects the query as a duplicate column name. Every
     * join here is instead given an explicit column list: the left side's columns keep their names, and any
     * right-side column whose name collides with one already in the combined result is suffixed "_2" (then
     * "_3", ... on further collisions across a multi-blend chain) so every output column stays unique. */
    private String buildSourceSql(Widget widget, DbDialect dialect, Long connectionId) {
        String sql = widget.getDataSourceType() == DataSourceType.SAVED_QUERY
                ? savedQuerySql(widget.getSavedQueryId())
                : tableSql(dialect, widget.getTableSchema(), widget.getTableName());
        List<String> knownColumns = null; // lazily introspected - only needed once a blend actually exists

        if (widget.getBlendSourceType() != null && widget.getBlendKey() != null && widget.getBlendForeignKey() != null) {
            String blendSql = widget.getBlendSourceType() == DataSourceType.SAVED_QUERY
                    ? savedQuerySql(widget.getBlendSavedQueryId())
                    : tableSql(dialect, widget.getBlendTableSchema(), widget.getBlendTableName());
            knownColumns = new ArrayList<>(introspectColumns(connectionId, sql));
            sql = joinBlend(dialect, sql, "blend_primary", knownColumns, blendSql, "blend_secondary",
                    introspectColumns(connectionId, blendSql), widget.getBlendKey(), widget.getBlendForeignKey());
        }

        List<BlendSpec> extraBlends = readBlends(widget.getExtraBlendsJson());
        int extraIndex = 0;
        for (BlendSpec blend : extraBlends) {
            String blendSql = blend.sourceType() == DataSourceType.SAVED_QUERY
                    ? savedQuerySql(blend.savedQueryId())
                    : tableSql(dialect, blend.tableSchema(), blend.tableName());
            if (knownColumns == null) {
                knownColumns = new ArrayList<>(introspectColumns(connectionId, sql));
            }
            sql = joinBlend(dialect, sql, "blend_combined", knownColumns, blendSql, "blend_extra_" + extraIndex++,
                    introspectColumns(connectionId, blendSql), blend.key(), blend.foreignKey());
        }
        return sql;
    }

    /** LEFT JOINs `rightSql` onto `leftSql` on `leftKey = rightKey`, with an explicit SELECT list so
     * same-named columns on both sides don't collide (see buildSourceSql's javadoc). `leftKnownColumns` is
     * mutated in place to become the combined result's own column list, ready to detect collisions against
     * a further blend chained after this one. */
    private String joinBlend(DbDialect dialect, String leftSql, String leftAlias, List<String> leftKnownColumns,
                              String rightSql, String rightAlias, List<String> rightColumns,
                              String leftKey, String rightKey) {
        String leftAliasQ = dialect.quoteIdentifier(leftAlias);
        String rightAliasQ = dialect.quoteIdentifier(rightAlias);

        List<String> selectList = new ArrayList<>();
        for (String col : leftKnownColumns) {
            selectList.add(leftAliasQ + "." + dialect.quoteIdentifier(col) + " AS " + dialect.quoteIdentifier(col));
        }
        for (String col : rightColumns) {
            String outputName = col;
            int suffix = 2;
            while (containsIgnoreCase(leftKnownColumns, outputName)) {
                outputName = col + "_" + suffix++;
            }
            selectList.add(rightAliasQ + "." + dialect.quoteIdentifier(col) + " AS " + dialect.quoteIdentifier(outputName));
            leftKnownColumns.add(outputName);
        }

        return "SELECT " + String.join(", ", selectList) + " FROM (" + leftSql + ") AS " + leftAliasQ
                + "\nLEFT JOIN (" + rightSql + ") AS " + rightAliasQ
                + " ON " + leftAliasQ + "." + dialect.quoteIdentifier(leftKey)
                + " = " + rightAliasQ + "." + dialect.quoteIdentifier(rightKey);
    }

    private boolean containsIgnoreCase(List<String> values, String target) {
        for (String value : values) {
            if (value.equalsIgnoreCase(target)) {
                return true;
            }
        }
        return false;
    }

    /** Column names of an arbitrary sub-query, without fetching any rows - wraps it in a `WHERE 1=0` probe
     * so this is cheap even against a huge source table. */
    private List<String> introspectColumns(Long connectionId, String sql) {
        String probe = "SELECT * FROM (" + sql + ") AS probe_source WHERE 1=0";
        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(probe);
             ResultSet rs = stmt.executeQuery()) {
            ResultSetMetaData meta = rs.getMetaData();
            List<String> columns = new ArrayList<>();
            for (int i = 1; i <= meta.getColumnCount(); i++) {
                columns.add(meta.getColumnLabel(i));
            }
            return columns;
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to introspect blend source columns: " + e.getMessage(), e);
        }
    }

    private String savedQuerySql(Long savedQueryId) {
        SavedQuery savedQuery = savedQueryRepository.findById(savedQueryId)
                .orElseThrow(() -> new EntityNotFoundException("Saved query not found: " + savedQueryId));
        return savedQuery.getGeneratedSql();
    }

    private String tableSql(DbDialect dialect, String schema, String tableName) {
        String qualified = (schema != null && !schema.isBlank())
                ? dialect.quoteIdentifier(schema) + "." + dialect.quoteIdentifier(tableName)
                : dialect.quoteIdentifier(tableName);
        return "SELECT * FROM " + qualified;
    }

    private List<FilterParam> readFilters(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<FilterParam>>() {
            });
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize widget filters: " + e.getMessage(), e);
        }
    }

    private List<String> readYColumns(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {
            });
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize widget columns: " + e.getMessage(), e);
        }
    }

    /** Wraps `sql` as `SELECT <xColumn or bucket expr>, <agg(y) AS y, ...> FROM (sql) GROUP BY <same>` -
     * or, for a widget with no xColumn (KPI/GAUGE), the same without the GROUP BY, collapsing to one scalar
     * row. When bucketRanges is non-empty, xColumn is grouped by a CASE-based bucket label instead of its
     * raw values (aliased back to xColumn's own name so the frontend's existing column-name-keyed chart
     * rendering needs no changes), and the measure is always a plain COUNT regardless of widget.getAggregate().
     * applyDefaultBucketOrder appends an ORDER BY that preserves the ranges' own definition order (otherwise
     * GROUP BY's row order is arbitrary) - the caller skips this when the widget has its own explicit sort. */
    private String applyAggregate(DbDialect dialect, String sql, Widget widget, List<DashboardModels.BucketRange> bucketRanges, boolean applyDefaultBucketOrder) {
        if (!bucketRanges.isEmpty()) {
            return applyBucketedAggregate(dialect, sql, widget.getXColumn(), bucketRanges, applyDefaultBucketOrder);
        }
        boolean hasGroup = widget.getXColumn() != null && !widget.getXColumn().isBlank();
        List<String> selectExprs = new ArrayList<>();
        if (hasGroup) {
            selectExprs.add(dialect.quoteIdentifier(widget.getXColumn()));
        }
        if (widget.getAggregate() == Widget.Aggregate.COUNT) {
            selectExprs.add("COUNT(*) AS " + dialect.quoteIdentifier(COUNT_ALIAS));
        } else {
            for (String y : readYColumns(widget.getYColumnsJson())) {
                selectExprs.add(widget.getAggregate() + "(" + dialect.quoteIdentifier(y) + ") AS " + dialect.quoteIdentifier(y));
            }
        }
        String aggAlias = dialect.quoteIdentifier(AGG_SOURCE_ALIAS);
        StringBuilder result = new StringBuilder("SELECT ").append(String.join(", ", selectExprs))
                .append("\nFROM (").append(sql).append(") AS ").append(aggAlias);
        if (hasGroup) {
            result.append("\nGROUP BY ").append(dialect.quoteIdentifier(widget.getXColumn()));
        }
        return result.toString();
    }

    /** True if widget.getSortColumn() actually names a column present in the aggregated result shape
     * applyAggregate()/applyBucketedAggregate() produces: the group column (xColumn, or the bucket label
     * aliased back to xColumn) and/or the aggregate output columns (COUNT_ALIAS, or each yColumn for
     * SUM/AVG/MIN/MAX which keep their original names). Anything else - most commonly a sort column left
     * over from before the widget had no xColumn at all (KPI/SCORECARD/CUSTOM_TEXT) - can't be ordered by
     * post-aggregation. */
    private boolean sortColumnValidAfterAggregate(Widget widget, boolean hasBuckets) {
        String sortCol = widget.getSortColumn();
        if (hasBuckets) {
            return sortCol.equals(widget.getXColumn()) || sortCol.equals(COUNT_ALIAS);
        }
        boolean hasGroup = widget.getXColumn() != null && !widget.getXColumn().isBlank();
        if (hasGroup && sortCol.equals(widget.getXColumn())) {
            return true;
        }
        if (widget.getAggregate() == Widget.Aggregate.COUNT) {
            return sortCol.equals(COUNT_ALIAS);
        }
        return readYColumns(widget.getYColumnsJson()).contains(sortCol);
    }

    /** Alias for applyAggregate's/applyBucketedAggregate's innermost FROM subquery. */
    private static final String AGG_SOURCE_ALIAS = "agg_source";

    /** Bucketing needs its own two-level query shape, not just a variant of the plain-column path above:
     * `SELECT bucket-label-expr AS "__bucket_label", bucket-rank-expr AS "__bucket_rank" FROM (sql) AS
     * agg_source` first materializes the CASE-derived label as a real, plain column, *then* an outer query
     * groups by that plain column name - `SELECT "__bucket_label" AS xColumn, COUNT(*) FROM (...) GROUP BY
     * "__bucket_label" ORDER BY MIN("__bucket_rank")`. Grouping by an actual column instead of repeating (or
     * positionally referencing) the CASE expression itself sidesteps an H2 quirk (error 90016, "column must
     * be in the GROUP BY list") that rejected every variant of grouping/ordering by the expression directly,
     * even when it was textually identical to the SELECT list's - H2 flags the raw source column nested
     * inside the CASE as ungrouped regardless of how the outer expression itself is referenced. MIN() over
     * "__bucket_rank" is safe (not "picking an arbitrary value") since every row in one bucket group shares
     * the exact same rank by construction. */
    private String applyBucketedAggregate(DbDialect dialect, String sql, String xColumn, List<DashboardModels.BucketRange> bucketRanges, boolean applyDefaultOrder) {
        String aggAlias = dialect.quoteIdentifier(AGG_SOURCE_ALIAS);
        String col = aggAlias + "." + dialect.quoteIdentifier(xColumn);
        String labelCol = dialect.quoteIdentifier("__bucket_label");
        String rankCol = dialect.quoteIdentifier("__bucket_rank");

        String inner = "SELECT " + bucketCaseExpression(col, bucketRanges) + " AS " + labelCol
                + ", " + bucketRankExpression(col, bucketRanges) + " AS " + rankCol
                + "\nFROM (" + sql + ") AS " + aggAlias;

        StringBuilder outer = new StringBuilder("SELECT ").append(labelCol).append(" AS ").append(dialect.quoteIdentifier(xColumn))
                .append(", COUNT(*) AS ").append(dialect.quoteIdentifier(COUNT_ALIAS))
                .append("\nFROM (").append(inner).append(") AS ").append(dialect.quoteIdentifier("bucket_source"))
                .append("\nGROUP BY ").append(labelCol);
        if (applyDefaultOrder) {
            outer.append("\nORDER BY MIN(").append(rankCol).append(")");
        }
        return outer.toString();
    }

    /** `CASE WHEN col >= lo AND col < hi THEN 'label' ... END` across every range, in the order given -
     * a bucket range with both bounds null (fully open) matches everything an earlier range didn't. */
    private String bucketCaseExpression(String col, List<DashboardModels.BucketRange> ranges) {
        StringBuilder sb = new StringBuilder("CASE");
        for (DashboardModels.BucketRange r : ranges) {
            sb.append(" WHEN ").append(bucketCondition(col, r)).append(" THEN ").append(sqlStringLiteral(r.label()));
        }
        sb.append(" END");
        return sb.toString();
    }

    /** Same shape as bucketCaseExpression but yields each range's position (0, 1, 2, ...) instead of its
     * label, purely so the outer query can order by range definition order rather than label text. */
    private String bucketRankExpression(String col, List<DashboardModels.BucketRange> ranges) {
        StringBuilder sb = new StringBuilder("CASE");
        for (int i = 0; i < ranges.size(); i++) {
            sb.append(" WHEN ").append(bucketCondition(col, ranges.get(i))).append(" THEN ").append(i);
        }
        sb.append(" END");
        return sb.toString();
    }

    private String bucketCondition(String col, DashboardModels.BucketRange r) {
        List<String> parts = new ArrayList<>();
        // min()/max() are validated numeric input (Double), never raw user text, so embedding them as
        // literals here (rather than a bind parameter) carries no injection risk.
        if (r.min() != null) parts.add(col + " >= " + r.min());
        if (r.max() != null) parts.add(col + " < " + r.max());
        return parts.isEmpty() ? "1=1" : String.join(" AND ", parts);
    }

    private String sqlStringLiteral(String s) {
        return "'" + s.replace("'", "''") + "'";
    }

    private List<DashboardModels.BucketRange> readBucketRanges(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<DashboardModels.BucketRange>>() {
            });
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize widget bucket ranges: " + e.getMessage(), e);
        }
    }

    private List<BlendSpec> readBlends(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<BlendSpec>>() {
            });
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize widget blends: " + e.getMessage(), e);
        }
    }

    private String applyLimit(DbDialect dialect, String sql, int rowLimit) {
        return dialect.engine() == DbEngine.MSSQL
                ? "SELECT TOP " + rowLimit + " * FROM (" + sql + ") AS limited_source"
                : sql + " LIMIT " + rowLimit;
    }

    /** OFFSET-based paging for TABLE widgets. MSSQL's OFFSET/FETCH syntax requires an ORDER BY, unlike its
     * TOP-based single-shot path above - synthesize a no-op one when the widget itself has no sort column. */
    private String applyPagedLimit(DbDialect dialect, String sql, int fetchRows, int offset, boolean sortApplied) {
        if (dialect.engine() == DbEngine.MSSQL) {
            String orderBy = sortApplied ? "" : "\nORDER BY (SELECT NULL)";
            return sql + orderBy + "\nOFFSET " + offset + " ROWS FETCH NEXT " + fetchRows + " ROWS ONLY";
        }
        return sql + "\nLIMIT " + fetchRows + " OFFSET " + offset;
    }

    /** Strips the lookahead row applyPagedLimit fetched, and reports whether it existed (i.e. whether
     * another page follows) as the result's `truncated` flag - the signal ResultsGrid's Next button reads. */
    private SqlExecutionResult trimToPage(SqlExecutionResult result, int pageSize) {
        boolean hasMore = result.rows().size() > pageSize;
        List<List<Object>> pageRows = hasMore ? result.rows().subList(0, pageSize) : result.rows();
        return new SqlExecutionResult(result.isResultSet(), result.columns(), pageRows, pageRows.size(), hasMore, result.executionTimeMs(), result.message());
    }

    private SqlExecutionResult executeWithParams(Long connectionId, String sql, List<Object> params) {
        long start = System.currentTimeMillis();
        try (Connection conn = connectionService.openConnection(connectionId);
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setQueryTimeout(queryTimeoutSeconds);
            stmt.setMaxRows(maxRows + 1);
            for (int i = 0; i < params.size(); i++) {
                stmt.setObject(i + 1, params.get(i));
            }
            try (ResultSet rs = stmt.executeQuery()) {
                return readResultSet(rs, System.currentTimeMillis() - start);
            }
        } catch (SQLException e) {
            throw new IllegalStateException("Widget query failed: " + e.getMessage(), e);
        }
    }

    private String renderCondition(DbDialect dialect, FilterParam f, List<Object> params) {
        String op = f.operator().toUpperCase();
        if (!ALLOWED_OPERATORS.contains(op)) {
            throw new IllegalArgumentException("Unsupported filter operator: " + f.operator());
        }
        String col = dialect.quoteIdentifier(f.column());
        switch (op) {
            case "IN" -> {
                if (f.values() == null || f.values().isEmpty()) {
                    throw new IllegalArgumentException("IN filter requires at least one value");
                }
                String placeholders = f.values().stream().map(v -> "?").collect(Collectors.joining(", "));
                f.values().forEach(v -> params.add(String.valueOf(v)));
                return castToText(dialect, col) + " IN (" + placeholders + ")";
            }
            case "BETWEEN" -> {
                if (f.values() == null || f.values().size() != 2) {
                    throw new IllegalArgumentException("BETWEEN filter requires exactly two values");
                }
                Object lo = f.values().get(0);
                Object hi = f.values().get(1);
                params.add(lo);
                params.add(hi);
                // FILTER_RANGE sends real numbers (bind fine as-is against a numeric column). FILTER_DATE_RANGE
                // sends "yyyy-MM-dd" strings from a native <input type="date">, which - same root cause as the
                // "=" case above - Postgres refuses to compare against a date/timestamp column without an
                // explicit cast ("operator does not exist: date >= character varying"). Only cast when the
                // values actually look like that date format, so numeric ranges are never touched.
                if (looksLikeIsoDate(lo) && looksLikeIsoDate(hi)) {
                    return col + " BETWEEN CAST(? AS DATE) AND CAST(? AS DATE)";
                }
                return col + " BETWEEN ? AND ?";
            }
            // "=" and "LIKE" - both driven by FILTER_DROPDOWN/CHECKLIST/INPUT, whose values always come
            // from a distinct-value string list or free text, never the column's real DB type. Casting the
            // column to text (rather than trying to cast the parameter to whatever the column's type is)
            // keeps this correct regardless of the underlying column type - e.g. filtering an `integer`
            // column by a value picked from its (string) distinct-values list, which previously failed on
            // Postgres with "operator does not exist: integer = character varying" since it refuses to
            // implicitly compare a bound VARCHAR parameter against an integer column.
            default -> {
                params.add(String.valueOf(f.value()));
                return castToText(dialect, col) + " " + op + " ?";
            }
        }
    }

    private boolean looksLikeIsoDate(Object v) {
        return v instanceof String s && s.matches("\\d{4}-\\d{2}-\\d{2}");
    }

    private String castToText(DbDialect dialect, String quotedColumnSql) {
        String type = dialect.engine() == DbEngine.MYSQL ? "CHAR" : "VARCHAR";
        return "CAST(" + quotedColumnSql + " AS " + type + ")";
    }

    private SqlExecutionResult readResultSet(ResultSet rs, long elapsedMs) throws SQLException {
        ResultSetMetaData meta = rs.getMetaData();
        int columnCount = meta.getColumnCount();
        List<String> columns = new ArrayList<>();
        for (int i = 1; i <= columnCount; i++) {
            columns.add(meta.getColumnLabel(i));
        }
        List<List<Object>> rows = new ArrayList<>();
        int count = 0;
        while (rs.next() && count < maxRows) {
            List<Object> row = new ArrayList<>(columnCount);
            for (int i = 1; i <= columnCount; i++) {
                row.add(rs.getObject(i));
            }
            rows.add(row);
            count++;
        }
        boolean truncated = count == maxRows && rs.next();
        return new SqlModels.SqlExecutionResult(true, columns, rows, rows.size(), truncated, elapsedMs, null);
    }

    private DbDialect dialectFor(Long connectionId) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        return dialectFactory.get(entity.getEngine());
    }
}
