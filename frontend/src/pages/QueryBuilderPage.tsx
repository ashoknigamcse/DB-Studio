import { useEffect, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { sql as sqlLang } from '@codemirror/lang-sql'
import { api } from '../api/client'
import type { ColumnInfo, ErRelationship, SqlExecutionResult, TableSummary } from '../api/types'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'
import SidebarSection from '../components/SidebarSection'
import ResultsGrid from '../components/ResultsGrid'

type JoinType = 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS'
type Aggregate = 'NONE' | 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX'

interface TableRef {
  schema: string | null
  name: string
  alias: string
}

interface ColumnRef {
  tableAlias: string
  column: string
}

interface JoinSpec {
  type: JoinType
  table: TableRef
  onLeft: ColumnRef | null
  onRight: ColumnRef | null
}

// value is used for simple operators; value2 for BETWEEN's upper bound; value holds a comma-separated
// list for IN/NOT IN. buildSpec() below translates these into the backend's value/values shape.
interface ConditionSpec {
  operator: string
  value: string
  value2: string
}

interface FilterSpec extends ConditionSpec {
  tableAlias: string
  column: string
}

interface SelectedColumn {
  tableAlias: string
  column: string
  alias: string | null
  aggregate: Aggregate | null
  // when set, this column's aggregate only covers rows matching this condition (conditional aggregation) -
  // e.g. COUNT(*) WHERE age >= 60 as its own output column, alongside other differently-filtered columns.
  condition: FilterSpec | null
}

interface HavingSpec extends ConditionSpec {
  columnAlias: string
}

interface OrderSpec {
  tableAlias: string
  column: string
  direction: 'ASC' | 'DESC'
}

interface QuerySpecShape {
  baseTable: TableRef
  baseSavedQueryId: number | null
  joins: JoinSpec[]
  columns: SelectedColumn[]
  distinct: boolean
  filters: FilterSpec[]
  groupBy: ColumnRef[]
  having: HavingSpec[]
  orderBy: OrderSpec[]
  limit: number
  offset: number
}

interface SavedQuery {
  id: number
  name: string
  generatedSql: string
  spec: QuerySpecShape
  createdAt: string
}

const OPERATORS = [
  '=', '= (IGNORE CASE)', '!=', '>', '<', '>=', '<=',
  'LIKE', 'NOT LIKE', 'BETWEEN', 'NOT BETWEEN', 'IN', 'NOT IN', 'IS NULL', 'IS NOT NULL',
]
const AGGREGATES: Aggregate[] = ['NONE', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX']
const JOIN_TYPES: JoinType[] = ['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS']

function emptyCondition(): ConditionSpec {
  return { operator: '=', value: '', value2: '' }
}

/** Renders the value input(s) for a filter/having row, matching whatever the chosen operator needs. */
function ConditionValueInputs({
  cond,
  onChange,
  datalistId,
  suggestions,
}: {
  cond: ConditionSpec
  onChange: (patch: Partial<ConditionSpec>) => void
  datalistId?: string
  suggestions?: string[]
}) {
  if (cond.operator.includes('NULL')) return null
  if (cond.operator === 'BETWEEN' || cond.operator === 'NOT BETWEEN') {
    return (
      <span className="qb-between-inputs">
        <input placeholder="from" value={cond.value} onChange={(e) => onChange({ value: e.target.value })} />
        <span className="qb-muted">and</span>
        <input placeholder="to" value={cond.value2} onChange={(e) => onChange({ value2: e.target.value })} />
      </span>
    )
  }
  if (cond.operator === 'IN' || cond.operator === 'NOT IN') {
    return (
      <input
        placeholder="comma-separated values"
        value={cond.value}
        onChange={(e) => onChange({ value: e.target.value })}
      />
    )
  }
  return (
    <>
      <input
        value={cond.value}
        list={datalistId}
        placeholder="value"
        onChange={(e) => onChange({ value: e.target.value })}
      />
      {datalistId && (
        <datalist id={datalistId}>
          {(suggestions ?? []).map((v) => <option key={v} value={v} />)}
        </datalist>
      )}
    </>
  )
}

function toBackendCondition(cond: ConditionSpec): { operator: string; value: unknown; values: unknown[] | null } {
  const op = cond.operator
  if (op.includes('NULL')) return { operator: op, value: null, values: null }
  if (op === 'BETWEEN' || op === 'NOT BETWEEN') {
    return { operator: op, value: null, values: [cond.value, cond.value2] }
  }
  if (op === 'IN' || op === 'NOT IN') {
    return { operator: op, value: null, values: cond.value.split(',').map((v) => v.trim()).filter(Boolean) }
  }
  return { operator: op, value: cond.value, values: null }
}

/** A chained query's pickable "columns" are its inner query's own output aliases - same default-alias
 * logic the backend uses (aggregate_column, or aggregate_all for COUNT(*)), synthesized as ColumnInfo
 * stand-ins so the existing column-picker UI can treat them exactly like real table columns. */
function deriveOutputColumns(spec: QuerySpecShape): ColumnInfo[] {
  return spec.columns.map((c) => {
    const name = c.alias || (c.aggregate && c.aggregate !== 'NONE' ? `${c.aggregate}_${c.column === '*' ? 'all' : c.column}` : c.column)
    return { name, dataType: 'unknown', size: null, nullable: true, defaultValue: null, primaryKey: false }
  })
}

export default function QueryBuilderPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('querybuilder')
  const [tables, setTables] = useState<TableSummary[]>([])
  const [tableColumns, setTableColumns] = useState<Record<string, ColumnInfo[]>>({})
  const [relationships, setRelationships] = useState<ErRelationship[]>([])

  const [baseTable, setBaseTable] = useState<TableRef | null>(null)
  const [baseSavedQueryId, setBaseSavedQueryId] = useState<number | null>(null)
  const [joins, setJoins] = useState<JoinSpec[]>([])
  const [selectedColumns, setSelectedColumns] = useState<SelectedColumn[]>([])
  const [distinct, setDistinct] = useState(false)
  const [filters, setFilters] = useState<FilterSpec[]>([])
  const [groupBy, setGroupBy] = useState<ColumnRef[]>([])
  const [having, setHaving] = useState<HavingSpec[]>([])
  const [orderBy, setOrderBy] = useState<OrderSpec[]>([])
  const [limit, setLimit] = useState(100)
  const [offset, setOffset] = useState(0)

  const [sql, setSql] = useState('')
  const [results, setResults] = useState<SqlExecutionResult | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([])
  const [editingCopyOf, setEditingCopyOf] = useState<string | null>(null)
  const [distinctValues, setDistinctValues] = useState<Record<string, { values: string[]; totalDistinctCount: number; truncated: boolean }>>({})

  const includedAliases = [baseTable, ...joins.map((j) => j.table)].filter(Boolean) as TableRef[]
  const aggregateColumns = selectedColumns.filter((c) => c.aggregate && c.aggregate !== 'NONE')
  // An aggregate query with no GROUP BY always collapses to exactly one row, so DISTINCT can never
  // remove anything - only worth surfacing once every selected column is an aggregate.
  const distinctHasNoEffect = selectedColumns.length > 0 && groupBy.length === 0
    && selectedColumns.every((c) => c.aggregate && c.aggregate !== 'NONE')

  useEffect(() => {
    if (!activeConnection) return
    api.get(`/connections/${activeConnection.id}/tables`).then((res) => setTables(res.data)).catch(() => {})
    api.get(`/connections/${activeConnection.id}/er-diagram`).then((res) => setRelationships(res.data.relationships)).catch(() => setRelationships([]))
    refreshSavedQueries()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnection])

  // Regenerate the SQL preview live as the spec changes, so the center panel always reflects the builder.
  useEffect(() => {
    if (!activeConnection || !baseTable || selectedColumns.length === 0) {
      setSql('')
      return
    }
    const handle = setTimeout(() => {
      api.post(`/connections/${activeConnection.id}/query-builder/generate-sql`, buildSpec())
        .then((res) => setSql(res.data.sql))
        .catch(() => {})
    }, 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnection, baseTable, baseSavedQueryId, joins, selectedColumns, distinct, filters, groupBy, having, orderBy, limit, offset])

  function refreshSavedQueries() {
    if (!activeConnection) return
    api.get(`/connections/${activeConnection.id}/saved-queries`).then((res) => setSavedQueries(res.data)).catch(() => {})
  }

  async function ensureColumnsLoaded(table: { schema: string | null; name: string }, alias: string) {
    if (!activeConnection || tableColumns[alias]) return
    const params = table.schema ? { schema: table.schema } : {}
    const res = await api.get(`/connections/${activeConnection.id}/tables/${table.name}`, { params })
    setTableColumns((prev) => ({ ...prev, [alias]: res.data.columns }))
  }

  function uniqueAlias(name: string, existing: TableRef[]): string {
    let alias = name
    let n = 2
    while (existing.some((t) => t.alias === alias)) {
      alias = `${name}${n++}`
    }
    return alias
  }

  /** Looks up a real FK relationship (from the ER diagram) between `tableName` and any already-included
   * table, in either direction, so a new join can be pre-wired instead of left with blank ON columns. */
  function findAutoJoin(tableName: string, existing: TableRef[]): { left: ColumnRef; rightColumn: string } | null {
    for (const rel of relationships) {
      if (rel.fromTable === tableName) {
        const target = existing.find((t) => t.name === rel.toTable)
        if (target) return { left: { tableAlias: target.alias, column: rel.toColumn }, rightColumn: rel.fromColumn }
      }
      if (rel.toTable === tableName) {
        const source = existing.find((t) => t.name === rel.fromTable)
        if (source) return { left: { tableAlias: source.alias, column: rel.fromColumn }, rightColumn: rel.toColumn }
      }
    }
    return null
  }

  /** Prefers a table that has a known FK relationship to something already in the query, so "+ Add Join"
   * doesn't default to an arbitrary unrelated table. */
  function pickJoinCandidate(existing: TableRef[]): TableSummary {
    const related = tables.find((t) =>
      relationships.some((r) =>
        (r.fromTable === t.name && existing.some((e) => e.name === r.toTable)) ||
        (r.toTable === t.name && existing.some((e) => e.name === r.fromTable))))
    return related ?? tables[0]
  }

  function resetBuilder() {
    setBaseTable(null)
    setBaseSavedQueryId(null)
    setJoins([])
    setSelectedColumns([])
    setDistinct(false)
    setFilters([])
    setGroupBy([])
    setHaving([])
    setOrderBy([])
    setLimit(100)
    setOffset(0)
    setResults(null)
    setEditingCopyOf(null)
  }

  async function handleSetBaseTable(tableName: string) {
    const table = tables.find((t) => t.name === tableName)
    if (!table) return
    resetBuilder()
    const alias = table.name
    setBaseTable({ schema: table.schema, name: table.name, alias })
    await ensureColumnsLoaded(table, alias)
  }

  // Chained/nested query: use another saved query's result as this query's FROM source, wrapped by the
  // backend as `FROM (<inner sql>) AS alias` - the inner query's own output columns become pickable here,
  // exactly like a real table's columns.
  function handleSetBaseSavedQuery(queryId: string) {
    const q = savedQueries.find((sq) => String(sq.id) === queryId)
    if (!q) return
    resetBuilder()
    const alias = uniqueAlias(q.name.replace(/\s+/g, '_'), [])
    setBaseTable({ schema: null, name: q.name, alias })
    setBaseSavedQueryId(q.id)
    setTableColumns((prev) => ({ ...prev, [alias]: deriveOutputColumns(q.spec) }))
  }

  async function handleAddJoin() {
    if (tables.length === 0) return
    const table = pickJoinCandidate(includedAliases)
    const alias = uniqueAlias(table.name, includedAliases)
    await ensureColumnsLoaded(table, alias)
    const auto = findAutoJoin(table.name, includedAliases)
    setJoins([...joins, {
      type: 'INNER',
      table: { schema: table.schema, name: table.name, alias },
      onLeft: auto ? auto.left : { tableAlias: baseTable?.alias ?? '', column: '' },
      onRight: { tableAlias: alias, column: auto?.rightColumn ?? '' },
    }])
  }

  async function handleJoinTableChange(index: number, tableName: string) {
    const table = tables.find((t) => t.name === tableName)
    if (!table) return
    const alias = uniqueAlias(table.name, includedAliases)
    await ensureColumnsLoaded(table, alias)
    const otherTables = includedAliases.filter((t) => t.alias !== joins[index].table.alias)
    const auto = findAutoJoin(table.name, otherTables)
    const next = joins.slice()
    next[index] = {
      ...next[index],
      table: { schema: table.schema, name: table.name, alias },
      onLeft: auto ? auto.left : next[index].onLeft,
      onRight: { tableAlias: alias, column: auto?.rightColumn ?? '' },
    }
    setJoins(next)
  }

  function updateJoin(index: number, patch: Partial<JoinSpec>) {
    const next = joins.slice()
    next[index] = { ...next[index], ...patch }
    if (patch.type === 'CROSS') {
      next[index] = { ...next[index], onLeft: null, onRight: null }
    } else if (next[index].onLeft === null) {
      next[index] = { ...next[index], onLeft: { tableAlias: baseTable?.alias ?? '', column: '' }, onRight: { tableAlias: next[index].table.alias, column: '' } }
    }
    setJoins(next)
  }

  function removeJoin(index: number) {
    setJoins(joins.filter((_, i) => i !== index))
  }

  function toggleColumn(tableAlias: string, column: string) {
    const exists = selectedColumns.find((c) => c.tableAlias === tableAlias && c.column === column && !c.condition)
    if (exists) {
      setSelectedColumns(selectedColumns.filter((c) => c !== exists))
    } else {
      setSelectedColumns([...selectedColumns, { tableAlias, column, alias: null, aggregate: 'NONE', condition: null }])
    }
  }

  // COUNT(*) counts rows, not any one column's values - so it isn't tied to a real column and
  // can't undercount when some column happens to have nulls.
  function toggleCountAll() {
    if (!baseTable) return
    const exists = selectedColumns.find((c) => c.column === '*' && !c.condition)
    if (exists) {
      setSelectedColumns(selectedColumns.filter((c) => c !== exists))
    } else {
      setSelectedColumns([...selectedColumns, { tableAlias: baseTable.alias, column: '*', alias: 'count', aggregate: 'COUNT', condition: null }])
    }
  }

  // A conditional aggregate is its own output column that only aggregates rows matching its condition -
  // e.g. COUNT(*) WHERE age >= 60 AS senior_count - so many of these can sit side by side in one query,
  // each computing a differently-filtered total from the same table scan.
  function addConditionalAggregate() {
    if (!baseTable || includedAliases.length === 0) return
    const first = includedAliases[0]
    const firstCol = tableColumns[first.alias]?.[0]?.name ?? ''
    setSelectedColumns([...selectedColumns, {
      tableAlias: baseTable.alias,
      column: '*',
      alias: '',
      aggregate: 'COUNT',
      condition: { tableAlias: first.alias, column: firstCol, ...emptyCondition() },
    }])
  }

  function duplicateConditionalColumn(index: number) {
    const c = selectedColumns[index]
    if (!c.condition) return
    setSelectedColumns([...selectedColumns, { ...c, alias: c.alias ? `${c.alias}_copy` : '', condition: { ...c.condition } }])
  }

  // Switching a conditional aggregate's type between COUNT (which counts rows, so uses '*') and a
  // value-based aggregate (which needs a real column to sum/average/etc.) needs to swap the target column too.
  function updateConditionalAggregateType(index: number, aggregate: Aggregate) {
    const patch: Partial<SelectedColumn> = { aggregate }
    if (aggregate === 'COUNT') {
      patch.column = '*'
    } else if (selectedColumns[index].column === '*') {
      const fallback = includedAliases.flatMap((t) => (tableColumns[t.alias] ?? []).map((col) => ({ tableAlias: t.alias, column: col.name })))[0]
      if (fallback) {
        patch.tableAlias = fallback.tableAlias
        patch.column = fallback.column
      }
    }
    updateSelectedColumn(index, patch)
  }

  function updateSelectedColumn(index: number, patch: Partial<SelectedColumn>) {
    const next = selectedColumns.slice()
    next[index] = { ...next[index], ...patch }
    setSelectedColumns(next)
  }

  function outputAliasFor(c: SelectedColumn): string {
    if (c.alias) return c.alias
    if (c.aggregate && c.aggregate !== 'NONE') return `${c.aggregate}_${c.column === '*' ? 'all' : c.column}`
    return c.column
  }

  async function loadDistinctValues(tableAlias: string, column: string) {
    if (!activeConnection || !column) return
    const key = `${tableAlias}::${column}`
    if (distinctValues[key]) return
    const ref = includedAliases.find((t) => t.alias === tableAlias)
    if (!ref) return
    try {
      const params: Record<string, string> = {}
      if (ref.schema) params.schema = ref.schema
      const res = await api.get(
        `/connections/${activeConnection.id}/tables/${ref.name}/columns/${encodeURIComponent(column)}/distinct-values`,
        { params }
      )
      setDistinctValues((prev) => ({ ...prev, [key]: res.data }))
    } catch {
      // best-effort suggestion list - a failure here shouldn't block filtering
    }
  }

  function addFilter() {
    if (includedAliases.length === 0) return
    const first = includedAliases[0]
    setFilters([...filters, { tableAlias: first.alias, column: '', ...emptyCondition() }])
  }

  function addHaving() {
    if (aggregateColumns.length === 0) return
    setHaving([...having, { columnAlias: outputAliasFor(aggregateColumns[0]), ...emptyCondition() }])
  }

  function buildSpec() {
    return {
      baseTable,
      baseSavedQueryId,
      joins,
      columns: selectedColumns.map((c) => {
        let condition = null
        if (c.condition && c.condition.column) {
          const { operator, value, values } = toBackendCondition(c.condition)
          condition = { tableAlias: c.condition.tableAlias, column: c.condition.column, operator, value, values }
        }
        return { tableAlias: c.tableAlias, column: c.column, alias: c.alias, aggregate: c.aggregate === 'NONE' ? null : c.aggregate, condition }
      }),
      distinct: distinct && !distinctHasNoEffect,
      filters: filters.filter((f) => f.column).map((f) => {
        const { operator, value, values } = toBackendCondition(f)
        return { tableAlias: f.tableAlias, column: f.column, operator, value, values }
      }),
      groupBy,
      having: having.filter((h) => h.columnAlias).map((h) => {
        const { operator, value, values } = toBackendCondition(h)
        return { columnAlias: h.columnAlias, operator, value, values }
      }),
      orderBy,
      limit,
      offset: offset || null,
    }
  }

  async function handleRun() {
    if (!activeConnection || !baseTable || selectedColumns.length === 0) return
    setRunning(true)
    setError(null)
    try {
      const res = await api.post(`/connections/${activeConnection.id}/query-builder/execute`, buildSpec())
      setResults(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Query failed')
    } finally {
      setRunning(false)
    }
  }

  // Saved queries are immutable: this always creates a brand-new entry, never overwrites the one that was loaded.
  async function handleSaveAsNew() {
    if (!activeConnection || !baseTable) return
    const suggested = editingCopyOf ? `${editingCopyOf} copy` : ''
    const name = prompt('Save as new query - name?', suggested)
    if (!name) return
    try {
      await api.post(`/connections/${activeConnection.id}/saved-queries`, { name, spec: buildSpec() })
      refreshSavedQueries()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    }
  }

  async function handleDeleteSaved(id: number, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Delete this saved query?')) return
    await api.delete(`/saved-queries/${id}`)
    refreshSavedQueries()
  }

  // Loading a saved query populates an editable copy of its spec - the saved entry itself is never touched.
  async function handleLoadQuery(q: SavedQuery) {
    setError(null)
    const spec = q.spec
    if (spec.baseSavedQueryId) {
      const inner = savedQueries.find((sq) => sq.id === spec.baseSavedQueryId)
      if (inner) {
        setTableColumns((prev) => ({ ...prev, [spec.baseTable.alias]: deriveOutputColumns(inner.spec) }))
      }
    } else {
      await ensureColumnsLoaded({ schema: spec.baseTable.schema, name: spec.baseTable.name }, spec.baseTable.alias)
    }
    await Promise.all(spec.joins.map((j) => ensureColumnsLoaded({ schema: j.table.schema, name: j.table.name }, j.table.alias)))

    setBaseTable(spec.baseTable)
    setBaseSavedQueryId(spec.baseSavedQueryId ?? null)
    setJoins(spec.joins)
    setSelectedColumns(spec.columns.map((c) => ({
      ...c,
      aggregate: c.aggregate ?? 'NONE',
      condition: c.condition ? { ...emptyCondition(), ...c.condition } : null,
    })))
    setDistinct(spec.distinct ?? false)
    setFilters((spec.filters ?? []).map((f) => ({ ...emptyCondition(), ...f })))
    setGroupBy(spec.groupBy ?? [])
    setHaving((spec.having ?? []).map((h) => ({ ...emptyCondition(), ...h })))
    setOrderBy(spec.orderBy ?? [])
    setLimit(spec.limit ?? 100)
    setOffset(spec.offset ?? 0)
    setEditingCopyOf(q.name)
    setResults(null)

    if (!activeConnection) return
    setRunning(true)
    try {
      const res = await api.post(`/connections/${activeConnection.id}/query-builder/execute`, {
        baseTable: spec.baseTable,
        baseSavedQueryId: spec.baseSavedQueryId ?? null,
        joins: spec.joins,
        columns: spec.columns,
        distinct: spec.distinct ?? false,
        filters: spec.filters ?? [],
        groupBy: spec.groupBy ?? [],
        having: spec.having ?? [],
        orderBy: spec.orderBy ?? [],
        limit: spec.limit,
        offset: spec.offset ?? null,
      })
      setResults(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Query failed')
    } finally {
      setRunning(false)
    }
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to build a query.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="qb-layout">
      <aside className="qb-sidebar">
        <SidebarSection title="Query" defaultOpen>
          <select className="qb-full-width" value={!baseSavedQueryId ? (baseTable?.name ?? '') : ''} onChange={(e) => handleSetBaseTable(e.target.value)}>
            <option value="">Select base table…</option>
            {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
          </select>
          <span className="qb-muted">…or build on top of a saved query (chained query):</span>
          <select className="qb-full-width" value={baseSavedQueryId ?? ''} onChange={(e) => handleSetBaseSavedQuery(e.target.value)}>
            <option value="">Use saved query as source…</option>
            {savedQueries.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </select>
          {baseSavedQueryId && baseTable && (
            <span className="qb-muted">Source: results of "{savedQueries.find((q) => q.id === baseSavedQueryId)?.name}", aliased as {baseTable.alias}</span>
          )}
          {baseTable && (
            <>
              <label className="qb-column-checkbox">
                <input
                  type="checkbox"
                  checked={distinct}
                  disabled={distinctHasNoEffect}
                  onChange={(e) => setDistinct(e.target.checked)}
                />
                DISTINCT rows only
              </label>
              {distinctHasNoEffect && (
                <span className="qb-muted">No effect here: every selected column is aggregated with no GROUP BY, so the query already returns exactly one row.</span>
              )}
            </>
          )}
        </SidebarSection>

        {baseTable && (
          <>
            <SidebarSection title="Joins" defaultOpen={joins.length > 0}>
              {joins.map((j, i) => (
                <div key={i} className="qb-tree-row">
                  <select value={j.type} onChange={(e) => updateJoin(i, { type: e.target.value as JoinType })}>
                    {JOIN_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={j.table.name} onChange={(e) => handleJoinTableChange(i, e.target.value)}>
                    {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                  </select>
                  {j.type === 'CROSS' ? (
                    <div className="qb-tree-subrow">
                      <span className="qb-muted">no join condition (every combination of rows)</span>
                    </div>
                  ) : (
                    <div className="qb-tree-subrow">
                      <span className="qb-muted">on</span>
                      <select value={(j.onLeft?.tableAlias ?? '') + '.' + (j.onLeft?.column ?? '')}
                              onChange={(e) => { const [a, c] = e.target.value.split('.'); updateJoin(i, { onLeft: { tableAlias: a, column: c } }) }}>
                        <option value=".">left…</option>
                        {includedAliases.filter((t) => t.alias !== j.table.alias).flatMap((t) =>
                          (tableColumns[t.alias] ?? []).map((c) => (
                            <option key={`${t.alias}.${c.name}`} value={`${t.alias}.${c.name}`}>{t.alias}.{c.name}</option>
                          )))}
                      </select>
                      <span className="qb-muted">=</span>
                      <select value={(j.onRight?.tableAlias ?? '') + '.' + (j.onRight?.column ?? '')}
                              onChange={(e) => { const [a, c] = e.target.value.split('.'); updateJoin(i, { onRight: { tableAlias: a, column: c } }) }}>
                        <option value=".">right…</option>
                        {(tableColumns[j.table.alias] ?? []).map((c) => (
                          <option key={c.name} value={`${j.table.alias}.${c.name}`}>{j.table.alias}.{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button className="qb-remove-btn" onClick={() => removeJoin(i)}>Remove join</button>
                </div>
              ))}
              <button className="qb-add-btn" onClick={handleAddJoin}>+ Add Join</button>
            </SidebarSection>

            <SidebarSection title="Columns" defaultOpen>
              <div className="qb-column-group">
                <label className="qb-column-checkbox">
                  <input type="checkbox" checked={selectedColumns.some((c) => c.column === '*')} onChange={toggleCountAll} />
                  Count all rows (*)
                </label>
                <span className="qb-muted">Counts every row, regardless of nulls in any one column - not tied to a specific column's values.</span>
              </div>
              {includedAliases.map((t) => (
                <div key={t.alias} className="qb-column-group">
                  <div className="qb-column-group-title">{t.alias}</div>
                  {(tableColumns[t.alias] ?? []).map((c) => {
                    const selected = selectedColumns.find((sc) => sc.tableAlias === t.alias && sc.column === c.name)
                    return (
                      <div key={c.name} className="qb-column-row">
                        <label className="qb-column-checkbox">
                          <input type="checkbox" checked={!!selected} onChange={() => toggleColumn(t.alias, c.name)} />
                          {c.name}
                        </label>
                        {selected && (
                          <div className="qb-column-options">
                            <select value={selected.aggregate ?? 'NONE'} onChange={(e) => {
                              const idx = selectedColumns.indexOf(selected)
                              updateSelectedColumn(idx, { aggregate: e.target.value as Aggregate })
                            }}>
                              {AGGREGATES.map((a) => <option key={a} value={a}>{a}</option>)}
                            </select>
                            <input
                              placeholder="alias"
                              value={selected.alias ?? ''}
                              onChange={(e) => {
                                const idx = selectedColumns.indexOf(selected)
                                updateSelectedColumn(idx, { alias: e.target.value || null })
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </SidebarSection>

            <SidebarSection title="Conditional Aggregates" defaultOpen={selectedColumns.some((c) => c.condition)}>
              <span className="qb-muted">Each row is its own output column, aggregating only the rows that match its condition — e.g. COUNT(*) where age &gt;= 60 as senior_count — all computed from one query.</span>
              {selectedColumns.map((c, idx) => {
                if (!c.condition) return null
                const cond = c.condition
                const suggestion = distinctValues[`${cond.tableAlias}::${cond.column}`]
                return (
                  <div key={idx} className="qb-tree-row">
                    <select value={c.aggregate ?? 'COUNT'} onChange={(e) => updateConditionalAggregateType(idx, e.target.value as Aggregate)}>
                      {AGGREGATES.filter((a) => a !== 'NONE').map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    {c.aggregate === 'COUNT' ? (
                      <span className="qb-muted">(*)</span>
                    ) : (
                      <select value={`${c.tableAlias}.${c.column}`} onChange={(e) => {
                        const [a, col] = e.target.value.split('.')
                        updateSelectedColumn(idx, { tableAlias: a, column: col })
                      }}>
                        <option value=".">column…</option>
                        {includedAliases.flatMap((t) => (tableColumns[t.alias] ?? []).map((col) => (
                          <option key={`${t.alias}.${col.name}`} value={`${t.alias}.${col.name}`}>{t.alias}.{col.name}</option>
                        )))}
                      </select>
                    )}
                    <span className="qb-muted">where</span>
                    <select value={cond.tableAlias} onChange={(e) => updateSelectedColumn(idx, { condition: { ...cond, tableAlias: e.target.value } })}>
                      {includedAliases.map((t) => <option key={t.alias} value={t.alias}>{t.alias}</option>)}
                    </select>
                    <select value={cond.column} onChange={(e) => {
                      updateSelectedColumn(idx, { condition: { ...cond, column: e.target.value } })
                      loadDistinctValues(cond.tableAlias, e.target.value)
                    }}>
                      <option value="">column…</option>
                      {(tableColumns[cond.tableAlias] ?? []).map((col) => <option key={col.name} value={col.name}>{col.name}</option>)}
                    </select>
                    <select value={cond.operator} onChange={(e) => updateSelectedColumn(idx, { condition: { ...cond, operator: e.target.value } })}>
                      {OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
                    </select>
                    <ConditionValueInputs
                      cond={cond}
                      onChange={(patch) => updateSelectedColumn(idx, { condition: { ...cond, ...patch } })}
                      datalistId={`qb-cond-values-${idx}`}
                      suggestions={suggestion?.values}
                    />
                    <input
                      placeholder="alias (e.g. senior_count)"
                      value={c.alias ?? ''}
                      onChange={(e) => updateSelectedColumn(idx, { alias: e.target.value || null })}
                    />
                    <button className="qb-add-btn" onClick={() => duplicateConditionalColumn(idx)}>Duplicate</button>
                    <button className="qb-remove-btn" onClick={() => setSelectedColumns(selectedColumns.filter((_, i) => i !== idx))}>Remove</button>
                  </div>
                )
              })}
              <button className="qb-add-btn" onClick={addConditionalAggregate} disabled={includedAliases.length === 0}>+ Add Conditional Aggregate</button>
            </SidebarSection>

            <SidebarSection title="Filters (WHERE)" defaultOpen={filters.length > 0}>
              {filters.map((f, i) => {
                const suggestion = distinctValues[`${f.tableAlias}::${f.column}`]
                return (
                  <div key={i} className="qb-tree-row">
                    <select value={f.tableAlias} onChange={(e) => { const next = filters.slice(); next[i] = { ...next[i], tableAlias: e.target.value }; setFilters(next) }}>
                      {includedAliases.map((t) => <option key={t.alias} value={t.alias}>{t.alias}</option>)}
                    </select>
                    <select value={f.column} onChange={(e) => {
                      const next = filters.slice(); next[i] = { ...next[i], column: e.target.value }; setFilters(next)
                      loadDistinctValues(f.tableAlias, e.target.value)
                    }}>
                      <option value="">column…</option>
                      {(tableColumns[f.tableAlias] ?? []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                    <select value={f.operator} onChange={(e) => { const next = filters.slice(); next[i] = { ...next[i], operator: e.target.value }; setFilters(next) }}>
                      {OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
                    </select>
                    <ConditionValueInputs
                      cond={f}
                      onChange={(patch) => { const next = filters.slice(); next[i] = { ...next[i], ...patch }; setFilters(next) }}
                      datalistId={`qb-filter-values-${i}`}
                      suggestions={suggestion?.values}
                    />
                    {suggestion?.truncated && (
                      <span className="qb-muted">showing {suggestion.values.length} of {suggestion.totalDistinctCount} values</span>
                    )}
                    <button className="qb-remove-btn" onClick={() => setFilters(filters.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                )
              })}
              <button className="qb-add-btn" onClick={addFilter}>+ Add Filter</button>
            </SidebarSection>

            {aggregateColumns.length > 0 && (
              <SidebarSection title="Having (post-aggregate)" defaultOpen={having.length > 0}>
                {having.map((h, i) => (
                  <div key={i} className="qb-tree-row">
                    <select value={h.columnAlias} onChange={(e) => { const next = having.slice(); next[i] = { ...next[i], columnAlias: e.target.value }; setHaving(next) }}>
                      {aggregateColumns.map((c) => {
                        const alias = outputAliasFor(c)
                        return <option key={alias} value={alias}>{alias}</option>
                      })}
                    </select>
                    <select value={h.operator} onChange={(e) => { const next = having.slice(); next[i] = { ...next[i], operator: e.target.value }; setHaving(next) }}>
                      {OPERATORS.filter((op) => !op.includes('NULL')).map((op) => <option key={op} value={op}>{op}</option>)}
                    </select>
                    <ConditionValueInputs
                      cond={h}
                      onChange={(patch) => { const next = having.slice(); next[i] = { ...next[i], ...patch }; setHaving(next) }}
                    />
                    <button className="qb-remove-btn" onClick={() => setHaving(having.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                ))}
                <button className="qb-add-btn" onClick={addHaving}>+ Add Having</button>
              </SidebarSection>
            )}

            <SidebarSection title="Sort & Limit" defaultOpen={orderBy.length > 0}>
              <select className="qb-full-width" onChange={(e) => {
                const [a, c] = e.target.value.split('.')
                if (!c) return
                setOrderBy([...orderBy, { tableAlias: a, column: c, direction: 'ASC' }])
              }} value="">
                <option value="">+ order by column…</option>
                {includedAliases.flatMap((t) => (tableColumns[t.alias] ?? []).map((c) => (
                  <option key={`${t.alias}.${c.name}`} value={`${t.alias}.${c.name}`}>{t.alias}.{c.name}</option>
                )))}
              </select>
              {orderBy.map((o, i) => (
                <span key={i} className="qb-order-chip">
                  {o.tableAlias}.{o.column}
                  <select value={o.direction} onChange={(e) => { const next = orderBy.slice(); next[i] = { ...next[i], direction: e.target.value as 'ASC' | 'DESC' }; setOrderBy(next) }}>
                    <option value="ASC">ASC</option>
                    <option value="DESC">DESC</option>
                  </select>
                  <button onClick={() => setOrderBy(orderBy.filter((_, j) => j !== i))}>×</button>
                </span>
              ))}
              <label className="qb-limit-label">
                Limit
                <input type="number" value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
              </label>
              <label className="qb-limit-label">
                Offset
                <input type="number" value={offset} onChange={(e) => setOffset(Number(e.target.value))} />
              </label>
            </SidebarSection>
          </>
        )}
      </aside>

      <main className="qb-center">
        <div className="qb-toolbar">
          {editingCopyOf && <span className="qb-editing-badge">Editing a copy of "{editingCopyOf}" — saving creates a new query</span>}
          <div className="qb-toolbar-actions">
            <button onClick={handleRun} disabled={running || !baseTable || selectedColumns.length === 0}>
              {running ? 'Running…' : '▶ Run'}
            </button>
            <button onClick={handleSaveAsNew} disabled={!baseTable || selectedColumns.length === 0}>
              Save As New Query
            </button>
          </div>
        </div>

        {error && <div className="error-text qb-error">{error}</div>}

        {sql && (
          <div className="qb-sql-panel">
            <CodeMirror value={sql} height="120px" extensions={[sqlLang()]} editable={false} basicSetup={{ lineNumbers: false }} />
          </div>
        )}

        <div className="qb-results-panel">
          {results ? (
            <div className="qb-results-grid">
              <ResultsGrid result={results} />
            </div>
          ) : (
            <div className="empty-state qb-results-empty">
              {baseTable ? 'Run the query to see results here.' : 'Pick a base table on the left, or load a saved query from the right.'}
            </div>
          )}
        </div>
      </main>

      <aside className="qb-saved-panel">
        <div className="sidebar-section-header qb-saved-header">
          <span className="sidebar-section-title">Saved Queries</span>
        </div>
        <ul className="qb-saved-list">
          {savedQueries.map((q) => (
            <li key={q.id} className="qb-saved-item" onClick={() => handleLoadQuery(q)} title={q.generatedSql}>
              <span className="qb-saved-name">{q.name}</span>
              <button className="qb-saved-delete" onClick={(e) => handleDeleteSaved(q.id, e)}>Delete</button>
            </li>
          ))}
          {savedQueries.length === 0 && <li className="empty-state">No saved queries yet.</li>}
        </ul>
      </aside>
    </div>
    </div>
  )
}
