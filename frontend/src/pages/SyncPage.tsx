import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { SyncJob, TableSummary } from '../api/types'
import { useConnections } from '../context/ConnectionContext'

export default function SyncPage() {
  const { connections } = useConnections()
  // Any connection can be a source now - including a local database, so you can sync back from it to the
  // original server (or anywhere else), not just from a server into a local snapshot.
  const sourceConnections = connections

  const [sourceId, setSourceId] = useState<number | ''>('')
  const [schemas, setSchemas] = useState<string[]>([])
  const [schema, setSchema] = useState<string>('')
  const [tables, setTables] = useState<TableSummary[]>([])
  const [selectedTables, setSelectedTables] = useState<Set<string>>(new Set())
  const [syncAll, setSyncAll] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [jobs, setJobs] = useState<SyncJob[]>([])

  // Destination can be any connection too - a local database (the common case) or a real server one, to
  // push data back where it came from. Defaults to the built-in local database once connections load, so
  // existing single-destination habits keep working unchanged.
  const [destinationId, setDestinationId] = useState<number | ''>('')

  function reloadJobs() {
    api.get('/sync/jobs').then((res) => setJobs(res.data)).catch((err) => setError(err.message))
  }

  useEffect(reloadJobs, [])

  useEffect(() => {
    if (destinationId !== '' || connections.length === 0) return
    const builtIn = connections.find((c) => c.builtIn)
    setDestinationId(builtIn ? builtIn.id : connections[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connections])

  useEffect(() => {
    if (!sourceId) { setSchemas([]); setSchema(''); setTables([]); return }
    api.get(`/connections/${sourceId}/schemas`).then((res) => setSchemas(res.data)).catch((err) => setError(err.message))
  }, [sourceId])

  useEffect(() => {
    if (!sourceId) return
    const params = schema ? { schema } : {}
    api.get(`/connections/${sourceId}/tables`, { params })
      .then((res) => { setTables(res.data); setSelectedTables(new Set()) })
      .catch((err) => setError(err.message))
  }, [sourceId, schema])

  function toggleTable(name: string) {
    setSelectedTables((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name); else next.add(name)
      return next
    })
  }

  async function handleSync() {
    if (!sourceId) return
    setRunning(true)
    setError(null)
    try {
      await api.post('/sync/run', {
        sourceConnectionId: sourceId,
        sourceSchema: schema || null,
        tables: syncAll ? null : Array.from(selectedTables),
        destinationConnectionId: destinationId || null,
      })
      reloadJobs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed')
    } finally {
      setRunning(false)
    }
  }

  async function handleRerun(id: number) {
    setError(null)
    try {
      await api.post(`/sync/jobs/${id}/rerun`)
      reloadJobs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-sync failed')
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Remove this sync job? (The already-copied table on the local database is left in place.)')) return
    await api.delete(`/sync/jobs/${id}`)
    reloadJobs()
  }

  const canSync = sourceId !== '' && destinationId !== '' && (syncAll || selectedTables.size > 0)

  return (
    <div className="sync-page">
      <section className="connection-form">
        <h2>Sync Between Databases</h2>
        <p className="qb-muted">
          Copy tables from any connected database into any other — the common case is server → local, to
          get a stable local snapshot to query or dashboard against, but picking a local database as the
          source and the original server as the destination syncs changes back the other way. Re-run a sync
          any time to refresh it.
        </p>
        <div className="form-grid">
          <label>
            Source connection
            <select value={sourceId} onChange={(e) => setSourceId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Select connection…</option>
              {sourceConnections.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.engine})</option>
              ))}
            </select>
          </label>
          <label>
            Destination
            <select value={destinationId} onChange={(e) => setDestinationId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Select connection…</option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.engine}){c.builtIn ? ' — default local' : ''}</option>
              ))}
            </select>
          </label>
          {schemas.length > 0 && (
            <label>
              Schema
              <select value={schema} onChange={(e) => setSchema(e.target.value)}>
                <option value="">(all)</option>
                {schemas.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
        </div>

        {sourceId !== '' && (
          <>
            <label className="sync-mode-toggle">
              <input type="checkbox" checked={syncAll} onChange={(e) => setSyncAll(e.target.checked)} />
              Sync all tables
            </label>

            {!syncAll && (
              <ul className="sync-table-picker">
                {/* H2 reports its own tables as "BASE TABLE" rather than "TABLE" (unlike Postgres/MySQL/
                    MSSQL) - excluding only views (rather than allow-listing "TABLE") works across every
                    engine's own spelling, same fix as the backend's clearAllTables. */}
                {tables.filter((t) => t.type !== 'VIEW').map((t) => (
                  <li key={t.name}>
                    <label>
                      <input type="checkbox" checked={selectedTables.has(t.name)} onChange={() => toggleTable(t.name)} />
                      {t.name}
                    </label>
                  </li>
                ))}
                {tables.length === 0 && <li className="empty-state">No tables found.</li>}
              </ul>
            )}

            <div className="form-actions">
              <button onClick={handleSync} disabled={running || !canSync}>
                {running ? 'Syncing…' : 'Sync Now'}
              </button>
            </div>
          </>
        )}

        {error && <div className="error-text">{error}</div>}
      </section>

      <section>
        <h2>Sync Jobs</h2>
        {jobs.length === 0 ? (
          <div className="empty-state">No sync jobs yet — run a sync above to create one.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Source</th><th>Table</th><th>Destination</th><th>Destination table</th>
                <th>Last synced</th><th>Rows</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>{j.sourceConnectionName}</td>
                  <td>{j.sourceSchema ? `${j.sourceSchema}.` : ''}{j.sourceTable}</td>
                  <td>{j.destinationConnectionName}</td>
                  <td>{j.destinationTable}</td>
                  <td>{j.lastSyncedAt ? new Date(j.lastSyncedAt).toLocaleString() : 'never'}</td>
                  <td>{j.lastRowCount ?? ''}</td>
                  <td>{j.lastError ? <span className="error-text" title={j.lastError}>Failed</span> : (j.lastSyncedAt ? 'OK' : '')}</td>
                  <td>
                    <button onClick={() => handleRerun(j.id)}>Re-sync</button>
                    <button className="qb-saved-delete" onClick={() => handleDelete(j.id)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
