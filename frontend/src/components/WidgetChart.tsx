import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Funnel,
  FunnelChart,
  Legend,
  Line,
  LineChart,
  LabelList,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReactNode } from 'react'
import type { ChartType, SqlExecutionResult, WidgetStyle } from '../api/types'
import ResultsGrid from './ResultsGrid'

// Exported so the Theme panel's "Series colors" editor and the built-in palette presets can default to
// exactly what an unthemed dashboard already shows, instead of duplicating this list.
export const SERIES_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']
// These reference the same --widget-bg/--widget-fg/etc. CSS custom properties WidgetContent's card chrome
// uses (set once per dashboard from the theme's "Widget background" pick - see themeVars in
// DashboardDetailPage.tsx/PublicDashboardPage.tsx). Recharts renders these as literal SVG presentation
// attributes rather than a stylesheet rule, but modern browsers still resolve var() there, so a chart's
// axis/grid/tooltip/label colors flip to match a light widget background exactly like the card text does,
// with no prop-drilling needed - they just inherit the custom property through the DOM like any other.
const AXIS_COLOR = 'var(--widget-muted, #9aa4b2)'
const GRID_COLOR = 'var(--widget-grid, #2b2b2b)'
const LABEL_COLOR = 'var(--widget-fg, #e4e6eb)'
const TOOLTIP_STYLE = { background: 'var(--widget-bg, #1a1d24)', border: '1px solid var(--widget-border, #333844)', color: 'var(--widget-fg, #e5e7eb)' }
// The translucent rectangle Recharts paints behind a bar/point while hovering - defaults to a fixed mid-gray
// that reads fine against this app's original dark theme but goes invisible or muddy once the widget
// background itself is customizable (see getContrastHoverColor).
const HOVER_FILL = 'var(--widget-hover, rgba(255, 255, 255, 0.06))'
// Recharts' own default stroke between Pie/Donut slices is a hardcoded white, which stands out as a harsh
// ring against anything but the original dark background - matching it to the widget's own background
// makes slices look cleanly separated instead, exactly like Treemap's stroke already does above.
const SLICE_OUTLINE = 'var(--widget-bg, #161920)'

function toObjectRows(result: SqlExecutionResult): Record<string, unknown>[] {
  return result.rows.map((row) => {
    const obj: Record<string, unknown> = {}
    result.columns.forEach((c, i) => { obj[c] = row[i] })
    return obj
  })
}

function formatNumber(value: unknown, decimals: number): string {
  if (typeof value === 'number') return value.toFixed(decimals)
  const n = Number(value)
  return Number.isFinite(n) && value !== null && value !== '' ? n.toFixed(decimals) : String(value ?? '—')
}

/** "1.2K" / "3.4M" style formatting for Scorecard's "Compact Numbers" variant. */
function formatCompact(value: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

/** "record_count" is WidgetDataService's internal alias for a COUNT aggregate (see WidgetEditor.tsx), not
 * a real column a user picked - showing it raw in a chart's Legend/Tooltip (which otherwise fall back to
 * the series' dataKey) is just noise, unlike a genuine SUM/AVG/MIN/MAX of an actual column name. */
function seriesLabel(column: string): string {
  return column === 'record_count' ? 'Count' : column
}

/** 100%-stacked Bar/Area needs each row's series values replaced with their share of that row's own total
 * (0-100) rather than their raw values - Recharts has no built-in percent-stack mode, only absolute stackId. */
function toPercentRows(rows: Record<string, unknown>[], yColumns: string[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const total = yColumns.reduce((sum, y) => sum + (Number(row[y]) || 0), 0)
    if (total === 0) return row
    const next = { ...row }
    yColumns.forEach((y) => { next[y] = ((Number(row[y]) || 0) / total) * 100 })
    return next
  })
}

export default function WidgetChart({
  chartType,
  xColumn,
  yColumns,
  maxValue,
  data,
  style,
  seriesColors,
  tablePager,
  tableOffset,
}: {
  chartType: ChartType
  xColumn: string | null
  yColumns: string[]
  maxValue?: number | null
  data: SqlExecutionResult
  style?: WidgetStyle | null
  /** The dashboard theme's (or a palette preset's) data-series rotation - falls back to SERIES_COLORS when
   * the dashboard hasn't picked one. */
  seriesColors?: string[]
  /** TABLE-only: rendered inline in ResultsGrid's own summary row instead of as a separate block below it. */
  tablePager?: ReactNode
  /** TABLE-only: how many rows precede this page, so the "#" column counts continuously across pages
   * instead of restarting at 1 every time. */
  tableOffset?: number
}) {
  const decimals = style?.decimals ?? 2
  const legendOn = style?.showLegend !== false
  const gridOn = style?.showGridlines !== false
  // Defaults on, like legendOn/gridOn above - matches Pie's own always-on default label so every chart
  // type shows data labels out of the box, with "Show data labels" in the Style tab as an opt-out.
  const labelsOn = style?.showDataLabels !== false
  const basePalette = seriesColors && seriesColors.length > 0 ? seriesColors : SERIES_COLORS
  const colors = style?.color ? [style.color, ...basePalette.filter((c) => c !== style.color)] : basePalette
  const valueFormatter = (v: unknown) => formatNumber(v, decimals)
  // Recharts renders axis ticks as literal SVG font-size attributes rather than inheriting CSS, so the
  // widget's own font size (Style tab) has to be threaded through explicitly here to affect them at all.
  const tickFontSize = style?.fontSize || 12
  const radialTickFontSize = style?.fontSize ? style.fontSize - 1 : 11
  // Custom axis titles (Style tab) - undefined (not an empty label object) when unset, so Recharts falls
  // back to rendering no title at all rather than an empty one.
  const xAxisLabelValue = style?.xAxisLabel?.trim() || undefined
  const yAxisLabelValue = style?.yAxisLabel?.trim() || undefined
  const xAxisLabelProps = xAxisLabelValue ? { value: xAxisLabelValue, position: 'insideBottom' as const, offset: -5, fill: AXIS_COLOR } : undefined
  const yAxisLabelProps = yAxisLabelValue ? { value: yAxisLabelValue, angle: -90, position: 'insideLeft' as const, fill: AXIS_COLOR } : undefined

  if (chartType === 'TABLE') {
    // yColumns doubles as the user's chosen subset of columns to display for TABLE widgets (checked in
    // the Data panel) - empty means no selection was made, so fall back to showing everything the query returns.
    // `truncated` is repurposed by the backend as "another page exists" for paged TABLE fetches - WidgetCard's
    // own Prev/Next pager (passed in as tablePager) already conveys that, so it's suppressed here to avoid
    // a redundant/confusing banner.
    const indexes = yColumns.length > 0 ? yColumns.map((c) => data.columns.indexOf(c)).filter((i) => i !== -1) : null
    const paged = {
      ...data,
      columns: indexes ? indexes.map((i) => data.columns[i]) : data.columns,
      rows: indexes ? data.rows.map((row) => indexes.map((i) => row[i])) : data.rows,
      truncated: false,
    }
    return <ResultsGrid result={paged} footer={tablePager} rowOffset={tableOffset} />
  }

  if (chartType === 'KPI') {
    const valueColumn = yColumns[0] ?? data.columns[0]
    const value = data.rows[0]?.[data.columns.indexOf(valueColumn)]
    const formatted = value === null || value === undefined ? '—'
      : typeof value === 'number' ? (style?.compactNumbers ? formatCompact(value) : formatNumber(value, decimals))
      : String(value)
    const template = style?.customTextTemplate?.trim()
    const display = template ? template.replace('{value}', formatted) : formatted
    // "record_count" is WidgetDataService's internal alias for a COUNT aggregate (see WidgetEditor.tsx),
    // not a real column a user picked - showing it as the KPI's caption is just noise, unlike a genuine
    // SUM/AVG/MIN/MAX of an actual column name, which is worth labeling.
    const showLabel = valueColumn !== 'record_count'
    return (
      <div className="kpi-card">
        <div className="kpi-value" style={style?.color ? { color: style.color } : undefined}>{display}</div>
        {showLabel && <div className="kpi-label">{valueColumn}</div>}
      </div>
    )
  }

  if (chartType === 'GAUGE') {
    const valueColumn = yColumns[0] ?? data.columns[0]
    const raw = data.rows[0]?.[data.columns.indexOf(valueColumn)]
    const value = typeof raw === 'number' ? raw : Number(raw) || 0
    const scale = maxValue && maxValue > 0 ? maxValue : Math.max(value * 1.25, 1)
    const gaugeColor = style?.color ?? basePalette[0]
    const gaugeData = [{ name: valueColumn, value, fill: gaugeColor }]
    return (
      <div className="gauge-card">
        <ResponsiveContainer width="100%" height={220}>
          <RadialBarChart
            data={gaugeData}
            innerRadius="70%"
            outerRadius="100%"
            startAngle={180}
            endAngle={0}
          >
            <PolarAngleAxis type="number" domain={[0, scale]} angleAxisId={0} tick={false} />
            <RadialBar angleAxisId={0} background dataKey="value" cornerRadius={8} isAnimationActive={false} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="kpi-value gauge-value" style={{ color: gaugeColor }}>{formatNumber(value, decimals)}</div>
        <div className="kpi-label">{seriesLabel(valueColumn)} / {formatNumber(scale, decimals)}</div>
      </div>
    )
  }

  const rows = toObjectRows(data)

  if (chartType === 'BAR') {
    const horizontal = style?.orientation === 'horizontal'
    const isPercent = style?.stacking === 'percent'
    const stackId = style?.stacking && style.stacking !== 'none' ? 'stack' : undefined
    const barRows = isPercent ? toPercentRows(rows, yColumns) : rows
    const barValueFormatter = isPercent ? (v: unknown) => `${formatNumber(v, decimals)}%` : valueFormatter
    return (
      <ResponsiveContainer width="100%" height={280}>
        {/* Recharts names layouts after the *category* axis's direction, not the bars' - "vertical" here
         * means the category axis runs vertically (down the Y axis), which is what actually draws
         * horizontal bars. */}
        <ComposedChart data={barRows} layout={horizontal ? 'vertical' : 'horizontal'}>
          {gridOn && <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />}
          {horizontal ? (
            <>
              <XAxis type="number" stroke={AXIS_COLOR} fontSize={tickFontSize} tickFormatter={barValueFormatter} label={yAxisLabelProps} />
              <YAxis type="category" dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} width={100} label={xAxisLabelProps} />
            </>
          ) : (
            <>
              <XAxis dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} label={xAxisLabelProps} />
              <YAxis stroke={AXIS_COLOR} fontSize={tickFontSize} tickFormatter={barValueFormatter} label={yAxisLabelProps} />
            </>
          )}
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: HOVER_FILL }} formatter={barValueFormatter} />
          {legendOn && <Legend />}
          {yColumns.map((y, i) => (
            <Bar key={y} name={seriesLabel(y)} dataKey={y} stackId={stackId} fill={colors[i % colors.length]} isAnimationActive={false}>
              {labelsOn && <LabelList dataKey={y} position={horizontal ? 'right' : 'top'} formatter={barValueFormatter} fill={LABEL_COLOR} />}
            </Bar>
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'LINE') {
    // Recharts' own type names don't match the Style tab's - "linear" draws straight segments, "monotone"
    // is what Recharts calls a smoothed curve, "step" draws stepped right-angle segments. Unset/no style
    // keeps the original default (smooth) so existing widgets saved before this option existed don't change.
    const lineType = style?.curveType === 'stepped' ? 'step' : style?.curveType === 'linear' ? 'linear' : 'monotone'
    return (
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={rows}>
          {gridOn && <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />}
          <XAxis dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} label={xAxisLabelProps} />
          <YAxis stroke={AXIS_COLOR} fontSize={tickFontSize} tickFormatter={valueFormatter} label={yAxisLabelProps} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: AXIS_COLOR }} formatter={valueFormatter} />
          {legendOn && <Legend />}
          {yColumns.map((y, i) => (
            <Line key={y} name={seriesLabel(y)} type={lineType} dataKey={y} stroke={colors[i % colors.length]} dot={false} isAnimationActive={false}>
              {labelsOn && <LabelList dataKey={y} position="top" formatter={valueFormatter} fill={LABEL_COLOR} />}
            </Line>
          ))}
        </LineChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'AREA') {
    const isPercent = style?.stacking === 'percent'
    const stackId = style?.stacking && style.stacking !== 'none' ? 'stack' : undefined
    const areaRows = isPercent ? toPercentRows(rows, yColumns) : rows
    const areaValueFormatter = isPercent ? (v: unknown) => `${formatNumber(v, decimals)}%` : valueFormatter
    return (
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={areaRows}>
          {gridOn && <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />}
          <XAxis dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} label={xAxisLabelProps} />
          <YAxis stroke={AXIS_COLOR} fontSize={tickFontSize} tickFormatter={areaValueFormatter} label={yAxisLabelProps} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: AXIS_COLOR }} formatter={areaValueFormatter} />
          {legendOn && <Legend />}
          {yColumns.map((y, i) => (
            <Area key={y} name={seriesLabel(y)} type="monotone" dataKey={y} stackId={stackId} stroke={colors[i % colors.length]}
                  fill={colors[i % colors.length]} fillOpacity={0.3} isAnimationActive={false}>
              {labelsOn && <LabelList dataKey={y} position="top" formatter={areaValueFormatter} fill={LABEL_COLOR} />}
            </Area>
          ))}
        </AreaChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'COMBO') {
    const [barColumn, ...lineColumns] = yColumns
    return (
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={rows}>
          {gridOn && <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />}
          <XAxis dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} label={xAxisLabelProps} />
          <YAxis stroke={AXIS_COLOR} fontSize={tickFontSize} tickFormatter={valueFormatter} label={yAxisLabelProps} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: HOVER_FILL }} formatter={valueFormatter} />
          {legendOn && <Legend />}
          {barColumn && (
            <Bar name={seriesLabel(barColumn)} dataKey={barColumn} fill={colors[0]} isAnimationActive={false}>
              {labelsOn && <LabelList dataKey={barColumn} position="top" formatter={valueFormatter} fill={LABEL_COLOR} />}
            </Bar>
          )}
          {lineColumns.map((y, i) => (
            <Line key={y} name={seriesLabel(y)} type="monotone" dataKey={y} stroke={colors[(i + 1) % colors.length]} dot={false} isAnimationActive={false}>
              {labelsOn && <LabelList dataKey={y} position="top" formatter={valueFormatter} fill={LABEL_COLOR} />}
            </Line>
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'SCATTER') {
    return (
      <ResponsiveContainer width="100%" height={280}>
        <ScatterChart>
          {gridOn && <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />}
          <XAxis dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} label={xAxisLabelProps} />
          <YAxis stroke={AXIS_COLOR} fontSize={tickFontSize} tickFormatter={valueFormatter} label={yAxisLabelProps} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ strokeDasharray: '3 3', stroke: AXIS_COLOR }} formatter={valueFormatter} />
          {legendOn && <Legend />}
          {yColumns.map((y, i) => (
            <Scatter key={y} name={seriesLabel(y)} data={rows} dataKey={y} fill={colors[i % colors.length]} isAnimationActive={false} />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'RADAR') {
    return (
      <ResponsiveContainer width="100%" height={280}>
        <RadarChart data={rows}>
          {gridOn && <PolarGrid stroke={GRID_COLOR} />}
          <PolarAngleAxis dataKey={xColumn ?? undefined} stroke={AXIS_COLOR} fontSize={tickFontSize} />
          <PolarRadiusAxis stroke={AXIS_COLOR} fontSize={radialTickFontSize} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={valueFormatter} />
          {legendOn && <Legend />}
          {yColumns.map((y, i) => (
            <Radar key={y} name={seriesLabel(y)} dataKey={y} stroke={colors[i % colors.length]}
                   fill={colors[i % colors.length]} fillOpacity={0.35} isAnimationActive={false} />
          ))}
        </RadarChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'FUNNEL') {
    const valueColumn = yColumns[0]
    const funnelData = rows.map((r, i) => ({ ...r, fill: colors[i % colors.length] }))
    return (
      <ResponsiveContainer width="100%" height={280}>
        <FunnelChart>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={valueFormatter} />
          <Funnel dataKey={valueColumn} data={funnelData} nameKey={xColumn ?? undefined} isAnimationActive={false}>
            <LabelList position="right" dataKey={xColumn ?? undefined} fill={LABEL_COLOR} stroke="none" />
            {labelsOn && <LabelList position="center" dataKey={valueColumn} formatter={valueFormatter} fill="#fff" stroke="none" />}
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'TREEMAP') {
    const valueColumn = yColumns[0]
    const treeData = rows.map((r, i) => ({
      name: xColumn ? String(r[xColumn]) : `#${i + 1}`,
      size: Number(r[valueColumn]) || 0,
      fill: colors[i % colors.length],
    }))
    return (
      <ResponsiveContainer width="100%" height={280}>
        <Treemap data={treeData} dataKey="size" nameKey="name" stroke="var(--widget-bg, #0f1115)" isAnimationActive={false}>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={valueFormatter} />
        </Treemap>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'PIE' || chartType === 'DONUT') {
    const valueColumn = yColumns[0]
    return (
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={rows}
            dataKey={valueColumn}
            nameKey={xColumn ?? undefined}
            innerRadius={chartType === 'DONUT' ? 60 : 0}
            outerRadius={100}
            label={labelsOn ? ({ value }) => valueFormatter(value) : false}
            isAnimationActive={false}
          >
            {rows.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} stroke={SLICE_OUTLINE} />)}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={valueFormatter} />
          {legendOn && <Legend />}
        </PieChart>
      </ResponsiveContainer>
    )
  }

  return <ResultsGrid result={data} />
}
