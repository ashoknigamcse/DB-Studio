package com.dbstudio.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "widget")
public class Widget {

    public enum ChartType {
        BAR, LINE, PIE, TABLE, KPI,
        AREA, DONUT, SCATTER, COMBO, RADAR, FUNNEL, TREEMAP, GAUGE,
        // Static content - no data source at all.
        LABEL, IMAGE, URL_EMBED, SHAPE,
        // Filter controls - drive dashboard-level filtering of other widgets.
        FILTER_DROPDOWN, FILTER_CHECKLIST, FILTER_INPUT, FILTER_RANGE, FILTER_DATE_RANGE
    }

    public enum DataSourceType {
        TABLE, SAVED_QUERY
    }

    /** Same vocabulary as the query builder's aggregates. NONE (default) plots the widget's raw rows as-is
     * - unchanged legacy behavior. Anything else groups by xColumn (or, if the widget has no xColumn - KPI/
     * GAUGE - collapses to a single scalar value across all matching rows) before charting. */
    public enum Aggregate {
        NONE, COUNT, SUM, AVG, MIN, MAX
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "dashboard_id", nullable = false)
    private Long dashboardId;

    /** Nullable only for widgets created before multi-page dashboards existed - DashboardService lazily
     * migrates those onto an auto-created default page the first time the dashboard's pages are listed. */
    @Column(name = "page_id")
    private Long pageId;

    @Column(nullable = false)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(name = "chart_type", nullable = false)
    private ChartType chartType;

    @Enumerated(EnumType.STRING)
    @Column(name = "data_source_type")
    private DataSourceType dataSourceType;

    @Column(name = "table_schema")
    private String tableSchema;

    @Column(name = "table_name")
    private String tableName;

    @Column(name = "saved_query_id")
    private Long savedQueryId;

    @Column(name = "x_column")
    private String xColumn;

    /** JSON-encoded list of value-series column names (bar/line can have multiple; pie/KPI use the first). */
    @Lob
    @Column(name = "y_columns_json")
    private String yColumnsJson;

    /** GAUGE only: the scale's upper bound. Null means the frontend picks a sensible scale from the value itself. */
    @Column(name = "max_value")
    private Double maxValue;

    /** Not DB-level NOT NULL - same reasoning as Dashboard.visibility: this column was added after widgets
     * already existed, and a legacy row can be null here. Every reader treats null the same as NONE. */
    @Enumerated(EnumType.STRING)
    @Column(name = "aggregate")
    private Aggregate aggregate = Aggregate.NONE;

    /**
     * JSON-encoded, type-specific settings that don't warrant their own column: Label text/font,
     * Image/URL Embed target URL, Shape kind/color, filter-control extras (e.g. a numeric range's min/max).
     */
    @Lob
    @Column(name = "content_json")
    private String contentJson;

    @Column(name = "row_limit", nullable = false)
    private int rowLimit = 100;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    /** Free-form canvas position/size in pixels. Null on widgets created before the canvas existed -
     * the frontend falls back to an auto-flow position for those until the user drags/resizes them. */
    @Column(name = "pos_x")
    private Integer posX;

    @Column(name = "pos_y")
    private Integer posY;

    @Column(name = "width")
    private Integer width;

    @Column(name = "height")
    private Integer height;

    /** JSON-encoded List<FilterParam> - conditions always applied to this widget's own data, independent
     * of (and combined with) any dashboard-level filter control the user has active. */
    @Lob
    @Column(name = "filters_json")
    private String filtersJson;

    @Column(name = "sort_column")
    private String sortColumn;

    @Column(name = "sort_direction")
    private String sortDirection;

    /** JSON-encoded chart appearance settings (color, legend/gridlines/data-label toggles, decimal places) -
     * opaque to the backend, just persisted and handed back for the frontend to apply. */
    @Lob
    @Column(name = "style_json")
    private String styleJson;

    /** Data blending: optionally LEFT JOIN a second data source onto this widget's primary one, on
     * blendKey (primary column) = blendForeignKey (secondary column), before filters/sort/limit apply. */
    @Enumerated(EnumType.STRING)
    @Column(name = "blend_source_type")
    private DataSourceType blendSourceType;

    @Column(name = "blend_table_schema")
    private String blendTableSchema;

    @Column(name = "blend_table_name")
    private String blendTableName;

    @Column(name = "blend_saved_query_id")
    private Long blendSavedQueryId;

    @Column(name = "blend_key")
    private String blendKey;

    @Column(name = "blend_foreign_key")
    private String blendForeignKey;

    /** JSON-encoded List<BlendSpec> for a second, third, ... blended source beyond the primary blend
     * fields above (which cover the first one) - each LEFT JOINed in sequence, in the order listed. */
    @Lob
    @Column(name = "extra_blends_json")
    private String extraBlendsJson;

    /** JSON-encoded List<BucketRange> (label + min/max bounds) - when set, xColumn is grouped into these
     * user-named ranges instead of its raw values before charting (e.g. income brackets), and the widget's
     * own Aggregate is ignored in favor of a plain COUNT per range. Null/empty means no bucketing - unchanged
     * legacy behavior. */
    @Lob
    @Column(name = "bucket_ranges_json")
    private String bucketRangesJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getDashboardId() {
        return dashboardId;
    }

    public void setDashboardId(Long dashboardId) {
        this.dashboardId = dashboardId;
    }

    public Long getPageId() {
        return pageId;
    }

    public void setPageId(Long pageId) {
        this.pageId = pageId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public ChartType getChartType() {
        return chartType;
    }

    public void setChartType(ChartType chartType) {
        this.chartType = chartType;
    }

    public DataSourceType getDataSourceType() {
        return dataSourceType;
    }

    public void setDataSourceType(DataSourceType dataSourceType) {
        this.dataSourceType = dataSourceType;
    }

    public String getTableSchema() {
        return tableSchema;
    }

    public void setTableSchema(String tableSchema) {
        this.tableSchema = tableSchema;
    }

    public String getTableName() {
        return tableName;
    }

    public void setTableName(String tableName) {
        this.tableName = tableName;
    }

    public Long getSavedQueryId() {
        return savedQueryId;
    }

    public void setSavedQueryId(Long savedQueryId) {
        this.savedQueryId = savedQueryId;
    }

    public String getXColumn() {
        return xColumn;
    }

    public void setXColumn(String xColumn) {
        this.xColumn = xColumn;
    }

    public String getYColumnsJson() {
        return yColumnsJson;
    }

    public void setYColumnsJson(String yColumnsJson) {
        this.yColumnsJson = yColumnsJson;
    }

    public Double getMaxValue() {
        return maxValue;
    }

    public void setMaxValue(Double maxValue) {
        this.maxValue = maxValue;
    }

    public Aggregate getAggregate() {
        return aggregate;
    }

    public void setAggregate(Aggregate aggregate) {
        this.aggregate = aggregate;
    }

    public String getContentJson() {
        return contentJson;
    }

    public void setContentJson(String contentJson) {
        this.contentJson = contentJson;
    }

    public int getRowLimit() {
        return rowLimit;
    }

    public void setRowLimit(int rowLimit) {
        this.rowLimit = rowLimit;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public Integer getPosX() {
        return posX;
    }

    public void setPosX(Integer posX) {
        this.posX = posX;
    }

    public Integer getPosY() {
        return posY;
    }

    public void setPosY(Integer posY) {
        this.posY = posY;
    }

    public Integer getWidth() {
        return width;
    }

    public void setWidth(Integer width) {
        this.width = width;
    }

    public Integer getHeight() {
        return height;
    }

    public void setHeight(Integer height) {
        this.height = height;
    }

    public String getFiltersJson() {
        return filtersJson;
    }

    public void setFiltersJson(String filtersJson) {
        this.filtersJson = filtersJson;
    }

    public String getSortColumn() {
        return sortColumn;
    }

    public void setSortColumn(String sortColumn) {
        this.sortColumn = sortColumn;
    }

    public String getSortDirection() {
        return sortDirection;
    }

    public void setSortDirection(String sortDirection) {
        this.sortDirection = sortDirection;
    }

    public String getStyleJson() {
        return styleJson;
    }

    public void setStyleJson(String styleJson) {
        this.styleJson = styleJson;
    }

    public DataSourceType getBlendSourceType() {
        return blendSourceType;
    }

    public void setBlendSourceType(DataSourceType blendSourceType) {
        this.blendSourceType = blendSourceType;
    }

    public String getBlendTableSchema() {
        return blendTableSchema;
    }

    public void setBlendTableSchema(String blendTableSchema) {
        this.blendTableSchema = blendTableSchema;
    }

    public String getBlendTableName() {
        return blendTableName;
    }

    public void setBlendTableName(String blendTableName) {
        this.blendTableName = blendTableName;
    }

    public Long getBlendSavedQueryId() {
        return blendSavedQueryId;
    }

    public void setBlendSavedQueryId(Long blendSavedQueryId) {
        this.blendSavedQueryId = blendSavedQueryId;
    }

    public String getBlendKey() {
        return blendKey;
    }

    public void setBlendKey(String blendKey) {
        this.blendKey = blendKey;
    }

    public String getBlendForeignKey() {
        return blendForeignKey;
    }

    public void setBlendForeignKey(String blendForeignKey) {
        this.blendForeignKey = blendForeignKey;
    }

    public String getExtraBlendsJson() {
        return extraBlendsJson;
    }

    public void setExtraBlendsJson(String extraBlendsJson) {
        this.extraBlendsJson = extraBlendsJson;
    }

    public String getBucketRangesJson() {
        return bucketRangesJson;
    }

    public void setBucketRangesJson(String bucketRangesJson) {
        this.bucketRangesJson = bucketRangesJson;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
