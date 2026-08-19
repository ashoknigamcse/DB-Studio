package com.dbstudio.dashboard;

import com.dbstudio.dashboard.DashboardModels.BlendSpec;
import com.dbstudio.dashboard.DashboardModels.CreateDashboardRequest;
import com.dbstudio.dashboard.DashboardModels.CreatePageRequest;
import com.dbstudio.dashboard.DashboardModels.DashboardResponse;
import com.dbstudio.dashboard.DashboardModels.FilterParam;
import com.dbstudio.dashboard.DashboardModels.PageResponse;
import com.dbstudio.dashboard.DashboardModels.PublicDashboardSummary;
import com.dbstudio.dashboard.DashboardModels.UpdateDashboardRequest;
import com.dbstudio.dashboard.DashboardModels.UpdatePageRequest;
import com.dbstudio.dashboard.DashboardModels.WidgetRequest;
import com.dbstudio.dashboard.DashboardModels.WidgetResponse;
import com.dbstudio.entity.Dashboard;
import com.dbstudio.entity.DashboardPage;
import com.dbstudio.entity.Widget;
import com.dbstudio.repository.DashboardPageRepository;
import com.dbstudio.repository.DashboardRepository;
import com.dbstudio.repository.WidgetRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class DashboardService {

    private static final String DEFAULT_PAGE_NAME = "Page 1";

    private final DashboardRepository dashboardRepository;
    private final DashboardPageRepository dashboardPageRepository;
    private final WidgetRepository widgetRepository;
    private final ObjectMapper objectMapper;

    public DashboardService(DashboardRepository dashboardRepository, DashboardPageRepository dashboardPageRepository,
                             WidgetRepository widgetRepository, ObjectMapper objectMapper) {
        this.dashboardRepository = dashboardRepository;
        this.dashboardPageRepository = dashboardPageRepository;
        this.widgetRepository = widgetRepository;
        this.objectMapper = objectMapper;
    }

    public List<DashboardResponse> listDashboards(Long connectionId) {
        return dashboardRepository.findByConnectionId(connectionId).stream().map(this::toResponse).collect(Collectors.toList());
    }

    /** Every dashboard across every connection, public and private alike - for the "All Dashboards"/
     * "Public Dashboards" nav pages, which aren't scoped to a single selected connection like the plain
     * "Dashboards" page is. */
    public List<DashboardResponse> listAllDashboards() {
        return dashboardRepository.findAll().stream().map(this::toResponse).collect(Collectors.toList());
    }

    public DashboardResponse getDashboard(Long id) {
        return toResponse(dashboardRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("Dashboard not found: " + id)));
    }

    // --- Unauthenticated, PUBLIC-visibility-only access, used by PublicDashboardController --------------
    // Every method here re-checks visibility itself (never trusts a caller-supplied "yes it's public") and
    // throws the same EntityNotFoundException a missing id would, so a private dashboard's existence isn't
    // distinguishable from a nonexistent one to an anonymous caller.

    public List<PublicDashboardSummary> listPublicDashboards() {
        return dashboardRepository.findByVisibility(Dashboard.Visibility.PUBLIC).stream()
                .map(d -> new PublicDashboardSummary(d.getId(), d.getName(), d.getUpdatedAt()))
                .collect(Collectors.toList());
    }

    public DashboardResponse getPublicDashboard(Long id) {
        return toResponse(requirePublicDashboard(id));
    }

    public List<PageResponse> listPublicPages(Long dashboardId) {
        requirePublicDashboard(dashboardId);
        return listPages(dashboardId);
    }

    public List<WidgetResponse> listPublicWidgetsForPage(Long pageId) {
        DashboardPage page = dashboardPageRepository.findById(pageId).orElseThrow(() -> new EntityNotFoundException("Page not found: " + pageId));
        requirePublicDashboard(page.getDashboardId());
        return listWidgetsForPage(pageId);
    }

    /** Guard for the public widget-data endpoint - callers must call this before running the widget's
     * query, since WidgetDataService itself has no notion of visibility. */
    public void assertWidgetIsPublic(Long widgetId) {
        Widget w = widgetRepository.findById(widgetId).orElseThrow(() -> new EntityNotFoundException("Widget not found: " + widgetId));
        requirePublicDashboard(w.getDashboardId());
    }

    private Dashboard requirePublicDashboard(Long dashboardId) {
        Dashboard d = dashboardRepository.findById(dashboardId).orElseThrow(() -> new EntityNotFoundException("Dashboard not found: " + dashboardId));
        if (d.getVisibility() != Dashboard.Visibility.PUBLIC) {
            throw new EntityNotFoundException("Dashboard not found: " + dashboardId);
        }
        return d;
    }

    public DashboardResponse createDashboard(Long connectionId, CreateDashboardRequest req) {
        Dashboard d = new Dashboard();
        d.setConnectionId(connectionId);
        d.setName(req.name());
        Dashboard saved = dashboardRepository.save(d);

        DashboardPage page = new DashboardPage();
        page.setDashboardId(saved.getId());
        page.setName(DEFAULT_PAGE_NAME);
        dashboardPageRepository.save(page);

        return toResponse(saved);
    }

    public DashboardResponse updateDashboard(Long id, UpdateDashboardRequest req) {
        Dashboard d = dashboardRepository.findById(id).orElseThrow(() -> new EntityNotFoundException("Dashboard not found: " + id));
        d.setName(req.name());
        d.setThemeJson(writeContent(req.theme()));
        // Visibility is opt-in: a request that omits it (older client, or a caller only touching the
        // theme) must never silently flip a dashboard public, so null leaves the current value alone.
        if (req.visibility() != null) {
            d.setVisibility(req.visibility());
        }
        d.setUpdatedAt(Instant.now());
        return toResponse(dashboardRepository.save(d));
    }

    public void deleteDashboard(Long id) {
        if (!dashboardRepository.existsById(id)) {
            throw new EntityNotFoundException("Dashboard not found: " + id);
        }
        widgetRepository.findByDashboardIdOrderBySortOrder(id).forEach(w -> widgetRepository.deleteById(w.getId()));
        dashboardPageRepository.findByDashboardIdOrderBySortOrder(id).forEach(p -> dashboardPageRepository.deleteById(p.getId()));
        dashboardRepository.deleteById(id);
    }

    /** Lazily migrates dashboards created before multi-page existed: creates a default page and reassigns
     * any orphaned (pageId == null) widgets onto it, the first time this dashboard's pages are requested. */
    public List<PageResponse> listPages(Long dashboardId) {
        List<DashboardPage> pages = dashboardPageRepository.findByDashboardIdOrderBySortOrder(dashboardId);
        if (pages.isEmpty()) {
            if (!dashboardRepository.existsById(dashboardId)) {
                throw new EntityNotFoundException("Dashboard not found: " + dashboardId);
            }
            DashboardPage page = new DashboardPage();
            page.setDashboardId(dashboardId);
            page.setName(DEFAULT_PAGE_NAME);
            DashboardPage saved = dashboardPageRepository.save(page);
            widgetRepository.findByPageIdIsNullAndDashboardId(dashboardId).forEach(w -> {
                w.setPageId(saved.getId());
                widgetRepository.save(w);
            });
            pages = List.of(saved);
        }
        return pages.stream().map(this::toResponse).collect(Collectors.toList());
    }

    public PageResponse createPage(Long dashboardId, CreatePageRequest req) {
        if (!dashboardRepository.existsById(dashboardId)) {
            throw new EntityNotFoundException("Dashboard not found: " + dashboardId);
        }
        int nextOrder = dashboardPageRepository.findByDashboardIdOrderBySortOrder(dashboardId).size();
        DashboardPage page = new DashboardPage();
        page.setDashboardId(dashboardId);
        page.setName(req.name());
        page.setSortOrder(nextOrder);
        return toResponse(dashboardPageRepository.save(page));
    }

    public PageResponse updatePage(Long pageId, UpdatePageRequest req) {
        DashboardPage page = dashboardPageRepository.findById(pageId).orElseThrow(() -> new EntityNotFoundException("Page not found: " + pageId));
        page.setName(req.name());
        if (req.sortOrder() != null) {
            page.setSortOrder(req.sortOrder());
        }
        page.setBackgroundColor(req.backgroundColor());
        page.setCanvasWidth(req.canvasWidth());
        page.setCanvasHeight(req.canvasHeight());
        return toResponse(dashboardPageRepository.save(page));
    }

    public void deletePage(Long pageId) {
        DashboardPage page = dashboardPageRepository.findById(pageId).orElseThrow(() -> new EntityNotFoundException("Page not found: " + pageId));
        List<DashboardPage> siblings = dashboardPageRepository.findByDashboardIdOrderBySortOrder(page.getDashboardId());
        if (siblings.size() <= 1) {
            throw new IllegalArgumentException("Cannot delete the only page on a dashboard");
        }
        widgetRepository.findByPageIdOrderBySortOrder(pageId).forEach(w -> widgetRepository.deleteById(w.getId()));
        dashboardPageRepository.deleteById(pageId);
    }

    public List<WidgetResponse> listWidgets(Long dashboardId) {
        return widgetRepository.findByDashboardIdOrderBySortOrder(dashboardId).stream().map(this::toResponse).collect(Collectors.toList());
    }

    public List<WidgetResponse> listWidgetsForPage(Long pageId) {
        return widgetRepository.findByPageIdOrderBySortOrder(pageId).stream().map(this::toResponse).collect(Collectors.toList());
    }

    public WidgetResponse createWidget(Long pageId, WidgetRequest req) {
        DashboardPage page = dashboardPageRepository.findById(pageId).orElseThrow(() -> new EntityNotFoundException("Page not found: " + pageId));
        Widget w = new Widget();
        w.setDashboardId(page.getDashboardId());
        w.setPageId(pageId);
        applyRequest(w, req);
        Dashboard d = dashboardRepository.findById(page.getDashboardId()).orElseThrow();
        d.setUpdatedAt(Instant.now());
        dashboardRepository.save(d);
        return toResponse(widgetRepository.save(w));
    }

    public WidgetResponse updateWidget(Long widgetId, WidgetRequest req) {
        Widget w = widgetRepository.findById(widgetId).orElseThrow(() -> new EntityNotFoundException("Widget not found: " + widgetId));
        applyRequest(w, req);
        w.setUpdatedAt(Instant.now());
        return toResponse(widgetRepository.save(w));
    }

    public void deleteWidget(Long widgetId) {
        if (!widgetRepository.existsById(widgetId)) {
            throw new EntityNotFoundException("Widget not found: " + widgetId);
        }
        widgetRepository.deleteById(widgetId);
    }

    public Widget findWidgetEntity(Long widgetId) {
        return widgetRepository.findById(widgetId).orElseThrow(() -> new EntityNotFoundException("Widget not found: " + widgetId));
    }

    private void applyRequest(Widget w, WidgetRequest req) {
        w.setTitle(req.title());
        w.setChartType(req.chartType());
        w.setDataSourceType(req.dataSourceType());
        w.setTableSchema(req.tableSchema());
        w.setTableName(req.tableName());
        w.setSavedQueryId(req.savedQueryId());
        w.setXColumn(req.xColumn());
        w.setYColumnsJson(writeList(req.yColumns()));
        w.setMaxValue(req.maxValue());
        w.setAggregate(req.aggregate() != null ? req.aggregate() : Widget.Aggregate.NONE);
        w.setContentJson(writeContent(req.content()));
        // A row limit under 1 (0, or a stray negative value) would silently make the widget's live
        // query always return nothing - never worth persisting, so fall back to the default instead.
        w.setRowLimit(req.rowLimit() != null && req.rowLimit() >= 1 ? req.rowLimit() : 100);
        w.setSortOrder(req.sortOrder() != null ? req.sortOrder() : 0);
        w.setPosX(req.posX());
        w.setPosY(req.posY());
        w.setWidth(req.width());
        w.setHeight(req.height());
        w.setFiltersJson(writeFilters(req.filters()));
        w.setSortColumn(req.sortColumn());
        w.setSortDirection(req.sortDirection());
        w.setStyleJson(writeContent(req.style()));
        w.setBlendSourceType(req.blendSourceType());
        w.setBlendTableSchema(req.blendTableSchema());
        w.setBlendTableName(req.blendTableName());
        w.setBlendSavedQueryId(req.blendSavedQueryId());
        w.setBlendKey(req.blendKey());
        w.setBlendForeignKey(req.blendForeignKey());
        w.setExtraBlendsJson(writeBlends(req.extraBlends()));
        w.setBucketRangesJson(writeBucketRanges(req.bucketRanges()));
    }

    private String writeBucketRanges(List<DashboardModels.BucketRange> ranges) {
        try {
            return objectMapper.writeValueAsString(ranges != null ? ranges : List.of());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize widget bucket ranges: " + e.getMessage(), e);
        }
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

    private String writeBlends(List<BlendSpec> blends) {
        try {
            return objectMapper.writeValueAsString(blends != null ? blends : List.of());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize widget blends: " + e.getMessage(), e);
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

    private String writeContent(Object content) {
        if (content == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(content);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize widget content: " + e.getMessage(), e);
        }
    }

    private Object readContent(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, Object.class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize widget content: " + e.getMessage(), e);
        }
    }

    private String writeFilters(List<FilterParam> filters) {
        try {
            return objectMapper.writeValueAsString(filters != null ? filters : List.of());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize widget filters: " + e.getMessage(), e);
        }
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

    private String writeList(List<String> values) {
        try {
            return objectMapper.writeValueAsString(values != null ? values : List.of());
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize widget columns: " + e.getMessage(), e);
        }
    }

    private List<String> readList(String json) {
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

    private DashboardResponse toResponse(Dashboard d) {
        Dashboard.Visibility visibility = d.getVisibility() != null ? d.getVisibility() : Dashboard.Visibility.PRIVATE;
        return new DashboardResponse(d.getId(), d.getConnectionId(), d.getName(), visibility, d.getCreatedAt(), d.getUpdatedAt(), readContent(d.getThemeJson()));
    }

    private PageResponse toResponse(DashboardPage p) {
        return new PageResponse(p.getId(), p.getDashboardId(), p.getName(), p.getSortOrder(), p.getCreatedAt(),
                p.getBackgroundColor(), p.getCanvasWidth(), p.getCanvasHeight());
    }

    private WidgetResponse toResponse(Widget w) {
        Widget.Aggregate aggregate = w.getAggregate() != null ? w.getAggregate() : Widget.Aggregate.NONE;
        return new WidgetResponse(w.getId(), w.getDashboardId(), w.getPageId(), w.getTitle(), w.getChartType(), w.getDataSourceType(),
                w.getTableSchema(), w.getTableName(), w.getSavedQueryId(), w.getXColumn(), readList(w.getYColumnsJson()),
                w.getMaxValue(), aggregate, readContent(w.getContentJson()), w.getRowLimit(), w.getSortOrder(),
                w.getPosX(), w.getPosY(), w.getWidth(), w.getHeight(),
                readFilters(w.getFiltersJson()), w.getSortColumn(), w.getSortDirection(), readContent(w.getStyleJson()),
                w.getBlendSourceType(), w.getBlendTableSchema(), w.getBlendTableName(), w.getBlendSavedQueryId(),
                w.getBlendKey(), w.getBlendForeignKey(), readBlends(w.getExtraBlendsJson()),
                readBucketRanges(w.getBucketRangesJson()));
    }
}
