import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ColumnDefinitionDto, TableDetail, TableSummary } from '../api/types'
import ColumnDefinitionEditor, { emptyColumn } from '../components/ColumnDefinitionEditor'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'

export default function SchemaBrowserPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('schema')
  const [schemas, setSchemas] = useState<string[]>([])
  const [selectedSchema, setSelectedSchema] = useState<string | undefined>(undefined)
  const [tables, setTables] = useState<TableSummary[]>([])
  const [selectedTable, setSelectedTable] = useState<TableSummary | null>(null)
  const [detail, setDetail] = useState<TableDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [showCreate, setShowCreate] = useState(false)
  const [newTableName, setNewTableName] = useState('')
  const [newColumns, setNewColumns] = useState<ColumnDefinitionDto[]>([{ ...emptyColumn('id'), type: 'INTEGER', primaryKey: true, autoIncrement: true, nullable: false }])
  const [creating, setCreating] = useState(false)

  const [newColumnDraft, setNewColumnDraft] = useState<ColumnDefinitionDto>(emptyColumn())
  const [addingColumn, setAddingColumn] = useState(false)

  function reloadSchemas() {
    if (!activeConnection) return
    api.get(`/connections/${activeConnection.id}/schemas`).then((res) => setSchemas(res.data)).catch((err) => setError(err.message))
  }

  function reloadTables() {
    if (!activeConnection) return
    const params = selectedSchema ? { schema: selectedSchema } : {}
    api.get(`/connections/${activeConnection.id}/tables`, { params }).then((res) => setTables(res.data)).catch((err) => setError(err.message))
  }

  useEffect(() => {
    if (!activeConnection) {
      setSchemas([]); setTables([]); setDetail(null)
      return
    }
    setError(null)
    reloadSchemas()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnection])

  useEffect(() => {
    if (!activeConnection) return
    setError(null)
    setSelectedTable(null)
    setDetail(null)
    reloadTables()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnection, selectedSchema])

  async function selectTable(t: TableSummary) {
    if (!activeConnection) return
    setSelectedTable(t)
    setShowCreate(false)
    setLoading(true)
    setError(null)
    try {
      const params = t.schema ? { schema: t.schema } : {}
      const res = await api.get(`/connections/${activeConnection.id}/tables/${t.name}`, { params })
      setDetail(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load table')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateTable() {
    if (!activeConnection) return
    setCreating(true)
    setError(null)
    try {
      await api.post(`/connections/${activeConnection.id}/ddl/tables`, {
        schema: selectedSchema ?? null,
        tableName: newTableName,
        columns: newColumns,
      })
      setShowCreate(false)
      setNewTableName('')
      setNewColumns([{ ...emptyColumn('id'), type: 'INTEGER', primaryKey: true, autoIncrement: true, nullable: false }])
      reloadTables()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create table failed')
    } finally {
      setCreating(false)
    }
  }

  async function handleDropTable() {
    if (!activeConnection || !selectedTable) return
    if (!confirm(`Drop table "${selectedTable.name}"? This permanently deletes the table and all its data.`)) return
    setError(null)
    try {
      const params = new URLSearchParams({ confirm: 'true' })
      if (selectedTable.schema) params.set('schema', selectedTable.schema)
      await api.delete(`/connections/${activeConnection.id}/ddl/tables/${selectedTable.name}?${params}`)
      setSelectedTable(null)
      setDetail(null)
      reloadTables()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Drop table failed')
    }
  }

  async function handleAddColumn() {
    if (!activeConnection || !selectedTable) return
    setAddingColumn(true)
    setError(null)
    try {
      const params = selectedTable.schema ? { schema: selectedTable.schema } : {}
      await api.post(`/connections/${activeConnection.id}/ddl/tables/${selectedTable.name}/columns`, { column: newColumnDraft }, { params })
      setNewColumnDraft(emptyColumn())
      await selectTable(selectedTable)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Add column failed')
    } finally {
      setAddingColumn(false)
    }
  }

  async function handleDropColumn(columnName: string) {
    if (!activeConnection || !selectedTable) return
    if (!confirm(`Drop column "${columnName}"? This permanently deletes the column's data.`)) return
    setError(null)
    try {
      const params = new URLSearchParams({ confirm: 'true' })
      if (selectedTable.schema) params.set('schema', selectedTable.schema)
      await api.delete(`/connections/${activeConnection.id}/ddl/tables/${selectedTable.name}/columns/${columnName}?${params}`)
      await selectTable(selectedTable)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Drop column failed')
    }
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to browse its schema.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="schema-page">
      <aside className="schema-sidebar">
        <label>
          Schema
          <select value={selectedSchema ?? ''} onChange={(e) => setSelectedSchema(e.target.value || undefined)}>
            <option value="">(all)</option>
            {schemas.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <ul className="table-list">
          {tables.map((t) => (
            <li
              key={`${t.schema}.${t.name}`}
              className={selectedTable?.name === t.name ? 'selected' : ''}
              onClick={() => selectTable(t)}
            >
              {t.name} <span className="table-type">{t.type}</span>
            </li>
          ))}
          {tables.length === 0 && <li className="empty-state">No tables found.</li>}
        </ul>
        <button onClick={() => { setShowCreate(true); setSelectedTable(null); setDetail(null) }}>+ New Table</button>
      </aside>

      <section className="schema-detail">
        {error && <div className="error-text">{error}</div>}
        {loading && <div>Loading…</div>}

        {showCreate && (
          <>
            <h2>New Table</h2>
            <label>
              Table name
              <input value={newTableName} onChange={(e) => setNewTableName(e.target.value)} />
            </label>
            <ColumnDefinitionEditor columns={newColumns} onChange={setNewColumns} />
            <div className="form-actions">
              <button onClick={handleCreateTable} disabled={creating || !newTableName}>
                {creating ? 'Creating…' : 'Create Table'}
              </button>
              <button onClick={() => setShowCreate(false)}>Cancel</button>
            </div>
          </>
        )}

        {detail && !showCreate && (
          <>
            <div className="table-detail-header">
              <h2>{detail.schema ? `${detail.schema}.` : ''}{detail.name}</h2>
              <button onClick={handleDropTable}>Drop Table</button>
            </div>

            <h3>Columns</h3>
            <table>
              <thead>
                <tr><th>Name</th><th>Type</th><th>Size</th><th>Nullable</th><th>Default</th><th>PK</th><th></th></tr>
              </thead>
              <tbody>
                {detail.columns.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td>{c.dataType}</td>
                    <td>{c.size ?? ''}</td>
                    <td>{c.nullable ? 'YES' : 'NO'}</td>
                    <td>{c.defaultValue ?? ''}</td>
                    <td>{c.primaryKey ? '🔑' : ''}</td>
                    <td><button onClick={() => handleDropColumn(c.name)}>Drop</button></td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="add-column-form">
              <input placeholder="Column name" value={newColumnDraft.name} onChange={(e) => setNewColumnDraft({ ...newColumnDraft, name: e.target.value })} />
              <select value={newColumnDraft.type} onChange={(e) => setNewColumnDraft({ ...newColumnDraft, type: e.target.value })}>
                {['VARCHAR', 'TEXT', 'INTEGER', 'BIGINT', 'DECIMAL', 'FLOAT', 'BOOLEAN', 'DATE', 'TIMESTAMP'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <button onClick={handleAddColumn} disabled={addingColumn || !newColumnDraft.name}>
                {addingColumn ? 'Adding…' : 'Add Column'}
              </button>
            </div>

            <h3>Indexes</h3>
            {detail.indexes.length === 0 ? (
              <div className="empty-state">No indexes.</div>
            ) : (
              <table>
                <thead><tr><th>Name</th><th>Columns</th><th>Unique</th></tr></thead>
                <tbody>
                  {detail.indexes.map((i) => (
                    <tr key={i.name}>
                      <td>{i.name}</td>
                      <td>{i.columns.join(', ')}</td>
                      <td>{i.unique ? 'YES' : 'NO'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <h3>Foreign Keys</h3>
            {detail.foreignKeys.length === 0 ? (
              <div className="empty-state">No foreign keys.</div>
            ) : (
              <table>
                <thead><tr><th>Column</th><th>References</th></tr></thead>
                <tbody>
                  {detail.foreignKeys.map((fk) => (
                    <tr key={fk.name + fk.columnName}>
                      <td>{fk.columnName}</td>
                      <td>{fk.referencedSchema ? `${fk.referencedSchema}.` : ''}{fk.referencedTable}.{fk.referencedColumn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {!detail && !loading && !showCreate && <div className="empty-state">Select a table to inspect its structure, or create a new one.</div>}
      </section>
    </div>
    </div>
  )
}
