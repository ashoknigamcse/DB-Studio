import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../api/client'
import type { BucketRange, ChartType, ColumnInfo, DashboardFilterParam, ErRelationship, SqlExecutionResult, TableSummary, Widget, WidgetAggregate, WidgetDataSourceType, WidgetRequest, WidgetStyle } from '../api/types'
import { CONTENT_CHART_TYPES, FILTER_CHART_TYPES } from '../api/types'
import { CHART_TYPE_LABELS, FILTER_TYPES_NEEDING_OPTIONS, NO_X_AXIS_TYPES, SINGLE_VALUE_TYPES } from './widgetTypes'

/** Chart types that render literal Recharts XAxis/YAxis (cartesian axes) - the only ones a custom axis
 * title actually applies to. Pie/Donut/Radar/Funnel/Treemap/KPI/Gauge/Table use other primitives instead. */
const CARTESIAN_CHART_TYPES: ChartType[] = ['BAR', 'LINE', 'AREA', 'COMBO', 'SCATTER']
/** Chart types with a stacking option (side-by-side vs. stacked vs. 100% stacked series). */
const STACKABLE_CHART_TYPES: ChartType[] = ['BAR', 'AREA']
/** BAR is the only type that can lay its bars out horizontally instead of vertically. */
const ORIENTABLE_CHART_TYPES: ChartType[] = ['BAR']
/** LINE is the only type with a choice of straight/smooth/stepped segments between points. */
const CURVE_CHART_TYPES: ChartType[] = ['LINE']
import { suggestChartType } from './chartSuggestion'
import DataFieldsPanel from './DataFieldsPanel'
import type { DataFieldGroup } from './DataFieldsPanel'
import ChartTypePicker from './ChartTypePicker'
import { SHAPE_KINDS, SHAPE_LABELS, renderShape } from './shapeGeometry'
import type { ShapeKind } from './shapeGeometry'

/** Wraps a field slot (an X-axis/Value/Filter column picker) so a field dragged from the Data panel
 * on the right can be dropped directly onto it, instead of only being selectable from the dropdown. */
function DropZone({ onDropField, children }: { onDropField: (name: string) => void; children: ReactNode }) {
  const [over, setOver] = useState(false)
  return (
    <div
      className={'field-drop-zone' + (over ? ' drag-over' : '')}
      onDragOver={(e) => e.preventDefault()}
      onDragEnter={() => setOver(true)}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const name = e.dataTransfer.getData('text/plain')
        if (name) onDropField(name)
      }}
    >
      {children}
    </div>
  )
}

function columnsFromNames(names: string[]): ColumnInfo[] {
  return names.map((name) => ({ name, dataType: 'unknown', size: null, nullable: true, defaultValue: null, primaryKey: false }))
}

interface ExtraBlendRow {
  sourceType: WidgetDataSourceType
  tableName: string
  tableSchema: string | null
  savedQueryId: number | null
  key: string
  foreignKey: string
  columnsInfo: ColumnInfo[]
}

interface SavedQuerySummary {
  id: number
  name: string
  generatedSql: string
}

const WIDGET_FILTER_OPERATORS = ['=', 'LIKE', 'IN', 'BETWEEN'] as const
type WidgetFilterOperator = typeof WIDGET_FILTER_OPERATORS[number]

interface FilterRow {
  column: string
  operator: WidgetFilterOperator
  value: string
  value2: string
}

function filterRowFromParam(f: DashboardFilterParam): FilterRow {
  if (f.operator === 'IN') return { column: f.column, operator: 'IN', value: (f.values ?? []).map(String).join(', '), value2: '' }
  if (f.operator === 'BETWEEN') return { column: f.column, operator: 'BETWEEN', value: String(f.values?.[0] ?? ''), value2: String(f.values?.[1] ?? '') }
  return { column: f.column, operator: (f.operator as WidgetFilterOperator) ?? '=', value: String(f.value ?? ''), value2: '' }
}

interface BucketRangeRow {
  label: string
  min: string
  max: string
}

/** Blank min/max means "open-ended on that side" - a parse failure (non-numeric text) is treated the
 * same as blank rather than silently sending garbage to the backend. */
function bucketRowToRange(row: BucketRangeRow): BucketRange | null {
  const label = row.label.trim()
  if (!label) return null
  const min = row.min.trim() === '' ? null : Number(row.min)
  const max = row.max.trim() === '' ? null : Number(row.max)
  return { label, min: min != null && Number.isNaN(min) ? null : min, max: max != null && Number.isNaN(max) ? null : max }
}

function toBetweenBound(v: string): string | number {
  const trimmed = v.trim()
  if (trimmed === '') return trimmed
  const n = Number(trimmed)
  return Number.isNaN(n) ? trimmed : n
}

function filterRowToParam(row: FilterRow): DashboardFilterParam | null {
  if (!row.column) return null
  if (row.operator === 'IN') {
    const values = row.value.split(',').map((v) => v.trim()).filter(Boolean)
    if (values.length === 0) return null
    return { column: row.column, operator: 'IN', values }
  }
  if (row.operator === 'BETWEEN') {
    // Numeric-looking bounds must travel as real numbers, not strings - the backend binds BETWEEN values
    // as-is against the column's real type (no text cast, unlike "="/IN/LIKE), so a string "100000" bound
    // against an integer column fails on Postgres with "operator does not exist: integer >= character
    // varying". Non-numeric bounds (e.g. a plain-text date range typed here) pass through untouched.
    const lo = toBetweenBound(row.value)
    const hi = toBetweenBound(row.value2)
    return { column: row.column, operator: 'BETWEEN', values: [lo, hi] }
  }
  return { column: row.column, operator: row.operator, value: row.value }
}

export default function WidgetEditor({
  connectionId,
  existing,
  onSaved,
  onCancel,
  onDelete,
}: {
  connectionId: number
  existing: Widget | null
  onSaved: (req: WidgetRequest, widgetId: number | null) => Promise<void>
  onCancel: () => void
  onDelete?: () => void
}) {
  const [tables, setTables] = useState<TableSummary[]>([])
  const [savedQueries, setSavedQueries] = useState<SavedQuerySummary[]>([])
  const [relationships, setRelationships] = useState<ErRelationship[]>([])
  const [primaryColumns, setPrimaryColumns] = useState<ColumnInfo[]>([])
  const [blendColumnsInfo, setBlendColumnsInfo] = useState<ColumnInfo[]>([])

  const [tab, setTab] = useState<'setup' | 'style'>('setup')

  const [title, setTitle] = useState(existing?.title ?? '')
  const [dataSourceType, setDataSourceType] = useState<WidgetDataSourceType>(existing?.dataSourceType ?? 'TABLE')
  const [tableName, setTableName] = useState(existing?.tableName ?? '')
  const [tableSchema, setTableSchema] = useState<string | null>(existing?.tableSchema ?? null)
  const [savedQueryId, setSavedQueryId] = useState<number | null>(existing?.savedQueryId ?? null)
  const [chartType, setChartType] = useState<ChartType>(existing?.chartType ?? 'BAR')
  const [xColumn, setXColumn] = useState(existing?.xColumn ?? '')
  const [yColumns, setYColumns] = useState<string[]>(existing?.yColumns ?? [])
  const [maxValue, setMaxValue] = useState<string>(existing?.maxValue != null ? String(existing.maxValue) : '')
  const [aggregate, setAggregate] = useState<WidgetAggregate>(existing?.aggregate ?? 'NONE')
  const [rowLimit, setRowLimit] = useState(existing?.rowLimit ?? 100)

  // Groups xColumn into user-named ranges (e.g. income brackets) instead of its raw values - when on,
  // this always overrides Aggregate/value-column with a plain COUNT per range (custom ranges only support
  // "count of records" for now, not sum-of-another-column).
  const [bucketEnabled, setBucketEnabled] = useState((existing?.bucketRanges ?? []).length > 0)
  const [bucketRows, setBucketRows] = useState<BucketRangeRow[]>(
    (existing?.bucketRanges ?? []).map((r) => ({ label: r.label, min: r.min != null ? String(r.min) : '', max: r.max != null ? String(r.max) : '' }))
  )

  // Per-widget filter (always applied) and sort - independent of any dashboard-level filter control.
  const [filterRows, setFilterRows] = useState<FilterRow[]>((existing?.filters ?? []).map(filterRowFromParam))
  const [sortColumn, setSortColumn] = useState(existing?.sortColumn ?? '')
  const [sortDirection, setSortDirection] = useState<'ASC' | 'DESC'>(existing?.sortDirection ?? 'ASC')

  // Data blending: optionally LEFT JOIN a second data source onto the primary one, on a shared key.
  const [blendEnabled, setBlendEnabled] = useState(existing?.blendSourceType != null)
  const [blendSourceType, setBlendSourceType] = useState<WidgetDataSourceType>(existing?.blendSourceType ?? 'TABLE')
  const [blendTableName, setBlendTableName] = useState(existing?.blendTableName ?? '')
  const [blendTableSchema, setBlendTableSchema] = useState<string | null>(existing?.blendTableSchema ?? null)
  const [blendSavedQueryId, setBlendSavedQueryId] = useState<number | null>(existing?.blendSavedQueryId ?? null)
  const [blendKey, setBlendKey] = useState(existing?.blendKey ?? '')
  const [blendForeignKey, setBlendForeignKey] = useState(existing?.blendForeignKey ?? '')
  const [blendPreview, setBlendPreview] = useState<SqlExecutionResult | null>(null)

  // A third, fourth, ... blended source beyond the one above - each LEFT JOINed in order. columnsInfo is
  // fetched lazily per row so the Data panel can show its fields once a table is picked.
  const [extraBlends, setExtraBlends] = useState<ExtraBlendRow[]>(
    (existing?.extraBlends ?? []).map((b) => ({
      sourceType: b.sourceType,
      tableName: b.tableName ?? '',
      tableSchema: b.tableSchema ?? null,
      savedQueryId: b.savedQueryId ?? null,
      key: b.key,
      foreignKey: b.foreignKey,
      columnsInfo: [],
    }))
  )

  // Style tab - chart-appearance fields (color/legend/gridlines/labels/decimals) only apply to data-driven
  // charts; font size/color and background color apply to any data or filter widget and override the
  // dashboard-wide "Widget background" theme pick, same as a page's own background overrides the theme's.
  const existingStyle: WidgetStyle = existing?.style ?? {}
  // '#2563eb' is the legacy hardcoded default this editor used to save unconditionally on every data widget
  // (even when the user never opened the Style tab) - treating it the same as "unset" here means widgets
  // saved before this fix pick up the dashboard's own series-color rotation again instead of staying stuck
  // on blue forever. A widget that's deliberately blue re-saves as blue regardless, so nothing is lost.
  const [useThemeSeriesColor, setUseThemeSeriesColor] = useState(existingStyle.color == null || existingStyle.color === '#2563eb')
  const [styleColor, setStyleColor] = useState(existingStyle.color ?? '#2563eb')
  const [showLegend, setShowLegend] = useState(existingStyle.showLegend ?? true)
  const [showGridlines, setShowGridlines] = useState(existingStyle.showGridlines ?? true)
  const [showDataLabels, setShowDataLabels] = useState(existingStyle.showDataLabels ?? false)
  const [decimals, setDecimals] = useState(String(existingStyle.decimals ?? 2))
  const [fontSize, setFontSize] = useState(String(existingStyle.fontSize ?? 12))
  const [useThemeWidgetColors, setUseThemeWidgetColors] = useState(existingStyle.backgroundColor == null)
  const [widgetBgColor, setWidgetBgColor] = useState(existingStyle.backgroundColor ?? '#161920')
  const [widgetFontColor, setWidgetFontColor] = useState(existingStyle.fontColor ?? '#cbd2dc')
  const [xAxisLabel, setXAxisLabel] = useState(existingStyle.xAxisLabel ?? '')
  const [yAxisLabel, setYAxisLabel] = useState(existingStyle.yAxisLabel ?? '')
  // Chart-variant settings (BAR/AREA stacking, BAR orientation, LINE curve shape, KPI number format/custom
  // text) - a picked variant (Insert toolbar, or the Chart types picker below) sets sensible defaults for
  // these via presetStyle, but they stay editable afterward like any other style setting.
  const [stacking, setStacking] = useState<NonNullable<WidgetStyle['stacking']>>(existingStyle.stacking ?? 'none')
  const [orientation, setOrientation] = useState<NonNullable<WidgetStyle['orientation']>>(existingStyle.orientation ?? 'vertical')
  const [curveType, setCurveType] = useState<NonNullable<WidgetStyle['curveType']>>(existingStyle.curveType ?? 'linear')
  const [compactNumbers, setCompactNumbers] = useState(existingStyle.compactNumbers ?? false)
  const [customTextTemplate, setCustomTextTemplate] = useState(existingStyle.customTextTemplate ?? '')

  // Static content fields (LABEL/IMAGE/URL_EMBED/SHAPE)
  const existingContent = existing?.content ?? {}
  const [labelText, setLabelText] = useState(String(existingContent.text ?? ''))
  const [labelFontSize, setLabelFontSize] = useState(String(existingContent.fontSize ?? 18))
  const [labelFontWeight, setLabelFontWeight] = useState(String(existingContent.fontWeight ?? 'normal'))
  const [labelAlign, setLabelAlign] = useState(String(existingContent.align ?? 'left'))
  const [imageUrl, setImageUrl] = useState(String(existingContent.url ?? ''))
  const [shapeKind, setShapeKind] = useState<ShapeKind>((existingContent.shape as ShapeKind) ?? 'rectangle')
  const [fillColor, setFillColor] = useState(String(existingContent.fillColor ?? '#4f8df5'))
  const [fillTransparent, setFillTransparent] = useState(Boolean(existingContent.fillTransparent ?? false))
  const [borderColor, setBorderColor] = useState(String(existingContent.borderColor ?? '#2563eb'))
  const [borderTransparent, setBorderTransparent] = useState(Boolean(existingContent.borderTransparent ?? false))
  const [borderWidth, setBorderWidth] = useState(String(existingContent.borderWidth ?? 2))
  const [borderStyle, setBorderStyle] = useState<'solid' | 'dashed' | 'dotted'>((existingContent.borderStyle as 'solid' | 'dashed' | 'dotted') ?? 'solid')

  const [preview, setPreview] = useState<SqlExecutionResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // Only a brand-new widget should ever get its chart type auto-suggested from its data - starting this
  // at `true` whenever we're editing an existing widget stops the effect below from firing at all, since
  // otherwise it would silently overwrite the widget's real (already-saved) chart type the instant its
  // data preview loads, because the existing widget already has xColumn/yColumns filled in and every one
  // of the effect's guard conditions is satisfied on the very first render.
  const [autoSuggested, setAutoSuggested] = useState(!!existing)

  const isContentType = CONTENT_CHART_TYPES.includes(chartType)
  const isFilterType = FILTER_CHART_TYPES.includes(chartType)
  const isDataType = !isContentType && !isFilterType
  // Text/image/embed/shape widgets already have their own dedicated style fields in Setup; charts and
  // filter controls share this generic Style tab instead.
  const hasStyleTab = isDataType || isFilterType

  useEffect(() => {
    api.get(`/connections/${connectionId}/tables`).then((res) => setTables(res.data)).catch(() => {})
    api.get(`/connections/${connectionId}/saved-queries`).then((res) => setSavedQueries(res.data)).catch(() => {})
    api.get(`/connections/${connectionId}/er-diagram`).then((res) => setRelationships(res.data.relationships)).catch(() => setRelationships([]))
  }, [connectionId])

  // Real column metadata (with data types, for the Data panel's type glyphs) for the primary source -
  // saved queries don't have a typed-columns endpoint, so their fields fall back to the preview's plain names.
  useEffect(() => {
    if (dataSourceType !== 'TABLE' || !tableName) { setPrimaryColumns(preview ? columnsFromNames(preview.columns) : []); return }
    const params = tableSchema ? { schema: tableSchema } : {}
    api.get(`/connections/${connectionId}/tables/${tableName}`, { params })
      .then((res) => setPrimaryColumns(res.data.columns))
      .catch(() => setPrimaryColumns(preview ? columnsFromNames(preview.columns) : []))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId, dataSourceType, tableName, tableSchema, preview])

  useEffect(() => {
    if (!blendEnabled) { setBlendColumnsInfo([]); return }
    if (blendSourceType !== 'TABLE' || !blendTableName) { setBlendColumnsInfo(blendPreview ? columnsFromNames(blendPreview.columns) : []); return }
    const params = blendTableSchema ? { schema: blendTableSchema } : {}
    api.get(`/connections/${connectionId}/tables/${blendTableName}`, { params })
      .then((res) => setBlendColumnsInfo(res.data.columns))
      .catch(() => setBlendColumnsInfo(blendPreview ? columnsFromNames(blendPreview.columns) : []))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId, blendEnabled, blendSourceType, blendTableName, blendTableSchema, blendPreview])

  // Tables one FK hop away from the primary table, per the real ER diagram - offered as one-click blend
  // suggestions instead of a blank "pick a table" form, since the relationship (and its join columns) is
  // already known.
  const relatedTableSuggestions = dataSourceType === 'TABLE' && tableName
    ? Array.from(new Set(relationships
        .filter((r) => r.fromTable === tableName || r.toTable === tableName)
        .map((r) => (r.fromTable === tableName ? r.toTable : r.fromTable))
        .filter((name) => name !== tableName)))
    : []

  function addBucketRow() {
    setBucketRows([...bucketRows, { label: '', min: '', max: '' }])
  }

  function updateBucketRow(index: number, patch: Partial<BucketRangeRow>) {
    setBucketRows(bucketRows.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }

  function removeBucketRow(index: number) {
    setBucketRows(bucketRows.filter((_, i) => i !== index))
  }

  function findRelationshipBetween(a: string, b: string): ErRelationship | null {
    return relationships.find((r) => (r.fromTable === a && r.toTable === b) || (r.fromTable === b && r.toTable === a)) ?? null
  }

  function handleQuickBlend(relatedTable: string) {
    const rel = findRelationshipBetween(tableName, relatedTable)
    if (!rel) return
    const t = tables.find((tb) => tb.name === relatedTable)
    setBlendEnabled(true)
    setBlendSourceType('TABLE')
    setBlendTableName(relatedTable)
    setBlendTableSchema(t?.schema ?? null)
    if (rel.fromTable === tableName) {
      setBlendKey(rel.fromColumn)
      setBlendForeignKey(rel.toColumn)
    } else {
      setBlendKey(rel.toColumn)
      setBlendForeignKey(rel.fromColumn)
    }
  }

  // Every table already feeding this widget - the primary source, the first blend (if on), and every
  // extra blend row that has a table picked - used both to fetch related-table suggestions and to stop
  // suggesting a table that's already included.
  const includedTableNames = [
    dataSourceType === 'TABLE' ? tableName : null,
    blendEnabled && blendSourceType === 'TABLE' ? blendTableName : null,
    ...extraBlends.filter((b) => b.sourceType === 'TABLE').map((b) => b.tableName),
  ].filter((n): n is string => !!n)

  const additionalRelatedSuggestions = dataSourceType === 'TABLE' && includedTableNames.length > 0
    ? Array.from(new Set(relationships
        .filter((r) => includedTableNames.includes(r.fromTable) || includedTableNames.includes(r.toTable))
        .map((r) => (includedTableNames.includes(r.fromTable) ? r.toTable : r.fromTable))
        .filter((name) => !includedTableNames.includes(name))))
    : []

  function addExtraBlend() {
    setExtraBlends([...extraBlends, { sourceType: 'TABLE', tableName: '', tableSchema: null, savedQueryId: null, key: '', foreignKey: '', columnsInfo: [] }])
  }

  function updateExtraBlend(index: number, patch: Partial<ExtraBlendRow>) {
    const next = extraBlends.slice()
    next[index] = { ...next[index], ...patch }
    setExtraBlends(next)
  }

  function removeExtraBlend(index: number) {
    setExtraBlends(extraBlends.filter((_, i) => i !== index))
  }

  async function handleExtraBlendTableChange(index: number, tableNameValue: string) {
    const t = tables.find((tb) => tb.name === tableNameValue)
    updateExtraBlend(index, { tableName: tableNameValue, tableSchema: t?.schema ?? null, foreignKey: '' })
    if (!t) return
    try {
      const params = t.schema ? { schema: t.schema } : {}
      const res = await api.get(`/connections/${connectionId}/tables/${tableNameValue}`, { params })
      updateExtraBlend(index, { columnsInfo: res.data.columns })
    } catch {
      // best-effort - the field picker just stays empty if this fails
    }
  }

  function handleQuickAddExtraBlend(relatedTable: string) {
    const anchor = includedTableNames.find((n) => findRelationshipBetween(n, relatedTable))
    const rel = anchor ? findRelationshipBetween(anchor, relatedTable) : null
    if (!anchor || !rel) return
    const t = tables.find((tb) => tb.name === relatedTable)
    const key = rel.fromTable === anchor ? rel.fromColumn : rel.toColumn
    const foreignKey = rel.fromTable === anchor ? rel.toColumn : rel.fromColumn
    setExtraBlends([...extraBlends, {
      sourceType: 'TABLE', tableName: relatedTable, tableSchema: t?.schema ?? null, savedQueryId: null, key, foreignKey, columnsInfo: [],
    }])
    if (t) {
      const params = t.schema ? { schema: t.schema } : {}
      api.get(`/connections/${connectionId}/tables/${relatedTable}`, { params })
        .then((res) => setExtraBlends((prev) => prev.map((b) => (b.tableName === relatedTable ? { ...b, columnsInfo: res.data.columns } : b))))
        .catch(() => {})
    }
  }

  async function loadPreview() {
    if (isContentType) return
    setError(null)
    try {
      let sql: string
      if (dataSourceType === 'TABLE') {
        if (!tableName) return
        const qualified = tableSchema ? `"${tableSchema}"."${tableName}"` : `"${tableName}"`
        sql = `SELECT * FROM ${qualified} LIMIT 20`
      } else {
        if (!savedQueryId) return
        const sq = savedQueries.find((s) => s.id === savedQueryId)
        if (!sq) return
        sql = sq.generatedSql
      }
      const res = await api.post(`/connections/${connectionId}/sql/execute`, { sql })
      setPreview(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed')
    }
  }

  useEffect(() => {
    loadPreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataSourceType, tableName, tableSchema, savedQueryId, chartType])

  async function loadBlendPreview() {
    if (!blendEnabled) return
    try {
      let sql: string
      if (blendSourceType === 'TABLE') {
        if (!blendTableName) return
        const qualified = blendTableSchema ? `"${blendTableSchema}"."${blendTableName}"` : `"${blendTableName}"`
        sql = `SELECT * FROM ${qualified} LIMIT 20`
      } else {
        if (!blendSavedQueryId) return
        const sq = savedQueries.find((s) => s.id === blendSavedQueryId)
        if (!sq) return
        sql = sq.generatedSql
      }
      const res = await api.post(`/connections/${connectionId}/sql/execute`, { sql })
      setBlendPreview(res.data)
    } catch {
      // best-effort - blend key pickers just stay empty if this fails
    }
  }

  useEffect(() => {
    loadBlendPreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blendEnabled, blendSourceType, blendTableName, blendTableSchema, blendSavedQueryId])

  function handleBlendTableChange(name: string) {
    const t = tables.find((tb) => tb.name === name)
    setBlendTableName(name)
    setBlendTableSchema(t?.schema ?? null)
    setBlendForeignKey('')
  }

  useEffect(() => {
    if (!isDataType || !preview || autoSuggested || !xColumn || yColumns.length === 0) return
    setChartType(suggestChartType(preview.rows, preview.columns, xColumn, yColumns))
    setAutoSuggested(true)
  }, [preview, xColumn, yColumns, autoSuggested, isDataType])

  function handleTableChange(name: string) {
    const t = tables.find((tb) => tb.name === name)
    setTableName(name)
    setTableSchema(t?.schema ?? null)
    setXColumn('')
    setYColumns([])
    setAutoSuggested(false)
  }

  // A freshly-inserted filter control's title is just its generic type label ("Drop-down list") until
  // renamed. Once the user picks what it actually filters, default the caption to that column's name
  // instead - closer to Looker Studio's "field name is the caption" convention - but only while the title
  // is still untouched, so a name the user already typed in is never silently overwritten.
  function handleFilterTargetColumnChange(column: string) {
    setXColumn(column)
    if (column && title === CHART_TYPE_LABELS[chartType]) {
      setTitle(column)
    }
  }

  function addFilterRow() {
    setFilterRows([...filterRows, { column: '', operator: '=', value: '', value2: '' }])
  }

  function updateFilterRow(index: number, patch: Partial<FilterRow>) {
    const next = filterRows.slice()
    next[index] = { ...next[index], ...patch }
    setFilterRows(next)
  }

  function buildContent(): Record<string, unknown> | null {
    switch (chartType) {
      case 'LABEL':
        return { text: labelText, fontSize: Number(labelFontSize) || 18, fontWeight: labelFontWeight, align: labelAlign }
      case 'IMAGE':
        return { url: imageUrl, fit: 'contain' }
      case 'URL_EMBED':
        return { url: imageUrl }
      case 'SHAPE':
        return {
          shape: shapeKind,
          fillColor,
          fillTransparent,
          borderColor,
          borderTransparent,
          borderWidth: Number(borderWidth) || 0,
          borderStyle,
        }
      default:
        return null
    }
  }

  function buildStyle(): WidgetStyle | null {
    if (!hasStyleTab) return null
    return {
      ...(isDataType ? {
        ...(useThemeSeriesColor ? {} : { color: styleColor }),
        showLegend,
        showGridlines,
        showDataLabels,
        decimals: Number(decimals) || 0,
      } : {}),
      ...(isDataType && CARTESIAN_CHART_TYPES.includes(chartType) ? {
        ...(xAxisLabel.trim() ? { xAxisLabel: xAxisLabel.trim() } : {}),
        ...(yAxisLabel.trim() ? { yAxisLabel: yAxisLabel.trim() } : {}),
      } : {}),
      ...(isDataType && STACKABLE_CHART_TYPES.includes(chartType) ? { stacking } : {}),
      ...(isDataType && ORIENTABLE_CHART_TYPES.includes(chartType) ? { orientation } : {}),
      ...(isDataType && CURVE_CHART_TYPES.includes(chartType) ? { curveType } : {}),
      ...(isDataType && chartType === 'KPI' ? {
        compactNumbers,
        ...(customTextTemplate.trim() ? { customTextTemplate: customTextTemplate.trim() } : {}),
      } : {}),
      fontSize: Number(fontSize) || 12,
      ...(useThemeWidgetColors ? {} : { backgroundColor: widgetBgColor, fontColor: widgetFontColor }),
    }
  }

  async function handleSave() {
    if (!title.trim()) return
    setSaving(true)
    setError(null)
    try {
      const bucketingActive = isDataType && chartType !== 'TABLE' && !NO_X_AXIS_TYPES.includes(chartType) && bucketEnabled
      const bucketRanges = bucketingActive ? bucketRows.map(bucketRowToRange).filter((r): r is BucketRange => r !== null) : []
      // TABLE's yColumns means "selected display columns" - a different concept entirely - so aggregation
      // never applies there. COUNT has no real value column of its own; the backend always names its output
      // "record_count" (WidgetDataService.COUNT_ALIAS), so save that literal as yColumns to match it.
      // Custom ranges always behave as a COUNT server-side regardless of the widget's own Aggregate pick.
      const effectiveAggregate: WidgetAggregate = bucketRanges.length > 0 ? 'COUNT' : isDataType && chartType !== 'TABLE' ? aggregate : 'NONE'
      const effectiveYColumns = effectiveAggregate === 'COUNT' ? ['record_count'] : yColumns
      // Row limit isn't shown/editable while bucketing (see Setup tab), but a widget that had bucketing
      // switched on *after* already having a small row limit set (e.g. 1, left over from some earlier
      // config) would otherwise silently truncate the chart to fewer bars than ranges defined - always
      // send enough headroom for every range to get its own row regardless of whatever rowLimit still holds.
      const effectiveRowLimit = bucketRanges.length > 0 ? Math.max(rowLimit, bucketRanges.length) : rowLimit
      const req: WidgetRequest = {
        title: title.trim(),
        chartType,
        dataSourceType: isContentType ? null : dataSourceType,
        tableSchema: !isContentType && dataSourceType === 'TABLE' ? tableSchema : null,
        tableName: !isContentType && dataSourceType === 'TABLE' ? tableName : null,
        savedQueryId: !isContentType && dataSourceType === 'SAVED_QUERY' ? savedQueryId : null,
        xColumn: isContentType || NO_X_AXIS_TYPES.includes(chartType) ? null : (xColumn || null),
        yColumns: isContentType || isFilterType ? [] : effectiveYColumns,
        maxValue: chartType === 'GAUGE' && maxValue.trim() ? Number(maxValue) : null,
        aggregate: effectiveAggregate,
        content: buildContent(),
        rowLimit: effectiveRowLimit,
        sortOrder: existing?.sortOrder ?? 0,
        posX: existing?.posX ?? null,
        posY: existing?.posY ?? null,
        width: existing?.width ?? null,
        height: existing?.height ?? null,
        filters: isDataType ? filterRows.map(filterRowToParam).filter((f): f is DashboardFilterParam => f !== null) : [],
        sortColumn: isDataType && sortColumn ? sortColumn : null,
        sortDirection: isDataType && sortColumn ? sortDirection : null,
        style: buildStyle(),
        blendSourceType: isDataType && blendEnabled && blendKey && blendForeignKey ? blendSourceType : null,
        blendTableSchema: isDataType && blendEnabled && blendSourceType === 'TABLE' ? blendTableSchema : null,
        blendTableName: isDataType && blendEnabled && blendSourceType === 'TABLE' ? blendTableName : null,
        blendSavedQueryId: isDataType && blendEnabled && blendSourceType === 'SAVED_QUERY' ? blendSavedQueryId : null,
        blendKey: isDataType && blendEnabled && blendKey && blendForeignKey ? blendKey : null,
        blendForeignKey: isDataType && blendEnabled && blendKey && blendForeignKey ? blendForeignKey : null,
        extraBlends: isDataType && blendEnabled
          ? extraBlends
              .filter((b) => (b.sourceType === 'TABLE' ? !!b.tableName : b.savedQueryId != null) && b.key && b.foreignKey)
              .map((b) => ({
                sourceType: b.sourceType,
                tableSchema: b.sourceType === 'TABLE' ? b.tableSchema : null,
                tableName: b.sourceType === 'TABLE' ? b.tableName : null,
                savedQueryId: b.sourceType === 'SAVED_QUERY' ? b.savedQueryId : null,
                key: b.key,
                foreignKey: b.foreignKey,
              }))
          : [],
        bucketRanges,
      }
      await onSaved(req, existing?.id ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const hasDataSource = dataSourceType === 'TABLE' ? !!tableName : !!savedQueryId
  const canSave = (() => {
    if (!title.trim()) return false
    if (chartType === 'LABEL') return labelText.trim().length > 0
    if (chartType === 'IMAGE' || chartType === 'URL_EMBED') return imageUrl.trim().length > 0
    if (chartType === 'SHAPE') return true
    if (isDataType && !bucketEnabled && rowLimit < 1) return false
    if (isFilterType) return hasDataSource && !!xColumn
    if (chartType === 'TABLE') return hasDataSource
    if (!NO_X_AXIS_TYPES.includes(chartType) && bucketEnabled) {
      return hasDataSource && !!xColumn && bucketRows.some((r) => r.label.trim().length > 0)
    }
    // COUNT needs no value column picked (the backend computes COUNT(*) on its own) - every other
    // aggregate, or no aggregate at all, still needs a real value column like before.
    const hasValue = aggregate === 'COUNT' || yColumns.length > 0
    return hasDataSource && (NO_X_AXIS_TYPES.includes(chartType) ? (aggregate === 'COUNT' || yColumns.length === 1) : !!xColumn && hasValue)
  })()

  const sourceCount = 1 + (blendEnabled && blendColumnsInfo.length > 0 ? 1 : 0) + extraBlends.filter((b) => b.columnsInfo.length > 0).length
  const dataFieldGroups: DataFieldGroup[] = isContentType ? [] : sourceCount > 1
    ? [{
        label: `Blended Data (${sourceCount})`,
        columns: [...primaryColumns, ...(blendEnabled ? blendColumnsInfo : []), ...extraBlends.flatMap((b) => b.columnsInfo)],
      }]
    : primaryColumns.length > 0
      ? [{ label: dataSourceType === 'TABLE' ? (tableName || 'Table') : (savedQueries.find((q) => q.id === savedQueryId)?.name ?? 'Saved query'), columns: primaryColumns }]
      : []

  // Checkbox field selection, generalized across every data chart type - not just TABLE. A field counts
  // as "checked" if it currently occupies the X-axis slot or is one of the value column(s), so checkboxes,
  // the dropdowns, and drag-and-drop onto a slot all stay in sync (same underlying xColumn/yColumns state).
  // Under Aggregate=COUNT there's no value-column slot at all (the backend computes COUNT(*) on its own),
  // so yColumns is left out of what shows as "checked" and out of what a check can assign to.
  const isCounting = chartType !== 'TABLE' && aggregate === 'COUNT'
  const selectedFieldNames = isDataType ? [xColumn, ...(isCounting ? [] : yColumns)].filter(Boolean) : []

  function toggleFieldSelection(name: string) {
    if (name === xColumn) { setXColumn(''); setAutoSuggested(false); return }
    if (!isCounting && yColumns.includes(name)) { setYColumns(yColumns.filter((c) => c !== name)); setAutoSuggested(false); return }

    setAutoSuggested(false)
    if (chartType === 'TABLE') {
      setYColumns([...yColumns, name])
    } else if (NO_X_AXIS_TYPES.includes(chartType)) {
      if (!isCounting) setYColumns([name]) // COUNT here is a scalar across everything - no field to assign
    } else if (!xColumn) {
      setXColumn(name)
    } else if (isCounting) {
      // X-axis already set and there's no value slot under COUNT - nothing further to assign.
    } else if (SINGLE_VALUE_TYPES.includes(chartType)) {
      setYColumns([name])
    } else {
      setYColumns([...yColumns, name])
    }
  }

  const fieldSelectionHint = chartType === 'TABLE'
    ? "Check the columns to display — none checked shows all."
    : isCounting
      ? NO_X_AXIS_TYPES.includes(chartType)
        ? 'Counting all matching rows — no field needs to be checked.'
        : 'Check the category field to count rows by.'
      : NO_X_AXIS_TYPES.includes(chartType)
        ? 'Check one field to use as the value.'
        : SINGLE_VALUE_TYPES.includes(chartType)
          ? 'Check a category field, then a value field — checking replaces the previous one of its kind.'
          : 'Check a category field first, then one or more value fields.'

  return (
    <div className="widget-editor-layout">
    <div className="widget-editor">
      <div className="widget-editor-header">
        <h3>{existing?.title || 'New Widget'}</h3>
        <button type="button" className="widget-editor-close" onClick={onCancel} title="Close">×</button>
      </div>

      <ChartTypePicker
        value={chartType}
        onChange={(v) => {
          setChartType(v.chartType)
          setXColumn(''); setYColumns([]); setAutoSuggested(false); setBucketEnabled(false); setBucketRows([])
          const preset = v.presetStyle
          if (preset) {
            if (preset.stacking) setStacking(preset.stacking)
            if (preset.orientation) setOrientation(preset.orientation)
            if (preset.curveType) setCurveType(preset.curveType)
            if (preset.compactNumbers != null) setCompactNumbers(preset.compactNumbers)
            if (preset.customTextTemplate != null) setCustomTextTemplate(preset.customTextTemplate)
          }
        }}
      />

      <div className="widget-editor-tabs">
        <button type="button" className={tab === 'setup' ? 'active' : ''} onClick={() => setTab('setup')}>Setup</button>
        {hasStyleTab && (
          <button type="button" className={tab === 'style' ? 'active' : ''} onClick={() => setTab('style')}>Style</button>
        )}
      </div>

      {tab === 'setup' && (
        <>
          <div className="form-grid">
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>

            {chartType === 'LABEL' && (
              <>
                <label>Text<input value={labelText} onChange={(e) => setLabelText(e.target.value)} /></label>
                <label>Font size<input type="number" value={labelFontSize} onChange={(e) => setLabelFontSize(e.target.value)} /></label>
                <label>
                  Weight
                  <select value={labelFontWeight} onChange={(e) => setLabelFontWeight(e.target.value)}>
                    <option value="normal">Normal</option>
                    <option value="bold">Bold</option>
                  </select>
                </label>
                <label>
                  Align
                  <select value={labelAlign} onChange={(e) => setLabelAlign(e.target.value)}>
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
              </>
            )}

            {(chartType === 'IMAGE' || chartType === 'URL_EMBED') && (
              <label>
                {chartType === 'IMAGE' ? 'Image URL' : 'Embed URL'}
                <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://…" />
              </label>
            )}

            {!isContentType && (
              <>
                <label>
                  Data source
                  <select value={dataSourceType} onChange={(e) => {
                    setDataSourceType(e.target.value as WidgetDataSourceType)
                    setXColumn(''); setYColumns([]); setAutoSuggested(false)
                  }}>
                    <option value="TABLE">Table</option>
                    <option value="SAVED_QUERY">Saved Query</option>
                  </select>
                </label>

                {dataSourceType === 'TABLE' ? (
                  <label>
                    Table
                    <select value={tableName} onChange={(e) => handleTableChange(e.target.value)}>
                      <option value="">Select table…</option>
                      {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                    </select>
                  </label>
                ) : null}

                {dataSourceType === 'TABLE' && !blendEnabled && relatedTableSuggestions.length > 0 && (
                  <div className="related-table-suggestions">
                    <span className="qb-muted">Connected via ER diagram — blend in:</span>
                    <div className="related-table-chips">
                      {relatedTableSuggestions.map((rt) => (
                        <button key={rt} type="button" className="related-table-chip" onClick={() => handleQuickBlend(rt)}>+ {rt}</button>
                      ))}
                    </div>
                  </div>
                )}

                {dataSourceType === 'SAVED_QUERY' && (
                  <label>
                    Saved query
                    <select value={savedQueryId ?? ''} onChange={(e) => { setSavedQueryId(Number(e.target.value) || null); setXColumn(''); setYColumns([]); setAutoSuggested(false) }}>
                      <option value="">Select query…</option>
                      {savedQueries.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
                    </select>
                  </label>
                )}
              </>
            )}

            {isFilterType && preview && (
              <label>
                Target column
                <DropZone onDropField={handleFilterTargetColumnChange}>
                  <select value={xColumn} onChange={(e) => handleFilterTargetColumnChange(e.target.value)}>
                    <option value="">Select column…</option>
                    {preview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </DropZone>
                {!FILTER_TYPES_NEEDING_OPTIONS.includes(chartType) && (
                  <span className="qb-muted">This filter type doesn't need to load option values.</span>
                )}
              </label>
            )}

            {isDataType && chartType !== 'TABLE' && preview && (
              <>
                {!bucketEnabled && (
                  <label>
                    Aggregate
                    <select value={aggregate} onChange={(e) => setAggregate(e.target.value as WidgetAggregate)}>
                      <option value="NONE">None — plot raw rows</option>
                      <option value="COUNT">Count of records</option>
                      <option value="SUM">Sum</option>
                      <option value="AVG">Average</option>
                      <option value="MIN">Minimum</option>
                      <option value="MAX">Maximum</option>
                    </select>
                  </label>
                )}

                {!NO_X_AXIS_TYPES.includes(chartType) && (
                  <label>
                    {chartType === 'FUNNEL' ? 'Stage column' : chartType === 'TREEMAP' ? 'Category column' : 'X-axis column'}
                    <DropZone onDropField={(name) => { setXColumn(name); setAutoSuggested(false) }}>
                      <select value={xColumn} onChange={(e) => { setXColumn(e.target.value); setAutoSuggested(false) }}>
                        <option value="">Select column…</option>
                        {preview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </DropZone>
                  </label>
                )}

                {!NO_X_AXIS_TYPES.includes(chartType) && xColumn && (
                  <div className="bucket-ranges-section form-grid-full">
                    <label className="checkbox-label">
                      <input type="checkbox" checked={bucketEnabled} onChange={(e) => { setBucketEnabled(e.target.checked); if (e.target.checked && bucketRows.length === 0) addBucketRow() }} />
                      Group "{xColumn}" into custom ranges
                    </label>
                    {bucketEnabled && (
                      <div className="bucket-ranges-list">
                        {bucketRows.map((r, i) => (
                          <div key={i} className="bucket-range-row">
                            <div className="bucket-range-row-top">
                              <input placeholder="Label" value={r.label} onChange={(e) => updateBucketRow(i, { label: e.target.value })} />
                              <button type="button" className="bucket-range-remove" title="Remove range" onClick={() => removeBucketRow(i)}>×</button>
                            </div>
                            <div className="bucket-range-bounds">
                              <input type="number" placeholder="min" value={r.min} onChange={(e) => updateBucketRow(i, { min: e.target.value })} />
                              <input type="number" placeholder="max" value={r.max} onChange={(e) => updateBucketRow(i, { max: e.target.value })} />
                            </div>
                          </div>
                        ))}
                        <button type="button" onClick={addBucketRow}>+ Add Range</button>
                        <span className="qb-muted">
                          Min is inclusive, max is exclusive — leave either blank for an open-ended range (e.g. "500000 and up").
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {bucketEnabled ? (
                  <span className="qb-muted form-grid-full">Counts records per range — no value column needed.</span>
                ) : aggregate === 'COUNT' ? (
                  <span className="qb-muted">
                    Counts rows {NO_X_AXIS_TYPES.includes(chartType) ? 'across all matching data' : 'per X-axis value'} — no value column needed.
                  </span>
                ) : (
                  <label>
                    {SINGLE_VALUE_TYPES.includes(chartType) ? 'Value column' : 'Value column(s)'}
                    <DropZone onDropField={(name) => {
                      if (SINGLE_VALUE_TYPES.includes(chartType)) setYColumns([name])
                      else setYColumns(yColumns.includes(name) ? yColumns : [...yColumns, name])
                      setAutoSuggested(false)
                    }}>
                      <select
                        multiple={!SINGLE_VALUE_TYPES.includes(chartType)}
                        value={SINGLE_VALUE_TYPES.includes(chartType) ? (yColumns[0] ?? '') : yColumns}
                        onChange={(e) => {
                          if (SINGLE_VALUE_TYPES.includes(chartType)) {
                            setYColumns(e.target.value ? [e.target.value] : [])
                          } else {
                            setYColumns(Array.from(e.target.selectedOptions).map((o) => o.value))
                          }
                          setAutoSuggested(false)
                        }}
                      >
                        {SINGLE_VALUE_TYPES.includes(chartType) ? <option value="">Select column…</option> : null}
                        {preview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </DropZone>
                  </label>
                )}
                {chartType === 'COMBO' && !bucketEnabled && aggregate !== 'COUNT' && yColumns.length > 0 && (
                  <span className="qb-muted">First column renders as bars, remaining as lines</span>
                )}
              </>
            )}

            {chartType === 'GAUGE' && (
              <label>
                Max value (optional)
                <input type="number" placeholder="auto" value={maxValue} onChange={(e) => setMaxValue(e.target.value)} />
              </label>
            )}

            {isDataType && !bucketEnabled && (
              <label>
                Row limit
                <input type="number" min={1} value={rowLimit} onChange={(e) => setRowLimit(Number(e.target.value) || 0)} />
                {rowLimit < 1 && <span className="error-text">Must be at least 1, or the widget will always show zero rows.</span>}
              </label>
            )}
            {isDataType && bucketEnabled && (
              <span className="qb-muted form-grid-full">
                Row limit doesn't apply here - every range you defined gets its own bar, however many there are.
              </span>
            )}

            {isDataType && preview && (
              <label>
                Sort by
                <DropZone onDropField={setSortColumn}>
                  <select value={sortColumn} onChange={(e) => setSortColumn(e.target.value)}>
                    <option value="">None</option>
                    {preview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </DropZone>
              </label>
            )}
            {isDataType && sortColumn && (
              <label>
                Direction
                <select value={sortDirection} onChange={(e) => setSortDirection(e.target.value as 'ASC' | 'DESC')}>
                  <option value="ASC">Ascending</option>
                  <option value="DESC">Descending</option>
                </select>
              </label>
            )}
          </div>

          {chartType === 'SHAPE' && (
            <>
              <div className="widget-editor-section">
                <span className="qb-muted">Shape</span>
                <div className="shape-kind-grid">
                  {SHAPE_KINDS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className={'insert-gallery-tile' + (kind === shapeKind ? ' selected' : '')}
                      title={SHAPE_LABELS[kind]}
                      onClick={() => setShapeKind(kind)}
                    >
                      <span className="insert-gallery-tile-icon">
                        <svg width="22" height="22" viewBox="0 0 100 100">
                          {renderShape(kind, { fill: kind === 'line' ? 'none' : '#5b9bf7', stroke: '#5b9bf7', strokeWidth: 6 })}
                        </svg>
                      </span>
                      <span className="insert-gallery-tile-label">{SHAPE_LABELS[kind]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {shapeKind !== 'line' && (
                <div className="widget-editor-section">
                  <span className="qb-muted">Fill</span>
                  <label className="qb-column-checkbox">
                    <input type="checkbox" checked={fillTransparent} onChange={(e) => setFillTransparent(e.target.checked)} />
                    No fill (transparent)
                  </label>
                  {!fillTransparent && (
                    <label>Color<input type="color" value={fillColor} onChange={(e) => setFillColor(e.target.value)} /></label>
                  )}
                </div>
              )}

              <div className="widget-editor-section">
                <span className="qb-muted">Line</span>
                <label className="qb-column-checkbox">
                  <input type="checkbox" checked={borderTransparent} onChange={(e) => setBorderTransparent(e.target.checked)} />
                  No line
                </label>
                {!borderTransparent && (
                  <div className="form-grid">
                    <label>Color<input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} /></label>
                    <label>Weight (px)<input type="number" min={1} max={20} value={borderWidth} onChange={(e) => setBorderWidth(e.target.value)} /></label>
                    <label>
                      Style
                      <select value={borderStyle} onChange={(e) => setBorderStyle(e.target.value as 'solid' | 'dashed' | 'dotted')}>
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>
            </>
          )}

          {isDataType && preview && (
            <div className="widget-editor-section">
              <span className="qb-muted">Filters — always applied to this widget's data, in addition to any dashboard filter control targeting the same column.</span>
              {filterRows.map((f, i) => (
                <div key={i} className="qb-tree-row">
                  <DropZone onDropField={(name) => updateFilterRow(i, { column: name })}>
                    <select value={f.column} onChange={(e) => updateFilterRow(i, { column: e.target.value })}>
                      <option value="">column…</option>
                      {preview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </DropZone>
                  <select value={f.operator} onChange={(e) => updateFilterRow(i, { operator: e.target.value as WidgetFilterOperator })}>
                    {WIDGET_FILTER_OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
                  </select>
                  {f.operator === 'BETWEEN' ? (
                    <span className="qb-between-inputs">
                      <input placeholder="from" value={f.value} onChange={(e) => updateFilterRow(i, { value: e.target.value })} />
                      <span className="qb-muted">and</span>
                      <input placeholder="to" value={f.value2} onChange={(e) => updateFilterRow(i, { value2: e.target.value })} />
                    </span>
                  ) : (
                    <input
                      placeholder={f.operator === 'IN' ? 'comma-separated values' : 'value'}
                      value={f.value}
                      onChange={(e) => updateFilterRow(i, { value: e.target.value })}
                    />
                  )}
                  <button className="qb-remove-btn" onClick={() => setFilterRows(filterRows.filter((_, j) => j !== i))}>Remove</button>
                </div>
              ))}
              <button className="qb-add-btn" onClick={addFilterRow}>+ Add Filter</button>
            </div>
          )}

          {isDataType && hasDataSource && preview && (
            <div className="widget-editor-section">
              <label className="qb-column-checkbox">
                <input type="checkbox" checked={blendEnabled} onChange={(e) => setBlendEnabled(e.target.checked)} />
                Blend a second data source
              </label>
              <span className="qb-muted">Left-joins a second table or saved query onto this widget's data on a shared key, before any filters/sort apply.</span>
              {blendEnabled && (
                <>
                  <div className="form-grid">
                    <label>
                      Blend source
                      <select value={blendSourceType} onChange={(e) => { setBlendSourceType(e.target.value as WidgetDataSourceType); setBlendForeignKey('') }}>
                        <option value="TABLE">Table</option>
                        <option value="SAVED_QUERY">Saved Query</option>
                      </select>
                    </label>
                    {blendSourceType === 'TABLE' ? (
                      <label>
                        Table
                        <select value={blendTableName} onChange={(e) => handleBlendTableChange(e.target.value)}>
                          <option value="">Select table…</option>
                          {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                        </select>
                      </label>
                    ) : (
                      <label>
                        Saved query
                        <select value={blendSavedQueryId ?? ''} onChange={(e) => { setBlendSavedQueryId(Number(e.target.value) || null); setBlendForeignKey('') }}>
                          <option value="">Select query…</option>
                          {savedQueries.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
                        </select>
                      </label>
                    )}
                    <label>
                      Join on (this widget's column)
                      <DropZone onDropField={setBlendKey}>
                        <select value={blendKey} onChange={(e) => setBlendKey(e.target.value)}>
                          <option value="">Select column…</option>
                          {preview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </DropZone>
                    </label>
                    {blendPreview && (
                      <label>
                        Matches (blend source's column)
                        <select value={blendForeignKey} onChange={(e) => setBlendForeignKey(e.target.value)}>
                          <option value="">Select column…</option>
                          {blendPreview.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                  {blendPreview && (
                    <span className="qb-muted">Blend source preview: {blendPreview.columns.length} columns, {blendPreview.rows.length} sample rows</span>
                  )}

                  {extraBlends.map((b, i) => (
                    <div key={i} className="form-grid extra-blend-row">
                      <label>
                        Blend source
                        <select value={b.sourceType} onChange={(e) => updateExtraBlend(i, { sourceType: e.target.value as WidgetDataSourceType, foreignKey: '' })}>
                          <option value="TABLE">Table</option>
                          <option value="SAVED_QUERY">Saved Query</option>
                        </select>
                      </label>
                      {b.sourceType === 'TABLE' ? (
                        <label>
                          Table
                          <select value={b.tableName} onChange={(e) => handleExtraBlendTableChange(i, e.target.value)}>
                            <option value="">Select table…</option>
                            {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                          </select>
                        </label>
                      ) : (
                        <label>
                          Saved query
                          <select value={b.savedQueryId ?? ''} onChange={(e) => updateExtraBlend(i, { savedQueryId: Number(e.target.value) || null, foreignKey: '' })}>
                            <option value="">Select query…</option>
                            {savedQueries.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
                          </select>
                        </label>
                      )}
                      <label>
                        Join on (already-included column)
                        <select value={b.key} onChange={(e) => updateExtraBlend(i, { key: e.target.value })}>
                          <option value="">Select column…</option>
                          {dataFieldGroups.flatMap((g) => g.columns).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                        </select>
                      </label>
                      <label>
                        Matches (this source's column)
                        <select value={b.foreignKey} onChange={(e) => updateExtraBlend(i, { foreignKey: e.target.value })}>
                          <option value="">Select column…</option>
                          {b.columnsInfo.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                        </select>
                      </label>
                      <button type="button" className="qb-remove-btn" onClick={() => removeExtraBlend(i)}>Remove this blend</button>
                    </div>
                  ))}

                  {additionalRelatedSuggestions.length > 0 && (
                    <div className="related-table-suggestions">
                      <span className="qb-muted">Connected via ER diagram — blend in another source:</span>
                      <div className="related-table-chips">
                        {additionalRelatedSuggestions.map((rt) => (
                          <button key={rt} type="button" className="related-table-chip" onClick={() => handleQuickAddExtraBlend(rt)}>+ {rt}</button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button type="button" className="qb-add-btn" onClick={addExtraBlend}>+ Add another data source</button>
                </>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'style' && hasStyleTab && (
        <div className="form-grid">
          {isDataType && (
            <>
              <label className="qb-column-checkbox">
                <input type="checkbox" checked={useThemeSeriesColor} onChange={(e) => setUseThemeSeriesColor(e.target.checked)} />
                Use dashboard theme's series colors
              </label>
              {!useThemeSeriesColor && (
                <label>
                  Primary color
                  <input type="color" value={styleColor} onChange={(e) => setStyleColor(e.target.value)} />
                </label>
              )}
              <label className="qb-column-checkbox">
                <input type="checkbox" checked={showLegend} onChange={(e) => setShowLegend(e.target.checked)} />
                Show legend
              </label>
              <label className="qb-column-checkbox">
                <input type="checkbox" checked={showGridlines} onChange={(e) => setShowGridlines(e.target.checked)} />
                Show gridlines
              </label>
              <label className="qb-column-checkbox">
                <input type="checkbox" checked={showDataLabels} onChange={(e) => setShowDataLabels(e.target.checked)} />
                Show data labels
              </label>
              <label>
                Decimal places
                <input type="number" min="0" max="10" value={decimals} onChange={(e) => setDecimals(e.target.value)} />
              </label>
              {CARTESIAN_CHART_TYPES.includes(chartType) && (
                <>
                  <label>
                    X-axis title
                    <input placeholder={xColumn || 'defaults to the column name'} value={xAxisLabel} onChange={(e) => setXAxisLabel(e.target.value)} />
                  </label>
                  <label>
                    Y-axis title
                    <input placeholder="defaults to the value column name" value={yAxisLabel} onChange={(e) => setYAxisLabel(e.target.value)} />
                  </label>
                </>
              )}
              {STACKABLE_CHART_TYPES.includes(chartType) && (
                <label>
                  Stacking
                  <select value={stacking} onChange={(e) => setStacking(e.target.value as typeof stacking)}>
                    <option value="none">None — side by side</option>
                    <option value="stacked">Stacked</option>
                    <option value="percent">100% stacked</option>
                  </select>
                </label>
              )}
              {ORIENTABLE_CHART_TYPES.includes(chartType) && (
                <label>
                  Orientation
                  <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)}>
                    <option value="vertical">Vertical (columns)</option>
                    <option value="horizontal">Horizontal (bars)</option>
                  </select>
                </label>
              )}
              {CURVE_CHART_TYPES.includes(chartType) && (
                <label>
                  Line shape
                  <select value={curveType} onChange={(e) => setCurveType(e.target.value as typeof curveType)}>
                    <option value="linear">Straight</option>
                    <option value="smooth">Smooth</option>
                    <option value="stepped">Stepped</option>
                  </select>
                </label>
              )}
              {chartType === 'KPI' && (
                <>
                  <label className="qb-column-checkbox">
                    <input type="checkbox" checked={compactNumbers} onChange={(e) => setCompactNumbers(e.target.checked)} />
                    Compact numbers (1.2K, 3.4M)
                  </label>
                  <label className="form-grid-full">
                    Custom text (optional)
                    <input
                      placeholder='e.g. "Total: {value} users" — leave blank to just show the value'
                      value={customTextTemplate}
                      onChange={(e) => setCustomTextTemplate(e.target.value)}
                    />
                  </label>
                </>
              )}
            </>
          )}

          <label>
            Font size (px)
            <input type="number" min="8" max="36" value={fontSize} onChange={(e) => setFontSize(e.target.value)} />
          </label>

          <div className="widget-editor-section">
            <span className="qb-muted">Widget background &amp; text</span>
            <label className="qb-column-checkbox">
              <input type="checkbox" checked={useThemeWidgetColors} onChange={(e) => setUseThemeWidgetColors(e.target.checked)} />
              Use dashboard theme colors
            </label>
            {!useThemeWidgetColors && (
              <div className="form-grid">
                <label>Background<input type="color" value={widgetBgColor} onChange={(e) => setWidgetBgColor(e.target.value)} /></label>
                <label>Text<input type="color" value={widgetFontColor} onChange={(e) => setWidgetFontColor(e.target.value)} /></label>
              </div>
            )}
          </div>
        </div>
      )}

      {preview && !isContentType && (
        <div className="widget-editor-preview">
          <span className="qb-muted">Preview: {preview.columns.length} columns, {preview.rows.length} sample rows</span>
        </div>
      )}

      {error && <div className="error-text">{error}</div>}

      <div className="form-actions">
        <button onClick={handleSave} disabled={!canSave || saving}>{saving ? 'Applying…' : 'Apply'}</button>
        {onDelete && <button className="qb-saved-delete" onClick={onDelete}>Delete</button>}
      </div>
    </div>
    {!isContentType && (
      <DataFieldsPanel
        groups={dataFieldGroups}
        selectable={isDataType}
        selectedNames={selectedFieldNames}
        onToggle={toggleFieldSelection}
        hint={isDataType ? fieldSelectionHint : undefined}
      />
    )}
    </div>
  )
}
