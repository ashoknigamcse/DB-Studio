package com.dbstudio.dashboard;

import com.dbstudio.dashboard.DashboardModels.CreateDashboardRequest;
import com.dbstudio.dashboard.DashboardModels.CreatePageRequest;
import com.dbstudio.dashboard.DashboardModels.DashboardResponse;
import com.dbstudio.dashboard.DashboardModels.FilterParam;
import com.dbstudio.dashboard.DashboardModels.PageResponse;
import com.dbstudio.dashboard.DashboardModels.UpdateDashboardRequest;
import com.dbstudio.dashboard.DashboardModels.UpdatePageRequest;
import com.dbstudio.dashboard.DashboardModels.WidgetRequest;
import com.dbstudio.dashboard.DashboardModels.WidgetResponse;
import com.dbstudio.data.DataModels.ColumnRangeResponse;
import com.dbstudio.data.DataModels.DistinctValuesResponse;
import com.dbstudio.sql.SqlModels.SqlExecutionResult;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class DashboardController {

    private final DashboardService dashboardService;
    private final WidgetDataService widgetDataService;

    public DashboardController(DashboardService dashboardService, WidgetDataService widgetDataService) {
        this.dashboardService = dashboardService;
        this.widgetDataService = widgetDataService;
    }

    @GetMapping("/api/connections/{connectionId}/dashboards")
    public List<DashboardResponse> listDashboards(@PathVariable Long connectionId) {
        return dashboardService.listDashboards(connectionId);
    }

    /** Every dashboard across every connection - backs the "All Dashboards"/"Public Dashboards" pages. */
    @GetMapping("/api/dashboards")
    public List<DashboardResponse> listAllDashboards() {
        return dashboardService.listAllDashboards();
    }

    @PostMapping("/api/connections/{connectionId}/dashboards")
    @ResponseStatus(HttpStatus.CREATED)
    public DashboardResponse createDashboard(@PathVariable Long connectionId, @Valid @RequestBody CreateDashboardRequest req) {
        return dashboardService.createDashboard(connectionId, req);
    }

    @GetMapping("/api/dashboards/{dashboardId}")
    public DashboardResponse getDashboard(@PathVariable Long dashboardId) {
        return dashboardService.getDashboard(dashboardId);
    }

    @PutMapping("/api/dashboards/{dashboardId}")
    public DashboardResponse updateDashboard(@PathVariable Long dashboardId, @Valid @RequestBody UpdateDashboardRequest req) {
        return dashboardService.updateDashboard(dashboardId, req);
    }

    @DeleteMapping("/api/dashboards/{dashboardId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDashboard(@PathVariable Long dashboardId) {
        dashboardService.deleteDashboard(dashboardId);
    }

    @GetMapping("/api/dashboards/{dashboardId}/pages")
    public List<PageResponse> listPages(@PathVariable Long dashboardId) {
        return dashboardService.listPages(dashboardId);
    }

    @PostMapping("/api/dashboards/{dashboardId}/pages")
    @ResponseStatus(HttpStatus.CREATED)
    public PageResponse createPage(@PathVariable Long dashboardId, @Valid @RequestBody CreatePageRequest req) {
        return dashboardService.createPage(dashboardId, req);
    }

    @PutMapping("/api/pages/{pageId}")
    public PageResponse updatePage(@PathVariable Long pageId, @Valid @RequestBody UpdatePageRequest req) {
        return dashboardService.updatePage(pageId, req);
    }

    @DeleteMapping("/api/pages/{pageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePage(@PathVariable Long pageId) {
        dashboardService.deletePage(pageId);
    }

    @GetMapping("/api/pages/{pageId}/widgets")
    public List<WidgetResponse> listWidgetsForPage(@PathVariable Long pageId) {
        return dashboardService.listWidgetsForPage(pageId);
    }

    @PostMapping("/api/pages/{pageId}/widgets")
    @ResponseStatus(HttpStatus.CREATED)
    public WidgetResponse createWidget(@PathVariable Long pageId, @Valid @RequestBody WidgetRequest req) {
        return dashboardService.createWidget(pageId, req);
    }

    @PutMapping("/api/widgets/{widgetId}")
    public WidgetResponse updateWidget(@PathVariable Long widgetId, @Valid @RequestBody WidgetRequest req) {
        return dashboardService.updateWidget(widgetId, req);
    }

    @DeleteMapping("/api/widgets/{widgetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteWidget(@PathVariable Long widgetId) {
        dashboardService.deleteWidget(widgetId);
    }

    /** offset is null for a normal single-shot fetch (unchanged behavior); non-null pages a TABLE widget
     * through its result set, fetchData() then reports whether another page follows via `truncated`. */
    public record WidgetDataRequest(List<FilterParam> filters, Integer offset) {
    }

    @PostMapping("/api/widgets/{widgetId}/data")
    public SqlExecutionResult widgetData(@PathVariable Long widgetId, @RequestBody(required = false) WidgetDataRequest req) {
        return widgetDataService.fetchData(widgetId, req != null ? req.filters() : null, req != null ? req.offset() : null);
    }

    /** Every distinct value of a filter widget's own target column - works for TABLE, SAVED_QUERY, and
     * blended widgets alike, unlike the older table-only distinct-values endpoint under /connections/. */
    @GetMapping("/api/widgets/{widgetId}/distinct-values")
    public DistinctValuesResponse widgetDistinctValues(@PathVariable Long widgetId) {
        return widgetDataService.fetchDistinctValues(widgetId);
    }

    /** MIN/MAX of a filter widget's target column - used to default FILTER_RANGE/FILTER_DATE_RANGE bounds
     * to the data's real span. */
    @GetMapping("/api/widgets/{widgetId}/column-range")
    public ColumnRangeResponse widgetColumnRange(@PathVariable Long widgetId) {
        return widgetDataService.fetchColumnRange(widgetId);
    }
}
