import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Dashboard } from '../api/types'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'

export default function DashboardsListPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('dashboards')
  const navigate = useNavigate()
  const [dashboards, setDashboards] = useState<Dashboard[]>([])
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)

  function refresh() {
    if (!activeConnection) return
    api.get(`/connections/${activeConnection.id}/dashboards`).then((res) => setDashboards(res.data)).catch((err) => setError(err.message))
  }

  useEffect(refresh, [activeConnection])

  async function handleCreate() {
    if (!activeConnection || !newName.trim()) return
    try {
      const res = await api.post(`/connections/${activeConnection.id}/dashboards`, { name: newName.trim() })
      setNewName('')
      refresh()
      navigate(`/dashboards/${res.data.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed')
    }
  }

  async function handleDelete(id: number, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Delete this dashboard and all its widgets?')) return
    await api.delete(`/dashboards/${id}`)
    refresh()
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to view dashboards.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="dashboards-list-page">
      <section className="connection-form">
        <h2>New Dashboard</h2>
        <div className="form-grid">
          <label>
            Name
            <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleCreate()} />
          </label>
        </div>
        <div className="form-actions">
          <button onClick={handleCreate} disabled={!newName.trim()}>Create Dashboard</button>
        </div>
        {error && <div className="error-text">{error}</div>}
      </section>

      <section className="dashboards-grid">
        {dashboards.map((d) => (
          <div key={d.id} className="dashboard-card" onClick={() => navigate(`/dashboards/${d.id}`)}>
            <h3>{d.name}</h3>
            <span className="qb-muted">updated {new Date(d.updatedAt).toLocaleString()}</span>
            <button className="qb-saved-delete dashboard-card-delete" onClick={(e) => handleDelete(d.id, e)}>Delete</button>
          </div>
        ))}
        {dashboards.length === 0 && <div className="empty-state">No dashboards yet — create one above.</div>}
      </section>
    </div>
    </div>
  )
}
