import { useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { sql } from '@codemirror/lang-sql'
import { api } from '../api/client'
import type { SqlExecutionResult } from '../api/types'
import ResultsGrid from '../components/ResultsGrid'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'

export default function SqlEditorPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('sql')
  const [query, setQuery] = useState('SELECT 1')
  const [result, setResult] = useState<SqlExecutionResult | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function runQuery() {
    if (!activeConnection) return
    setRunning(true)
    setError(null)
    setResult(null)
    try {
      const res = await api.post(`/connections/${activeConnection.id}/sql/execute`, { sql: query })
      setResult(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed')
    } finally {
      setRunning(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      runQuery()
    }
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to run SQL.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="sql-editor-page" onKeyDown={handleKeyDown}>
      <div className="sql-editor-toolbar">
        <button onClick={runQuery} disabled={running}>
          {running ? 'Running…' : 'Run (Ctrl+Enter)'}
        </button>
      </div>

      <CodeMirror
        value={query}
        height="220px"
        extensions={[sql()]}
        onChange={(value) => setQuery(value)}
      />

      {error && <div className="error-text">{error}</div>}

      {result && <ResultsGrid result={result} />}
    </div>
    </div>
  )
}
