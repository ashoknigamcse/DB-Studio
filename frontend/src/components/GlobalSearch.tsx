import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'

interface SearchResult {
  type: 'connection' | 'dashboard' | 'query'
  id: number
  label: string
  subtitle: string
  connectionId: number | null
}

/** Every nav tab, matched client-side (no round-trip needed for a small static list) so typing e.g. "sync"
 * offers to jump straight there, same as the dynamic dashboard/query/connection results below it. Kept
 * here rather than imported from Layout so this component has no dependency on the nav's own JSX. */
const NAV_TABS = [
  { label: 'Sync', path: '/sync' },
  { label: 'Data', path: '/data' },
  { label: 'Import', path: '/import' },
  { label: 'Query Builder', path: '/query-builder' },
  { label: 'Dashboards', path: '/dashboards' },
  { label: 'Public Dashboards', path: '/public-dashboards' },
  { label: 'All Dashboards', path: '/all-dashboards' },
  { label: 'SQL Editor', path: '/sql' },
  { label: 'ER Diagram', path: '/er-diagram' },
  { label: 'Schema', path: '/schema' },
  { label: 'Connections', path: '/connections' },
]

const TYPE_ICON: Record<SearchResult['type'], string> = {
  connection: '🔌',
  dashboard: '📊',
  query: '🧮',
}

/** Global search box in the top bar - matches nav tabs by name (client-side) and dashboards/saved queries/
 * connections by name (server-side, via /api/search) in one combined dropdown. A query result's click
 * target depends on its type: a connection opens the Connections page, a dashboard opens its read-only
 * preview, and a saved query pre-selects that query's own connection on the Query Builder page (via the
 * same per-page localStorage override useSelectedConnection reads) before navigating there, since saved
 * queries aren't otherwise deep-linkable. */
export default function GlobalSearch() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)

  const trimmed = query.trim()
  const tabMatches = trimmed
    ? NAV_TABS.filter((t) => t.label.toLowerCase().includes(trimmed.toLowerCase()))
    : []

  useEffect(() => {
    if (!trimmed) { setResults([]); return }
    const handle = setTimeout(() => {
      api.get('/search', { params: { q: trimmed } }).then((res) => setResults(res.data)).catch(() => setResults([]))
    }, 200)
    return () => clearTimeout(handle)
  }, [trimmed])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function goTo(path: string) {
    setOpen(false)
    setQuery('')
    navigate(path)
  }

  function handleResultClick(r: SearchResult) {
    if (r.type === 'connection') {
      goTo('/connections')
    } else if (r.type === 'dashboard') {
      goTo(`/dashboards/${r.id}/view`)
    } else {
      if (r.connectionId != null) {
        localStorage.setItem('dbstudio.selectedConnection.querybuilder', JSON.stringify({ connectionId: r.connectionId, activeIdAtChoice: null }))
      }
      goTo('/query-builder')
    }
  }

  const hasResults = tabMatches.length > 0 || results.length > 0

  return (
    <div className="global-search" ref={containerRef}>
      <div className="global-search-box">
        <span className="global-search-icon">🔍</span>
        <input
          placeholder="Jump to a dashboard, query, connection, or tab…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); (e.target as HTMLInputElement).blur() } }}
        />
        {open && trimmed && (
          <div className="global-search-dropdown">
            {!hasResults && <div className="global-search-empty">No matches for "{trimmed}"</div>}
            {tabMatches.length > 0 && (
              <div className="global-search-group">
                <div className="global-search-group-title">Go to</div>
                {tabMatches.map((t) => (
                  <button key={t.path} type="button" className="global-search-item" onClick={() => goTo(t.path)}>
                    <span className="global-search-item-icon">☰</span>
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            )}
            {results.length > 0 && (
              <div className="global-search-group">
                <div className="global-search-group-title">Results</div>
                {results.map((r) => (
                  <button key={`${r.type}-${r.id}`} type="button" className="global-search-item" onClick={() => handleResultClick(r)}>
                    <span className="global-search-item-icon">{TYPE_ICON[r.type]}</span>
                    <span className="global-search-item-text">
                      <span>{r.label}</span>
                      <span className="qb-muted">{r.subtitle}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
