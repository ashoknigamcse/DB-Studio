import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Dashboard } from '../api/types'
import { useConnections } from '../context/ConnectionContext'

/** Shared by the "All Dashboards" and "Public Dashboards" nav pages - both list every dashboard across
 * every connection (unlike the plain "Dashboards" page, which is scoped to whichever single connection is
 * currently selected), just filtered differently. Clicking a card opens a read-only preview of what it
 * actually looks like (DashboardViewPage) rather than jumping straight into the editor. */
export default function DashboardsOverview({ publicOnly }: { publicOnly: boolean }) {
  const { connections } = useConnections()
  const navigate = useNavigate()
  const [dashboards, setDashboards] = useState<Dashboard[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.get('/dashboards').then((res) => setDashboards(res.data)).catch((err) => setError(err.message))
  }, [])

  const connectionName = (id: number) => connections.find((c) => c.id === id)?.name ?? `Connection #${id}`

  const filtered = publicOnly ? dashboards.filter((d) => d.visibility === 'PUBLIC') : dashboards

  return (
    <div className="dashboards-list-page">
      {error && <div className="error-text">{error}</div>}
      <section className="dashboards-grid">
        {filtered.map((d) => (
          <div key={d.id} className="dashboard-card" onClick={() => navigate(`/dashboards/${d.id}/view`)}>
            <h3>{d.name}</h3>
            <span className={`visibility-badge visibility-badge-${d.visibility.toLowerCase()}`}>
              {d.visibility === 'PUBLIC' ? '🌐 Public' : '🔒 Private'}
            </span>
            <span className="qb-muted">{connectionName(d.connectionId)}</span>
            <span className="qb-muted">updated {new Date(d.updatedAt).toLocaleString()}</span>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="empty-state">{publicOnly ? 'No public dashboards yet.' : 'No dashboards yet.'}</div>
        )}
      </section>
    </div>
  )
}
