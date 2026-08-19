import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Connection, ConnectionFormValues, DbEngine, MetadataBackupSummary, TestConnectionResult } from '../api/types'
import { useConnections } from '../context/ConnectionContext'
import PasswordConfirmModal from '../components/PasswordConfirmModal'

function daysUntil(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
}

const ENGINE_DEFAULT_PORT: Record<DbEngine, number> = {
  POSTGRESQL: 5432,
  MYSQL: 3306,
  MSSQL: 1433,
  H2: 9092,
}

const EMPTY_FORM: ConnectionFormValues = {
  name: '',
  engine: 'POSTGRESQL',
  host: 'localhost',
  port: 5432,
  databaseName: '',
  username: '',
  password: '',
  ssl: false,
}

export default function ConnectionsPage() {
  const { connections, activeConnection, refresh, activate } = useConnections()
  const [form, setForm] = useState<ConnectionFormValues>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clearingId, setClearingId] = useState<number | null>(null)
  const [resetting, setResetting] = useState(false)
  const [backups, setBackups] = useState<MetadataBackupSummary[]>([])
  const [restoringId, setRestoringId] = useState<number | null>(null)
  // Which destructive action is waiting on the password human-check, if any - set once the action's own
  // initial confirm()/typed-confirmation dialog has already been accepted.
  const [pendingAction, setPendingAction] = useState<
    { type: 'clear'; connection: Connection } | { type: 'reset' } | { type: 'restore'; backup: MetadataBackupSummary } | null
  >(null)

  function reloadBackups() {
    api.get('/admin/backups').then((res) => setBackups(res.data)).catch(() => {})
  }

  useEffect(reloadBackups, [])

  function startEdit(c: Connection) {
    setEditingId(c.id)
    setForm({
      name: c.name,
      engine: c.engine,
      host: c.host,
      port: c.port,
      databaseName: c.databaseName,
      username: c.username,
      password: '',
      ssl: c.ssl,
    })
    setTestResult(null)
  }

  function resetForm() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setTestResult(null)
    setError(null)
  }

  async function handleTest() {
    setTesting(true)
    setError(null)
    try {
      const res = editingId
        ? await api.post(`/connections/${editingId}/test`)
        : await api.post('/connections/test', form)
      setTestResult(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed')
    } finally {
      setTesting(false)
    }
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      if (editingId) {
        await api.put(`/connections/${editingId}`, form)
      } else {
        await api.post('/connections', form)
      }
      await refresh()
      resetForm()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Delete this connection? This cannot be undone.')) return
    await api.delete(`/connections/${id}`)
    await refresh()
    if (editingId === id) resetForm()
  }

  function handleClearData(c: Connection) {
    if (!confirm(`Clear all data in "${c.name}"? Every table in this local database will be dropped. This cannot be undone.`)) return
    setPendingAction({ type: 'clear', connection: c })
  }

  function handleResetMetadata() {
    const typed = prompt('This deletes EVERY dashboard, saved query, sync job, and saved connection in DB Studio — not the data inside any database, just DB Studio\'s own records of it.\n\nA full snapshot is kept for 30 days, so this can be undone from the Danger Zone below if you change your mind.\n\nType RESET to confirm:')
    if (typed !== 'RESET') return
    setPendingAction({ type: 'reset' })
  }

  function handleRestore(backup: MetadataBackupSummary) {
    if (!confirm(`Restore this backup from ${new Date(backup.createdAt).toLocaleString()}? Adds back ${backup.dashboardCount} dashboard(s) and ${backup.connectionCount} connection(s) alongside whatever exists now - nothing current gets removed.`)) return
    setPendingAction({ type: 'restore', backup })
  }

  /** Runs only after the action's own confirm()/typed dialog above AND the password human-check modal
   * have both been accepted. */
  async function runPendingAction(password: string) {
    if (!pendingAction) return
    if (pendingAction.type === 'clear') {
      const c = pendingAction.connection
      setClearingId(c.id)
      setError(null)
      try {
        const res = await api.post(`/connections/${c.id}/clear-data`, { password })
        setPendingAction(null)
        alert(`Cleared "${c.name}" — ${res.data.tablesDropped} table(s) dropped.`)
      } finally {
        setClearingId(null)
      }
    } else if (pendingAction.type === 'reset') {
      setResetting(true)
      setError(null)
      try {
        await api.post('/admin/reset', { password })
        setPendingAction(null)
        await refresh()
        resetForm()
        reloadBackups()
        alert('DB Studio has been reset to a blank slate. A restorable snapshot of what it looked like before is in the Danger Zone below.')
      } finally {
        setResetting(false)
      }
    } else {
      const backup = pendingAction.backup
      setRestoringId(backup.id)
      setError(null)
      try {
        await api.post(`/admin/backups/${backup.id}/restore`, { password })
        setPendingAction(null)
        await refresh()
        alert('Backup restored.')
      } finally {
        setRestoringId(null)
      }
    }
  }

  return (
    <div className="connections-page">
      <section className="connections-list">
        <h2>Saved Connections</h2>
        <table>
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Engine</th>
              <th>Host</th>
              <th>Database</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {connections.map((c) => (
              <tr key={c.id} className={activeConnection?.id === c.id ? 'active-row' : ''}>
                <td>
                  <input
                    type="radio"
                    name="active-connection"
                    checked={activeConnection?.id === c.id}
                    onChange={() => activate(c.id)}
                    title="Set as active connection"
                  />
                </td>
                <td>{c.name}{c.builtIn && <span className="builtin-badge" title="Auto-provisioned - used as the destination for Sync">Local</span>}</td>
                <td>{c.engine}</td>
                <td>{c.host}:{c.port}</td>
                <td>{c.databaseName}</td>
                <td className="row-actions">
                  {c.engine === 'H2' && (
                    <button onClick={() => handleClearData(c)} disabled={clearingId === c.id} title="Drop every table in this local database">
                      {clearingId === c.id ? 'Clearing…' : 'Clear data'}
                    </button>
                  )}
                  {!c.builtIn && (
                    <>
                      <button onClick={() => startEdit(c)}>Edit</button>
                      <button onClick={() => handleDelete(c.id)}>Delete</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {connections.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-state">No saved connections yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="connection-form">
        <h2>{editingId ? 'Edit Connection' : 'New Connection'}</h2>
        <div className="form-grid">
          <label>
            Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            Engine
            <select
              value={form.engine}
              onChange={(e) => {
                const engine = e.target.value as DbEngine
                // Host/database/username are hidden (and meaningless) for H2, but the backend DTO still
                // requires them non-blank - filling in placeholders here (the server ignores them anyway
                // for H2, generating its own embedded file path instead) keeps the request valid without
                // needing fields on-screen that would just confuse things.
                const h2Placeholders = engine === 'H2' ? { host: 'embedded', databaseName: 'embedded', username: 'sa', password: '' } : {}
                setForm({ ...form, engine, port: ENGINE_DEFAULT_PORT[engine], ...h2Placeholders })
              }}
              disabled={editingId != null && form.engine === 'H2'}
            >
              <option value="POSTGRESQL">PostgreSQL</option>
              <option value="MYSQL">MySQL</option>
              <option value="MSSQL">MSSQL</option>
              <option value="H2">H2 (Local database)</option>
            </select>
          </label>
          {form.engine === 'H2' ? (
            <span className="hint">
              A new local database file, managed entirely by DB Studio — just needs a name. Use this to keep
              separate synced datasets for different work instead of sharing the one built-in local database.
            </span>
          ) : (
            <>
              <label>
                Host
                <input value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} />
              </label>
              <label>
                Port
                <input
                  type="number"
                  value={form.port}
                  onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
                />
              </label>
              <label>
                Database
                <input value={form.databaseName} onChange={(e) => setForm({ ...form, databaseName: e.target.value })} />
              </label>
              <label>
                Username
                <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </label>
              <label>
                Password {editingId && <span className="hint">(leave blank to keep existing)</span>}
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={form.ssl} onChange={(e) => setForm({ ...form, ssl: e.target.checked })} />
                Use SSL
              </label>
            </>
          )}
        </div>

        {error && <div className="error-text">{error}</div>}
        {testResult && (
          <div className={testResult.success ? 'success-text' : 'error-text'}>
            {testResult.success ? `Connected (${testResult.latencyMs}ms)` : testResult.message}
          </div>
        )}

        <div className="form-actions">
          {form.engine !== 'H2' && (
            <button onClick={handleTest} disabled={testing}>
              {testing ? 'Testing…' : 'Test Connection'}
            </button>
          )}
          <button onClick={handleSave} disabled={saving || !form.name.trim()}>
            {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Connection'}
          </button>
          {editingId && <button onClick={resetForm}>Cancel</button>}
        </div>
      </section>

      <section className="connections-danger-zone">
        <h2>Danger Zone</h2>
        <p className="qb-muted">
          Wipes every dashboard, saved query, sync job, and saved connection DB Studio knows about — not the
          data inside any actual database, just DB Studio's own settings/records. A restorable snapshot is
          kept for 30 days (below), so this isn't permanently destructive.
        </p>
        <button className="qb-remove-btn" onClick={handleResetMetadata} disabled={resetting}>
          {resetting ? 'Resetting…' : 'Reset DB Studio metadata'}
        </button>

        {backups.length > 0 && (
          <div className="metadata-backups">
            <h3>Restore a previous reset</h3>
            <ul>
              {backups.map((b) => (
                <li key={b.id}>
                  <span>
                    {new Date(b.createdAt).toLocaleString()} — {b.dashboardCount} dashboard(s), {b.connectionCount} connection(s)
                    <span className="qb-muted"> · expires in {daysUntil(b.expiresAt)}d</span>
                  </span>
                  <button onClick={() => handleRestore(b)} disabled={restoringId === b.id}>
                    {restoringId === b.id ? 'Restoring…' : 'Restore'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {pendingAction && (
        <PasswordConfirmModal
          title="Confirm it's you"
          message={
            pendingAction.type === 'clear'
              ? `Re-enter your password to clear all data in "${pendingAction.connection.name}".`
              : pendingAction.type === 'reset'
                ? 'Re-enter your password to reset DB Studio to a blank slate.'
                : 'Re-enter your password to restore this backup.'
          }
          onConfirm={runPendingAction}
          onCancel={() => setPendingAction(null)}
        />
      )}
    </div>
  )
}
