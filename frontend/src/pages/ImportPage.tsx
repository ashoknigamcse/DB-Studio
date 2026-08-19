import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import type {
  ColumnDefinitionDto,
  ImportFormat,
  ImportJobStatusResponse,
  ImportMode,
  ImportOptions,
  ImportPreview,
  TableSummary,
} from '../api/types'
import ColumnDefinitionEditor from '../components/ColumnDefinitionEditor'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'

const FORMAT_LABELS: Record<ImportFormat, string> = {
  DELIMITED: 'Delimited text (CSV, TSV, pipe, custom)',
  FIXED_WIDTH: 'Fixed-width text',
  JSON: 'JSON (array or JSON Lines)',
  XML: 'XML',
  EXCEL: 'Excel (.xlsx)',
  SQLITE: 'SQLite database (.db/.sqlite)',
  ACCESS: 'MS Access database (.mdb/.accdb)',
  DBF: 'dBase (.dbf)',
}

const FILE_DATABASE_FORMATS: ImportFormat[] = ['SQLITE', 'ACCESS']

function detectFormat(filename: string): ImportFormat {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.xlsx')) return 'EXCEL'
  if (lower.endsWith('.json') || lower.endsWith('.ndjson') || lower.endsWith('.jsonl')) return 'JSON'
  if (lower.endsWith('.xml')) return 'XML'
  if (lower.endsWith('.db') || lower.endsWith('.sqlite') || lower.endsWith('.sqlite3')) return 'SQLITE'
  if (lower.endsWith('.mdb') || lower.endsWith('.accdb')) return 'ACCESS'
  if (lower.endsWith('.dbf')) return 'DBF'
  return 'DELIMITED'
}

export default function ImportPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('import')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState<ImportFormat>('DELIMITED')
  const [hasHeaderRow, setHasHeaderRow] = useState(true)
  const [mode, setMode] = useState<ImportMode>('CREATE_NEW')
  const [targetTable, setTargetTable] = useState('')
  const [schema, setSchema] = useState('')
  const [existingTables, setExistingTables] = useState<TableSummary[]>([])

  // Format-specific options
  const [delimiter, setDelimiter] = useState(',')
  const [fixedWidthCols, setFixedWidthCols] = useState<{ name: string; length: number }[]>([{ name: 'col1', length: 10 }])
  const [jsonRecordPath, setJsonRecordPath] = useState('')
  const [xmlRecordElement, setXmlRecordElement] = useState('row')
  const [dbTables, setDbTables] = useState<string[]>([])
  const [sourceTable, setSourceTable] = useState('')
  const [loadingTables, setLoadingTables] = useState(false)

  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [columns, setColumns] = useState<ColumnDefinitionDto[]>([])
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [jobId, setJobId] = useState<string | null>(null)
  const [jobStatus, setJobStatus] = useState<ImportJobStatusResponse | null>(null)
  const [starting, setStarting] = useState(false)

  const isFileDatabase = FILE_DATABASE_FORMATS.includes(format)

  useEffect(() => {
    if (!activeConnection) return
    api.get(`/connections/${activeConnection.id}/tables`).then((res) => setExistingTables(res.data)).catch(() => {})
  }, [activeConnection])

  useEffect(() => {
    if (!jobId) return
    const interval = setInterval(async () => {
      const res = await api.get(`/import/jobs/${jobId}`)
      setJobStatus(res.data)
      if (res.data.status !== 'RUNNING') clearInterval(interval)
    }, 1000)
    return () => clearInterval(interval)
  }, [jobId])

  function handleFileChange(f: File | null) {
    setFile(f)
    setPreview(null)
    setDbTables([])
    setSourceTable('')
    if (f) setFormat(detectFormat(f.name))
  }

  function buildOptions(): ImportOptions {
    return {
      format,
      delimiter: format === 'DELIMITED' ? delimiter : null,
      fixedWidthLengths: format === 'FIXED_WIDTH' ? fixedWidthCols.map((c) => c.length) : null,
      jsonRecordPath: format === 'JSON' ? (jsonRecordPath || null) : null,
      xmlRecordElement: format === 'XML' ? xmlRecordElement : null,
      sourceTable: isFileDatabase ? sourceTable : null,
    }
  }

  async function handleListTables() {
    if (!file) return
    setLoadingTables(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await api.post('/import/db-file/tables', formData, { params: { format } })
      setDbTables(res.data)
      if (res.data.length > 0) setSourceTable(res.data[0])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read database file')
    } finally {
      setLoadingTables(false)
    }
  }

  async function handlePreview() {
    if (!activeConnection || !file) return
    if (isFileDatabase && !sourceTable) {
      setError('Pick a source table first')
      return
    }
    setPreviewing(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const options = buildOptions()
      formData.append('options', new Blob([JSON.stringify(options)], { type: 'application/json' }))
      const res = await api.post(`/connections/${activeConnection.id}/import/preview`, formData, {
        params: { hasHeaderRow },
      })
      setPreview(res.data)
      setColumns(res.data.inferredColumns)
      if (isFileDatabase && !targetTable) setTargetTable(sourceTable)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed')
    } finally {
      setPreviewing(false)
    }
  }

  async function handleStart() {
    if (!activeConnection || !file || !preview) return
    setStarting(true)
    setError(null)
    setJobStatus(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const request = {
        schema: schema || null,
        targetTable,
        mode,
        hasHeaderRow,
        columns,
        batchSize: 2000,
        options: buildOptions(),
      }
      formData.append('request', new Blob([JSON.stringify(request)], { type: 'application/json' }))
      const res = await api.post(`/connections/${activeConnection.id}/import/start`, formData)
      setJobId(res.data.jobId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed to start')
    } finally {
      setStarting(false)
    }
  }

  function reset() {
    setFile(null)
    setPreview(null)
    setColumns([])
    setJobId(null)
    setJobStatus(null)
    setTargetTable('')
    setDbTables([])
    setSourceTable('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to import data.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="import-page">
      <h2>Import Data</h2>

      {!jobId && (
        <>
          <div className="import-form">
            <label>
              File
              <input ref={fileInputRef} type="file" onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)} />
            </label>
            <label>
              Format
              <select value={format} onChange={(e) => { setFormat(e.target.value as ImportFormat); setPreview(null) }}>
                {(Object.keys(FORMAT_LABELS) as ImportFormat[]).map((f) => (
                  <option key={f} value={f}>{FORMAT_LABELS[f]}</option>
                ))}
              </select>
            </label>

            {format === 'DELIMITED' && (
              <label>
                Separator
                <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)}>
                  <option value=",">Comma (,)</option>
                  <option value="\t">Tab</option>
                  <option value="|">Pipe (|)</option>
                  <option value=";">Semicolon (;)</option>
                </select>
              </label>
            )}

            {format === 'JSON' && (
              <label>
                Record path (optional)
                <input placeholder="e.g. data.items" value={jsonRecordPath} onChange={(e) => setJsonRecordPath(e.target.value)} />
              </label>
            )}

            {format === 'XML' && (
              <label>
                Record element name
                <input placeholder="e.g. row" value={xmlRecordElement} onChange={(e) => setXmlRecordElement(e.target.value)} />
              </label>
            )}

            {!isFileDatabase && (
              <label className="checkbox-label">
                <input type="checkbox" checked={hasHeaderRow} onChange={(e) => setHasHeaderRow(e.target.checked)} />
                First row is a header
              </label>
            )}

            <label>
              Mode
              <select value={mode} onChange={(e) => setMode(e.target.value as ImportMode)}>
                <option value="CREATE_NEW">Create new table</option>
                <option value="APPEND">Append to existing table</option>
              </select>
            </label>
            <label>
              Schema (optional)
              <input value={schema} onChange={(e) => setSchema(e.target.value)} />
            </label>
            {mode === 'CREATE_NEW' ? (
              <label>
                New table name
                <input value={targetTable} onChange={(e) => setTargetTable(e.target.value)} />
              </label>
            ) : (
              <label>
                Target table
                <select value={targetTable} onChange={(e) => setTargetTable(e.target.value)}>
                  <option value="">Select table…</option>
                  {existingTables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                </select>
              </label>
            )}
          </div>

          {format === 'FIXED_WIDTH' && (
            <div className="import-form">
              <h3>Fixed-width columns</h3>
              {fixedWidthCols.map((c, i) => (
                <div key={i} className="add-column-form">
                  <input
                    placeholder="Column name"
                    value={c.name}
                    onChange={(e) => {
                      const next = fixedWidthCols.slice()
                      next[i] = { ...next[i], name: e.target.value }
                      setFixedWidthCols(next)
                    }}
                  />
                  <input
                    type="number"
                    placeholder="Length"
                    value={c.length}
                    onChange={(e) => {
                      const next = fixedWidthCols.slice()
                      next[i] = { ...next[i], length: Number(e.target.value) }
                      setFixedWidthCols(next)
                    }}
                  />
                  <button onClick={() => setFixedWidthCols(fixedWidthCols.filter((_, j) => j !== i))}>Remove</button>
                </div>
              ))}
              <button onClick={() => setFixedWidthCols([...fixedWidthCols, { name: `col${fixedWidthCols.length + 1}`, length: 10 }])}>
                Add Column
              </button>
            </div>
          )}

          {isFileDatabase && (
            <div className="import-form">
              <button onClick={handleListTables} disabled={!file || loadingTables}>
                {loadingTables ? 'Reading file…' : 'List Tables'}
              </button>
              {dbTables.length > 0 && (
                <label>
                  Source table
                  <select value={sourceTable} onChange={(e) => setSourceTable(e.target.value)}>
                    {dbTables.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}

          <button onClick={handlePreview} disabled={!file || previewing || (isFileDatabase && !sourceTable)}>
            {previewing ? 'Reading…' : 'Preview'}
          </button>

          {error && <div className="error-text">{error}</div>}

          {preview && (
            <>
              <h3>Preview ({preview.sampleRows.length} sample rows shown)</h3>
              <div className="result-grid-wrapper">
                <table className="result-grid">
                  <thead><tr>{preview.columnNames.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    {preview.sampleRows.slice(0, 10).map((row, i) => (
                      <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3>Column mapping {mode === 'CREATE_NEW' ? '(edit types before creating the table)' : ''}</h3>
              <ColumnDefinitionEditor columns={columns} onChange={setColumns} />

              <div className="form-actions">
                <button onClick={handleStart} disabled={starting || !targetTable}>
                  {starting ? 'Starting…' : 'Start Import'}
                </button>
                <button onClick={reset}>Cancel</button>
              </div>
            </>
          )}
        </>
      )}

      {jobId && jobStatus && (
        <div className="import-progress">
          <h3>{jobStatus.status === 'RUNNING' ? 'Importing…' : jobStatus.status === 'COMPLETED' ? 'Import complete' : 'Import failed'}</h3>
          <p>
            Processed: {jobStatus.processedRows} · Inserted: {jobStatus.insertedRows} · Errors: {jobStatus.errorRows}
            {jobStatus.elapsedMs != null && ` · ${(jobStatus.elapsedMs / 1000).toFixed(1)}s`}
          </p>
          {jobStatus.failureMessage && <div className="error-text">{jobStatus.failureMessage}</div>}
          {jobStatus.sampleErrors.length > 0 && (
            <>
              <h4>Sample errors</h4>
              <ul>{jobStatus.sampleErrors.map((e, i) => <li key={i} className="error-text">{e}</li>)}</ul>
            </>
          )}
          {jobStatus.status !== 'RUNNING' && <button onClick={reset}>Import Another File</button>}
        </div>
      )}
    </div>
    </div>
  )
}
