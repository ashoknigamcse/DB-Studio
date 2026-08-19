import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { RowPage, TableSummary } from '../api/types'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'

const PAGE_SIZE = 50

export default function DataBrowserPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('data')
  const [tables, setTables] = useState<TableSummary[]>([])
  const [selected, setSelected] = useState<TableSummary | null>(null)
  const [pkColumns, setPkColumns] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const [sortColumn, setSortColumn] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'ASC' | 'DESC'>('ASC')
  const [data, setData] = useState<RowPage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set())
  const [editingCell, setEditingCell] = useState<{ row: number; col: string } | null>(null)
  const [editValue, setEditValue] = useState('')
  const [showAddRow, setShowAddRow] = useState(false)
  const [newRow, setNewRow] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!activeConnection) { setTables([]); setSelected(null); setData(null); return }
    api.get(`/connections/${activeConnection.id}/tables`).then((res) => setTables(res.data)).catch((err) => setError(err.message))
  }, [activeConnection])

  useEffect(() => {
    if (!activeConnection || !selected) return
    const params = selected.schema ? { schema: selected.schema } : {}
    api.get(`/connections/${activeConnection.id}/tables/${selected.name}/primary-key`, { params })
      .then((res) => setPkColumns(res.data))
      .catch((err) => setError(err.message))
  }, [activeConnection, selected])

  async function loadPage() {
    if (!activeConnection || !selected) return
    setLoading(true)
    setError(null)
    try {
      const params = selected.schema ? { schema: selected.schema } : {}
      const res = await api.post(`/connections/${activeConnection.id}/tables/${selected.name}/rows/query`, {
        page, pageSize: PAGE_SIZE, sortColumn, sortDirection, filters: [],
      }, { params })
      setData(res.data)
      setSelectedRows(new Set())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rows')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPage()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnection, selected, page, sortColumn, sortDirection])

  function selectTable(t: TableSummary) {
    setSelected(t)
    setPage(0)
    setSortColumn(null)
    setShowAddRow(false)
  }

  function toggleSort(col: string) {
    if (sortColumn === col) {
      setSortDirection(sortDirection === 'ASC' ? 'DESC' : 'ASC')
    } else {
      setSortColumn(col)
      setSortDirection('ASC')
    }
  }

  function startEdit(rowIdx: number, col: string, currentValue: unknown) {
    if (pkColumns.length === 0) return // can't safely target an update without a PK
    setEditingCell({ row: rowIdx, col })
    setEditValue(currentValue === null || currentValue === undefined ? '' : String(currentValue))
  }

  async function commitEdit() {
    if (!activeConnection || !selected || !data || !editingCell) return
    const row = data.rows[editingCell.row]
    const primaryKey: Record<string, unknown> = {}
    pkColumns.forEach((c) => (primaryKey[c] = row[c]))
    try {
      const params = selected.schema ? { schema: selected.schema } : {}
      await api.put(`/connections/${activeConnection.id}/tables/${selected.name}/rows`, {
        primaryKey, values: { [editingCell.col]: editValue },
      }, { params })
      setEditingCell(null)
      loadPage()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    }
  }

  async function handleAddRow() {
    if (!activeConnection || !selected) return
    try {
      const params = selected.schema ? { schema: selected.schema } : {}
      await api.post(`/connections/${activeConnection.id}/tables/${selected.name}/rows`, { values: newRow }, { params })
      setShowAddRow(false)
      setNewRow({})
      loadPage()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Insert failed')
    }
  }

  async function handleDeleteSelected() {
    if (!activeConnection || !selected || !data) return
    if (pkColumns.length === 0) {
      setError('This table has no primary key, so rows cannot be safely targeted for deletion.')
      return
    }
    if (!confirm(`Delete ${selectedRows.size} row(s)? This cannot be undone.`)) return
    const primaryKeys = Array.from(selectedRows).map((idx) => {
      const row = data.rows[idx]
      const pk: Record<string, unknown> = {}
      pkColumns.forEach((c) => (pk[c] = row[c]))
      return pk
    })
    try {
      const params = new URLSearchParams({ confirm: 'true' })
      if (selected.schema) params.set('schema', selected.schema)
      await api.delete(`/connections/${activeConnection.id}/tables/${selected.name}/rows?${params}`, { data: { primaryKeys } })
      loadPage()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  function exportUrl(format: 'csv' | 'xlsx') {
    if (!activeConnection || !selected) return '#'
    const params = new URLSearchParams({ format })
    if (selected.schema) params.set('schema', selected.schema)
    return `/api/connections/${activeConnection.id}/tables/${selected.name}/export?${params}`
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to browse data.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="data-browser-page">
      <aside className="schema-sidebar">
        <ul className="table-list">
          {tables.map((t) => (
            <li key={`${t.schema}.${t.name}`} className={selected?.name === t.name ? 'selected' : ''} onClick={() => selectTable(t)}>
              {t.name}
            </li>
          ))}
          {tables.length === 0 && <li className="empty-state">No tables found.</li>}
        </ul>
      </aside>

      <section className="data-browser-main">
        {!selected && <div className="empty-state">Select a table to browse its data.</div>}
        {error && <div className="error-text">{error}</div>}

        {selected && (
          <>
            <div className="data-browser-toolbar">
              <h2>{selected.schema ? `${selected.schema}.` : ''}{selected.name}</h2>
              <button onClick={() => setShowAddRow(!showAddRow)}>+ Add Row</button>
              <button onClick={handleDeleteSelected} disabled={selectedRows.size === 0}>Delete Selected ({selectedRows.size})</button>
              <a href={exportUrl('csv')}><button>Export CSV</button></a>
              <a href={exportUrl('xlsx')}><button>Export Excel</button></a>
            </div>

            {showAddRow && data && (
              <div className="add-row-form">
                {data.columns.map((c) => (
                  <label key={c}>
                    {c}
                    <input value={newRow[c] ?? ''} onChange={(e) => setNewRow({ ...newRow, [c]: e.target.value })} />
                  </label>
                ))}
                <button onClick={handleAddRow}>Insert</button>
              </div>
            )}

            {loading && <div>Loading…</div>}

            {data && (
              <>
                <div className="result-grid-wrapper">
                  <table className="result-grid">
                    <thead>
                      <tr>
                        <th></th>
                        {data.columns.map((c) => (
                          <th key={c} onClick={() => toggleSort(c)} style={{ cursor: 'pointer' }}>
                            {c}{sortColumn === c ? (sortDirection === 'ASC' ? ' ▲' : ' ▼') : ''}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row, i) => (
                        <tr key={i}>
                          <td>
                            <input
                              type="checkbox"
                              checked={selectedRows.has(i)}
                              onChange={(e) => {
                                const next = new Set(selectedRows)
                                if (e.target.checked) next.add(i); else next.delete(i)
                                setSelectedRows(next)
                              }}
                            />
                          </td>
                          {data.columns.map((c) => (
                            <td
                              key={c}
                              onClick={() => startEdit(i, c, row[c])}
                              title={pkColumns.length === 0 ? 'No primary key — editing disabled' : 'Click to edit'}
                            >
                              {editingCell?.row === i && editingCell.col === c ? (
                                <input
                                  autoFocus
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
                                />
                              ) : row[c] === null ? (
                                <em>null</em>
                              ) : (
                                String(row[c])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {data.rows.length === 0 && <div className="empty-state">No rows.</div>}
                </div>

                <div className="pagination">
                  <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
                  <span>Page {page + 1} · {data.totalCount} row(s) total</span>
                  <button disabled={(page + 1) * PAGE_SIZE >= data.totalCount} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
    </div>
  )
}
