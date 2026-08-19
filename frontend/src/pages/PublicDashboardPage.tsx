import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Dashboard, DashboardFilterParam, DashboardPage, Widget } from '../api/types'
import { CONTENT_CHART_TYPES, FILTER_CHART_TYPES } from '../api/types'
import WidgetCard from '../components/WidgetCard'
import { defaultWidgetPosition } from '../components/DashboardCanvas'
import { getContrastBorderColor, getContrastGridColor, getContrastHoverColor, getContrastMutedColor, getContrastTextColor } from '../utils/color'

/** Read-only view of a PUBLIC dashboard, reachable without logging in - no editing chrome, no drag/resize,
 * but filter controls do work (via the unauthenticated /api/public/widgets/{id}/distinct-values endpoint),
 * same as the authenticated designer. Widgets are laid out exactly where their owner placed them, all
 * fetching live data through /api/public/*. */
export default function PublicDashboardPage() {
  const { dashboardId } = useParams()
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [pages, setPages] = useState<DashboardPage[]>([])
  const [activePageId, setActivePageId] = useState<number | null>(null)
  const [widgets, setWidgets] = useState<Widget[]>([])
  const [error, setError] = useState<string | null>(null)
  // Keyed by "widgetId:column" so multiple filter controls targeting the same column don't clobber each other.
  const [activeFilters, setActiveFilters] = useState<Record<string, DashboardFilterParam>>({})

  function handleFilterChange(widgetId: number, column: string, param: DashboardFilterParam | null) {
    const key = `${widgetId}:${column}`
    setActiveFilters((prev) => {
      const next = { ...prev }
      if (param) next[key] = param
      else delete next[key]
      return next
    })
  }

  useEffect(() => {
    if (!dashboardId) return
    api.get(`/public/dashboards/${dashboardId}`).then((res) => setDashboard(res.data)).catch(() => setError('This dashboard is not public, or no longer exists.'))
    api.get(`/public/dashboards/${dashboardId}/pages`).then((res) => {
      const loaded: DashboardPage[] = res.data
      setPages(loaded)
      setActivePageId(loaded[0]?.id ?? null)
    }).catch(() => setError('This dashboard is not public, or no longer exists.'))
  }, [dashboardId])

  useEffect(() => {
    if (!activePageId) { setWidgets([]); return }
    api.get(`/public/pages/${activePageId}/widgets`).then((res) => setWidgets(res.data)).catch(() => {})
  }, [activePageId])

  if (error) {
    return (
      <div className="public-dashboard-page public-dashboard-error">
        <div className="error-text">{error}</div>
        <Link to="/login">← Back</Link>
      </div>
    )
  }

  if (!dashboard) {
    return <div className="public-dashboard-page empty-state">Loading…</div>
  }

  const activePage = pages.find((p) => p.id === activePageId) ?? null

  // A page's own background (Page Settings > Style) wins over the dashboard-wide theme background - both
  // feed the SAME --dash-bg custom property that the canvas itself reads (see .dashboard-canvas's
  // background-color rule in App.css), so the page and its canvas are always exactly one matching color
  // instead of a colored box sitting on a differently-colored page behind it.
  const resolvedBg = activePage?.backgroundColor || dashboard.theme?.backgroundColor || undefined
  const widgetBg = dashboard.theme?.widgetBackgroundColor || undefined
  const themeVars = {
    '--dash-accent': dashboard.theme?.accentColor || undefined,
    '--dash-bg': resolvedBg,
    '--widget-bg': widgetBg,
    '--widget-fg': widgetBg ? getContrastTextColor(widgetBg) : undefined,
    '--widget-border': getContrastBorderColor(widgetBg),
    '--widget-muted': getContrastMutedColor(widgetBg),
    '--widget-grid': getContrastGridColor(widgetBg),
    '--widget-hover': getContrastHoverColor(widgetBg),
    fontFamily: dashboard.theme?.fontFamily || undefined,
  } as React.CSSProperties

  // Reading order (top-to-bottom, then left-to-right) rather than whatever order the API returned them
  // in. On desktop this is invisible (every widget is absolutely positioned regardless of DOM order), but
  // on a narrow screen the layout below collapses to a single stacked column that follows DOM order, so
  // getting this order right is what makes the mobile view read the same way the desktop canvas looks.
  const orderedWidgets = [...widgets].sort((a, b) => {
    const ra = a.posX != null && a.posY != null ? a : { ...a, ...defaultWidgetPosition(widgets.indexOf(a), a.chartType) }
    const rb = b.posX != null && b.posY != null ? b : { ...b, ...defaultWidgetPosition(widgets.indexOf(b), b.chartType) }
    return (ra.posY! - rb.posY!) || (ra.posX! - rb.posX!)
  })

  const autoHeight = widgets.reduce((max, w, i) => {
    const rect = w.posX != null && w.posY != null && w.width != null && w.height != null
      ? { posY: w.posY, height: w.height }
      : defaultWidgetPosition(i, w.chartType)
    return Math.max(max, rect.posY + rect.height + 40)
  }, 400)
  const hasFixedSize = activePage?.canvasWidth != null && activePage?.canvasHeight != null
  // Centered rather than pinned to the left edge - matters once a page has a fixed canvas size narrower
  // than the browser window (margin:auto is a no-op for the default 100%-wide auto-fit canvas).
  const canvasStyle: React.CSSProperties = hasFixedSize
    ? { width: activePage!.canvasWidth!, height: activePage!.canvasHeight!, maxWidth: '100%', margin: '0 auto' }
    : { height: autoHeight, margin: '0 auto' }

  return (
    <div className="public-dashboard-page" style={themeVars}>
      <div className="public-dashboard-header">
        <Link to="/login" className="public-dashboard-brand">DB Studio</Link>
        <h1>{dashboard.name}</h1>
      </div>

      {pages.length > 1 && (
        <div className="page-tabs public-dashboard-tabs">
          {pages.map((p) => (
            <button key={p.id} className={p.id === activePageId ? 'active' : ''} onClick={() => setActivePageId(p.id)}>{p.name}</button>
          ))}
        </div>
      )}

      <div className="dashboard-canvas" style={canvasStyle}>
        {orderedWidgets.map((w, i) => {
          const rect = w.posX != null && w.posY != null && w.width != null && w.height != null
            ? { posX: w.posX, posY: w.posY, width: w.width, height: w.height }
            : defaultWidgetPosition(i, w.chartType)
          // Every non-data widget stays borderless/backgroundless here too - matching the designer, text/
          // image/embed/shape/filter widgets all sit directly on the canvas rather than inside a chrome-y box.
          const isBare = CONTENT_CHART_TYPES.includes(w.chartType) || FILTER_CHART_TYPES.includes(w.chartType)
          return (
            <div key={w.id} className={`canvas-widget ${isBare ? 'canvas-widget-bare-item' : 'canvas-widget-public'}`} style={{ left: rect.posX, top: rect.posY, width: rect.width, height: rect.height }}>
              <div className={isBare ? 'canvas-widget-body' : 'canvas-widget-body canvas-widget-body-public'}>
                <WidgetCard
                  connectionId={dashboard.connectionId}
                  widget={w}
                  activeFilters={activeFilters}
                  onFilterChange={handleFilterChange}
                  publicMode
                  seriesColors={dashboard.theme?.seriesColors}
                />
              </div>
            </div>
          )
        })}
        {widgets.length === 0 && <div className="empty-state">This dashboard has no widgets yet.</div>}
      </div>
    </div>
  )
}
