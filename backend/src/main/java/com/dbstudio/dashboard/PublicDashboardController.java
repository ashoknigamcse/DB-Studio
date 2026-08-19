package com.dbstudio.dashboard;

import com.dbstudio.dashboard.DashboardModels.DashboardResponse;
import com.dbstudio.dashboard.DashboardModels.FilterParam;
import com.dbstudio.dashboard.DashboardModels.PageResponse;
import com.dbstudio.dashboard.DashboardModels.PublicDashboardSummary;
import com.dbstudio.dashboard.DashboardModels.WidgetResponse;
import com.dbstudio.data.DataModels.ColumnRangeResponse;
import com.dbstudio.data.DataModels.DistinctValuesResponse;
import com.dbstudio.sql.SqlModels.SqlExecutionResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Unauthenticated mirror of DashboardController's read paths, scoped to Visibility.PUBLIC dashboards
 * only - backs the login page's public gallery and the standalone public dashboard viewer. Every method
 * re-checks visibility itself via DashboardService (never trusts the caller), and widget data is live -
 * the same real query a logged-in user would get, just without requiring a session. Permitted through
 * SecurityConfig's /api/public/** rule. */
@RestController
public class PublicDashboardController {

    private final DashboardService dashboardService;
    private final WidgetDataService widgetDataService;

    public PublicDashboardController(DashboardService dashboardService, WidgetDataService widgetDataService) {
        this.dashboardService = dashboardService;
        this.widgetDataService = widgetDataService;
    }

    @GetMapping("/api/public/dashboards")
    public List<PublicDashboardSummary> listPublicDashboards() {
        return dashboardService.listPublicDashboards();
    }

    @GetMapping("/api/public/dashboards/{dashboardId}")
    public DashboardResponse getPublicDashboard(@PathVariable Long dashboardId) {
        return dashboardService.getPublicDashboard(dashboardId);
    }

    @GetMapping("/api/public/dashboards/{dashboardId}/pages")
    public List<PageResponse> listPublicPages(@PathVariable Long dashboardId) {
        return dashboardService.listPublicPages(dashboardId);
    }

    @GetMapping("/api/public/pages/{pageId}/widgets")
    public List<WidgetResponse> listPublicWidgetsForPage(@PathVariable Long pageId) {
        return dashboardService.listPublicWidgetsForPage(pageId);
    }

    public record PublicWidgetDataRequest(List<FilterParam> filters, Integer offset) {
    }

    @PostMapping("/api/public/widgets/{widgetId}/data")
    public SqlExecutionResult publicWidgetData(@PathVariable Long widgetId, @RequestBody(required = false) PublicWidgetDataRequest req) {
        dashboardService.assertWidgetIsPublic(widgetId);
        return widgetDataService.fetchData(widgetId, req != null ? req.filters() : null, req != null ? req.offset() : null);
    }

    @GetMapping("/api/public/widgets/{widgetId}/distinct-values")
    public DistinctValuesResponse publicWidgetDistinctValues(@PathVariable Long widgetId) {
        dashboardService.assertWidgetIsPublic(widgetId);
        return widgetDataService.fetchDistinctValues(widgetId);
    }

    @GetMapping("/api/public/widgets/{widgetId}/column-range")
    public ColumnRangeResponse publicWidgetColumnRange(@PathVariable Long widgetId) {
        dashboardService.assertWidgetIsPublic(widgetId);
        return widgetDataService.fetchColumnRange(widgetId);
    }
}
