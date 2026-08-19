import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Dashboard, DashboardFilterParam, DashboardPage, Widget } from '../api/types'
import { CONTENT_CHART_TYPES, FILTER_CHART_TYPES } from '../api/types'
import WidgetCard from '../components/WidgetCard'
import { defaultWidgetPosition } from '../components/DashboardCanvas'
import { getContrastBorderColor, getContrastGridColor, getContrastHoverColor, getContrastMutedColor, getContrastTextColor } from '../utils/color'

/** Authenticated, read-only "what does this actually look like" preview - reached by clicking a card on
 * the All Dashboards / Public Dashboards pages. Same rendering as the standalone PublicDashboardPage, but
 * hits the normal authenticated endpoints (so it works for private dashboards too, not just public ones)
 * with WidgetCard's edit chrome hidden via hideActions rather than switching to the unauthenticated
 * /api/public/* API that publicMode would use. */
export default function DashboardViewPage() {
  const { dashboardId } = useParams()
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [pages, setPages] = useState<DashboardPage[]>([])
  const [activePageId, setActivePageId] = useState<number | null>(null)
  const [widgets, setWidgets] = useState<Widget[]>([])
  const [error, setError] = useState<string | null>(null)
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
    api.get(`/dashboards/${dashboardId}`).then((res) => setDashboard(res.data)).catch(() => setError('This dashboard no longer exists.'))
    api.get(`/dashboards/${dashboardId}/pages`).then((res) => {
      const loaded: DashboardPage[] = res.data
      setPages(loaded)
      setActivePageId(loaded[0]?.id ?? null)
    }).catch(() => setError('This dashboard no longer exists.'))
  }, [dashboardId])

  useEffect(() => {
    if (!activePageId) { setWidgets([]); return }
    api.get(`/pages/${activePageId}/widgets`).then((res) => setWidgets(res.data)).catch(() => {})
  }, [activePageId])

  if (error) {
    return (
      <div className="public-dashboard-page public-dashboard-error">
        <div className="error-text">{error}</div>
        <Link to="/all-dashboards">← Back</Link>
      </div>
    )
  }

  if (!dashboard) {
    return <div className="public-dashboard-page empty-state">Loading…</div>
  }

  const activePage = pages.find((p) => p.id === activePageId) ?? null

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
  const canvasStyle: React.CSSProperties = hasFixedSize
    ? { width: activePage!.canvasWidth!, height: activePage!.canvasHeight!, maxWidth: '100%', margin: '0 auto' }
    : { height: autoHeight, margin: '0 auto' }

  return (
    <div className="public-dashboard-page" style={themeVars}>
      <div className="public-dashboard-header">
        <Link to="/all-dashboards" className="public-dashboard-brand">← All Dashboards</Link>
        <h1>{dashboard.name}</h1>
        <Link to={`/dashboards/${dashboard.id}`} className="dashboard-view-edit-link">Edit</Link>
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
          const isBare = CONTENT_CHART_TYPES.includes(w.chartType) || FILTER_CHART_TYPES.includes(w.chartType)
          return (
            <div key={w.id} className={`canvas-widget ${isBare ? 'canvas-widget-bare-item' : 'canvas-widget-public'}`} style={{ left: rect.posX, top: rect.posY, width: rect.width, height: rect.height }}>
              <div className={isBare ? 'canvas-widget-body' : 'canvas-widget-body canvas-widget-body-public'}>
                <WidgetCard
                  connectionId={dashboard.connectionId}
                  widget={w}
                  activeFilters={activeFilters}
                  onFilterChange={handleFilterChange}
                  hideActions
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
