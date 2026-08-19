import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { PublicDashboardSummary } from '../api/types'

/** The center panel of the login page - every dashboard its owner has marked Public, fetched without
 * authentication. Private dashboards never appear here (the backend never returns them from this endpoint). */
export default function PublicDashboardGallery() {
  const [dashboards, setDashboards] = useState<PublicDashboardSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.get('/public/dashboards')
      .then((res) => setDashboards(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load public dashboards'))
  }, [])

  return (
    <div className="public-gallery">
      <h2>Public dashboards</h2>
      <p className="qb-muted">Live data, no sign-in required.</p>

      {error && <div className="error-text">{error}</div>}
      {dashboards && dashboards.length === 0 && (
        <div className="empty-state public-gallery-empty">No public dashboards yet.</div>
      )}
      {dashboards === null && !error && <div className="empty-state">Loading…</div>}

      <div className="public-gallery-grid">
        {dashboards?.map((d) => (
          <Link key={d.id} to={`/public/dashboards/${d.id}`} className="public-gallery-card">
            <span className="public-gallery-card-icon">📊</span>
            <span className="public-gallery-card-name">{d.name}</span>
            <span className="public-gallery-card-updated">Updated {new Date(d.updatedAt).toLocaleDateString()}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
