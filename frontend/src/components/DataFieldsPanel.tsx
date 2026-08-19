import { useState } from 'react'
import type { ColumnInfo } from '../api/types'
import { FieldTypeIcon } from './fieldTypeIcon'

export interface DataFieldGroup {
  label: string
  columns: ColumnInfo[]
}

/** Looker-Studio-style "Data" panel: every field the widget's current query can actually return,
 * searchable and grouped by source, draggable onto the Setup form's field slots. Only lists real,
 * query-backed columns (never unrelated ER-diagram tables) so a drop can never reference a column
 * the widget's SQL doesn't actually produce.
 *
 * When `selectable` is on, each field also gets a checkbox - the caller decides what checking a field
 * means (e.g. "add to the table's displayed columns" for TABLE, "assign to X-axis/value" for charts) and
 * passes `hint` describing that behavior for this widget type. */
export default function DataFieldsPanel({
  groups,
  selectable,
  selectedNames,
  onToggle,
  hint,
}: {
  groups: DataFieldGroup[]
  selectable?: boolean
  selectedNames?: string[]
  onToggle?: (name: string) => void
  hint?: string
}) {
  const [search, setSearch] = useState('')
  const q = search.trim().toLowerCase()

  const filtered = groups
    .map((g) => ({ ...g, columns: q ? g.columns.filter((c) => c.name.toLowerCase().includes(q)) : g.columns }))
    .filter((g) => g.columns.length > 0)

  return (
    <div className="data-fields-panel">
      <div className="data-fields-panel-header">
        <span>Data</span>
      </div>
      <div className="data-fields-search">
        <input placeholder="Search fields" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {selectable && hint && (
        <div className="data-fields-hint qb-muted">{hint}</div>
      )}
      <div className="data-fields-groups">
        {filtered.length === 0 && <div className="qb-muted data-fields-empty">No fields yet — pick a data source first.</div>}
        {filtered.map((g) => (
          <div key={g.label} className="data-fields-group">
            <div className="data-fields-group-title">↑ {g.label} <span className="qb-muted">({g.columns.length})</span></div>
            {g.columns.map((c) => (
              <div
                key={c.name}
                className="data-field-row"
                draggable
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', c.name); e.dataTransfer.effectAllowed = 'copy' }}
                title={`Drag onto a field slot to use "${c.name}"`}
              >
                {selectable && (
                  <input
                    type="checkbox"
                    checked={selectedNames?.includes(c.name) ?? false}
                    onChange={() => onToggle?.(c.name)}
                    onClick={(e) => e.stopPropagation()}
                  />
                )}
                <FieldTypeIcon dataType={c.dataType} />
                <span className="data-field-name">{c.name}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
