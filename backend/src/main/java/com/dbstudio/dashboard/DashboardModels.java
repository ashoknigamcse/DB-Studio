package com.dbstudio.dashboard;

import com.dbstudio.entity.Dashboard.Visibility;
import com.dbstudio.entity.Widget.Aggregate;
import com.dbstudio.entity.Widget.ChartType;
import com.dbstudio.entity.Widget.DataSourceType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;

public class DashboardModels {

    public record CreateDashboardRequest(@NotBlank String name) {
    }

    /** Both fields optional/partial-update in spirit, but since this is the only mutator we just require
     * the caller to resend the current name/visibility alongside whatever theme it wants persisted. */
    public record UpdateDashboardRequest(@NotBlank String name, Object theme, Visibility visibility) {
    }

    public record DashboardResponse(Long id, Long connectionId, String name, Visibility visibility, Instant createdAt, Instant updatedAt, Object theme) {
    }

    /** Minimal, safe-to-expose-anonymously listing for the public gallery on the login page - deliberately
     * omits connectionId/theme/etc. that DashboardResponse carries for the authenticated app. */
    public record PublicDashboardSummary(Long id, String name, Instant updatedAt) {
    }

    public record CreatePageRequest(@NotBlank String name) {
    }

    /** backgroundColor/canvasWidth/canvasHeight are always resent with whatever the page currently has -
     * the Page Settings panel round-trips the full state rather than doing a partial update, so null here
     * genuinely means "clear this back to the default" (dashboard theme background / auto-fit canvas). */
    public record UpdatePageRequest(@NotBlank String name, Integer sortOrder, String backgroundColor, Integer canvasWidth, Integer canvasHeight) {
    }

    public record PageResponse(Long id, Long dashboardId, String name, int sortOrder, Instant createdAt,
                                String backgroundColor, Integer canvasWidth, Integer canvasHeight) {
    }

    /** dataSourceType/tableName/savedQueryId are null for static content widgets (LABEL/IMAGE/URL_EMBED/SHAPE).
     * blend* fields are null unless this widget blends a second data source onto its primary one.
     * extraBlends holds any third, fourth, ... source beyond that first blend, each LEFT JOINed in order. */
    public record WidgetRequest(
            @NotBlank String title,
            @NotNull ChartType chartType,
            DataSourceType dataSourceType,
            String tableSchema,
            String tableName,
            Long savedQueryId,
            String xColumn,
            List<String> yColumns,
            Double maxValue,
            Aggregate aggregate,
            Object content,
            Integer rowLimit,
            Integer sortOrder,
            Integer posX,
            Integer posY,
            Integer width,
            Integer height,
            List<FilterParam> filters,
            String sortColumn,
            String sortDirection,
            Object style,
            DataSourceType blendSourceType,
            String blendTableSchema,
            String blendTableName,
            Long blendSavedQueryId,
            String blendKey,
            String blendForeignKey,
            List<BlendSpec> extraBlends,
            List<BucketRange> bucketRanges
    ) {
    }

    public record WidgetResponse(
            Long id,
            Long dashboardId,
            Long pageId,
            String title,
            ChartType chartType,
            DataSourceType dataSourceType,
            String tableSchema,
            String tableName,
            Long savedQueryId,
            String xColumn,
            List<String> yColumns,
            Double maxValue,
            Aggregate aggregate,
            Object content,
            int rowLimit,
            int sortOrder,
            Integer posX,
            Integer posY,
            Integer width,
            Integer height,
            List<FilterParam> filters,
            String sortColumn,
            String sortDirection,
            Object style,
            DataSourceType blendSourceType,
            String blendTableSchema,
            String blendTableName,
            Long blendSavedQueryId,
            String blendKey,
            String blendForeignKey,
            List<BlendSpec> extraBlends,
            List<BucketRange> bucketRanges
    ) {
    }

    /** One additional blended source beyond the widget's primary blend* fields - key/foreignKey mirror
     * blendKey/blendForeignKey's meaning: key is a column already available on the widget's combined data
     * so far, foreignKey is the matching column on this new source. */
    public record BlendSpec(
            @NotNull DataSourceType sourceType,
            String tableSchema,
            String tableName,
            Long savedQueryId,
            @NotBlank String key,
            @NotBlank String foreignKey
    ) {
    }

    /** A single filter applied at query time - either a dashboard-level control (Dropdown/Range/Date-range)
     * or a per-widget filter baked into the widget itself; both use the same restricted operator set. */
    public record FilterParam(@NotBlank String column, @NotBlank String operator, Object value, List<Object> values) {
    }

    /** One user-named bucket for grouping a numeric xColumn into ranges instead of its raw values (e.g.
     * income brackets). min/max are both inclusive-lower/exclusive-upper (min <= x < max); either may be
     * null for an open-ended bucket ("under 100000" / "500000 and up"). */
    public record BucketRange(@NotBlank String label, Double min, Double max) {
    }
}
