import type { ReactNode } from 'react'
import type { SqlExecutionResult } from '../api/types'

/** `footer` renders inline in the same summary row as the row/column/timing text (right-aligned) - lets a
 * caller like the dashboard TABLE widget merge its own pager into this row instead of stacking a second
 * bordered block underneath, which reads as one oversized footer rather than two competing ones.
 * `rowOffset` (default 0) is how many rows come before this page - without it, the "#" column would count
 * from 1 on every page instead of continuing from where the previous page left off. */
export default function ResultsGrid({ result, footer, rowOffset = 0 }: { result: SqlExecutionResult; footer?: ReactNode; rowOffset?: number }) {
  if (!result.isResultSet) {
    return <div className="success-text">{result.message}</div>
  }

  return (
    <div className="result-grid-wrapper">
      <div className="result-grid-scroll">
        <table className="result-grid">
          <thead>
            <tr>
              <th className="result-grid-index-col">#</th>
              {result.columns.map((c) => <th key={c}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, i) => (
              <tr key={i}>
                <td className="result-grid-index-col">{rowOffset + i + 1}</td>
                {row.map((cell, j) => <td key={j}>{cell === null ? <em>null</em> : String(cell)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {result.rows.length === 0 && <div className="empty-state">No rows returned.</div>}
      </div>
      <div className="result-grid-summary">
        <div className="result-grid-summary-info">
          <span>{result.rowCount} row{result.rowCount === 1 ? '' : 's'}</span>
          <span>·</span>
          <span>{result.columns.length} column{result.columns.length === 1 ? '' : 's'}</span>
          <span>·</span>
          <span>{result.executionTimeMs}ms</span>
          {result.truncated && (
            <>
              <span>·</span>
              <span className="result-grid-truncated">results truncated</span>
            </>
          )}
        </div>
        {footer}
      </div>
    </div>
  )
}
