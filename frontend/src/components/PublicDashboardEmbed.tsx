import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Dashboard, DashboardPage, Widget } from '../api/types'
import { CONTENT_CHART_TYPES, FILTER_CHART_TYPES } from '../api/types'
import WidgetCard from './WidgetCard'

/** Live, compact preview of one public dashboard for the landing page - same unauthenticated /api/public/*
 * endpoints PublicDashboardPage itself uses, so what a visitor sees here is real, current data rather than
 * a static mockup. Laid out as a responsive grid (not the owner's exact canvas positions) and capped to a
 * handful of chart/table widgets, since this is a teaser rather than the full dashboard. */
export default function PublicDashboardEmbed({ dashboardId, maxWidgets = 4 }: { dashboardId: number; maxWidgets?: number }) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [widgets, setWidgets] = useState<Widget[] | null>(null)

  useEffect(() => {
    let cancelled = false
    api.get(`/public/dashboards/${dashboardId}`).then((res) => { if (!cancelled) setDashboard(res.data) }).catch(() => {})
    api.get(`/public/dashboards/${dashboardId}/pages`).then((res) => {
      const firstPage: DashboardPage | undefined = res.data[0]
      if (!firstPage) { if (!cancelled) setWidgets([]); return }
      api.get(`/public/pages/${firstPage.id}/widgets`).then((r) => { if (!cancelled) setWidgets(r.data) }).catch(() => {})
    }).catch(() => {})
    return () => { cancelled = true }
  }, [dashboardId])

  if (!dashboard || !widgets) return null

  // TABLE widgets are real chart types but a wide data grid is a poor landing-page teaser - it reads as
  // "just a spreadsheet" rather than showcasing the dashboard - so visual charts are shown first, with any
  // TABLE only filling remaining slots after every chart has had a chance to appear.
  const candidates = widgets.filter((w) => !CONTENT_CHART_TYPES.includes(w.chartType) && !FILTER_CHART_TYPES.includes(w.chartType))
  const charts = candidates.filter((w) => w.chartType !== 'TABLE')
  const tables = candidates.filter((w) => w.chartType === 'TABLE')
  const dataWidgets = [...charts, ...tables].slice(0, maxWidgets)

  if (dataWidgets.length === 0) return null

  return (
    <div className="landing-embed">
      <div className="landing-embed-header">
        <span className="landing-embed-name">📊 {dashboard.name}</span>
        <Link to={`/public/dashboards/${dashboardId}`}>Open full dashboard →</Link>
      </div>
      <div className="landing-embed-grid">
        {dataWidgets.map((w) => (
          <div key={w.id} className="landing-embed-tile">
            <div className="landing-embed-tile-title">{w.title}</div>
            <WidgetCard connectionId={dashboard.connectionId} widget={w} publicMode hideActions seriesColors={dashboard.theme?.seriesColors} />
          </div>
        ))}
      </div>
    </div>
  )
}
