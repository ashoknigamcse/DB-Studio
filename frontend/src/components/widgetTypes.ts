import type { ChartType, WidgetStyle } from '../api/types'

export const DATA_CHART_TYPES: ChartType[] = [
  'BAR', 'LINE', 'AREA', 'PIE', 'DONUT', 'SCATTER', 'COMBO', 'RADAR', 'FUNNEL', 'TREEMAP', 'GAUGE', 'TABLE', 'KPI',
]
export const CONTENT_CHART_TYPES: ChartType[] = ['LABEL', 'IMAGE', 'URL_EMBED', 'SHAPE']
export const FILTER_CHART_TYPES: ChartType[] = [
  'FILTER_DROPDOWN', 'FILTER_CHECKLIST', 'FILTER_INPUT', 'FILTER_RANGE', 'FILTER_DATE_RANGE',
]

/** Chart types whose data shape is one category + one value - same picker as PIE, no multi-series. */
export const SINGLE_VALUE_TYPES: ChartType[] = ['KPI', 'PIE', 'DONUT', 'GAUGE', 'FUNNEL', 'TREEMAP']
/** Chart types with no x-axis/category at all - just a value. */
export const NO_X_AXIS_TYPES: ChartType[] = ['KPI', 'GAUGE']
/** Filter types that need a live data source to populate their option list. */
export const FILTER_TYPES_NEEDING_OPTIONS: ChartType[] = ['FILTER_DROPDOWN', 'FILTER_CHECKLIST']
/** Freshly-inserted widgets of these types default Aggregate to COUNT instead of NONE - plotting a
 * category's raw row values (the NONE default) is almost never what's wanted for these, unlike e.g. a
 * LINE chart of a value over time which is often already meaningful per-row. */
export const COUNT_DEFAULT_TYPES: ChartType[] = ['PIE', 'DONUT', 'BAR']

/** Human-friendly names shown in the Insert toolbar and widget type picker - matches Looker Studio's naming. */
export const CHART_TYPE_LABELS: Record<ChartType, string> = {
  BAR: 'Bar chart',
  LINE: 'Line chart',
  AREA: 'Area chart',
  PIE: 'Pie chart',
  DONUT: 'Donut chart',
  SCATTER: 'Scatter chart',
  COMBO: 'Combo chart',
  RADAR: 'Radar chart',
  FUNNEL: 'Funnel chart',
  TREEMAP: 'Treemap',
  GAUGE: 'Gauge',
  TABLE: 'Table',
  KPI: 'Scorecard',
  LABEL: 'Text',
  IMAGE: 'Image',
  URL_EMBED: 'URL embed',
  SHAPE: 'Shape',
  FILTER_DROPDOWN: 'Drop-down list',
  FILTER_CHECKLIST: 'Checklist',
  FILTER_INPUT: 'Input box',
  FILTER_RANGE: 'Slider',
  FILTER_DATE_RANGE: 'Date range control',
}

/** One concrete, insertable "look" for a chart - most chart types have exactly one, but several (Bar,
 * Line, Area, Scorecard/KPI) offer multiple named presets that all share the same underlying ChartType and
 * differ only in `presetStyle`/`presetContent` (stacking, orientation, curve shape, number formatting, ...).
 * Matches Looker Studio's chart-type gallery, where e.g. "Bar" expands into six distinct tiles rather than
 * being a single generic chart the user configures afterward. */
export interface ChartVariant {
  /** Stable key for the tile - not persisted, just used as this catalog's own identity/selection key. */
  id: string
  chartType: ChartType
  label: string
  presetStyle?: Partial<WidgetStyle>
}

function variant(id: string, chartType: ChartType, label: string, presetStyle?: Partial<WidgetStyle>): ChartVariant {
  return { id, chartType, label, presetStyle }
}

/** Groups every selectable widget variant under a category header, matching Looker Studio's "Chart types"
 * gallery layout (Table / Scorecard / Bar / Line / ... each as its own labelled row of icon tiles). */
export const CHART_VARIANT_CATEGORIES: { label: string; variants: ChartVariant[] }[] = [
  { label: 'Table', variants: [variant('table', 'TABLE', 'Standard Table')] },
  { label: 'Scorecard', variants: [
      variant('kpi', 'KPI', 'Standard Scorecard'),
      variant('kpi-compact', 'KPI', 'Compact Numbers', { compactNumbers: true }),
      variant('kpi-custom-text', 'KPI', 'Custom Text', { customTextTemplate: '{value}' }),
  ] },
  { label: 'Time Series', variants: [
      variant('time-series-standard', 'LINE', 'Standard Time Series', { curveType: 'linear', isTimeSeries: true }),
      variant('time-series-smooth', 'LINE', 'Smooth Time Series', { curveType: 'smooth', isTimeSeries: true }),
      variant('time-series-stepped', 'LINE', 'Stepped Time Series', { curveType: 'stepped', isTimeSeries: true }),
  ] },
  { label: 'Bar', variants: [
      variant('bar-standard', 'BAR', 'Bar / Column Chart', { stacking: 'none', orientation: 'vertical' }),
      variant('bar-stacked', 'BAR', 'Stacked Bar Chart', { stacking: 'stacked', orientation: 'vertical' }),
      variant('bar-percent', 'BAR', '100% Stacked Bar Chart', { stacking: 'percent', orientation: 'vertical' }),
      variant('bar-horizontal', 'BAR', 'Horizontal Bar Chart', { stacking: 'none', orientation: 'horizontal' }),
      variant('bar-horizontal-stacked', 'BAR', 'Horizontal Stacked Bar Chart', { stacking: 'stacked', orientation: 'horizontal' }),
      variant('bar-horizontal-percent', 'BAR', 'Horizontal 100% Stacked Bar Chart', { stacking: 'percent', orientation: 'horizontal' }),
  ] },
  { label: 'Line', variants: [
      variant('line-standard', 'LINE', 'Standard Line Chart', { curveType: 'linear' }),
      variant('line-smooth', 'LINE', 'Smooth Line Chart', { curveType: 'smooth' }),
      variant('line-stepped', 'LINE', 'Stepped Line Chart', { curveType: 'stepped' }),
      variant('line-combo', 'COMBO', 'Multi-Line / Combo Chart'),
  ] },
  { label: 'Area', variants: [
      variant('area-standard', 'AREA', 'Standard Area Chart', { stacking: 'none' }),
      variant('area-stacked', 'AREA', 'Stacked Area Chart', { stacking: 'stacked' }),
      variant('area-percent', 'AREA', '100% Stacked Area Chart', { stacking: 'percent' }),
  ] },
  { label: 'Pie', variants: [
      variant('pie', 'PIE', 'Pie Chart'),
      variant('donut', 'DONUT', 'Donut Chart'),
  ] },
  { label: 'Scatter', variants: [variant('scatter', 'SCATTER', 'Scatter Plot')] },
  { label: 'Radar', variants: [variant('radar', 'RADAR', 'Radar chart')] },
  { label: 'Funnel', variants: [variant('funnel', 'FUNNEL', 'Funnel chart')] },
  { label: 'Treemap', variants: [variant('treemap', 'TREEMAP', 'Treemap')] },
  { label: 'Gauge', variants: [variant('gauge', 'GAUGE', 'Gauge')] },
  { label: 'Content', variants: [
      variant('label', 'LABEL', 'Text'),
      variant('image', 'IMAGE', 'Image'),
      variant('url-embed', 'URL_EMBED', 'URL embed'),
      variant('shape', 'SHAPE', 'Shape'),
  ] },
  { label: 'Controls', variants: [
      variant('filter-dropdown', 'FILTER_DROPDOWN', 'Drop-down list'),
      variant('filter-checklist', 'FILTER_CHECKLIST', 'Checklist'),
      variant('filter-input', 'FILTER_INPUT', 'Input box'),
      variant('filter-range', 'FILTER_RANGE', 'Slider'),
      variant('filter-date-range', 'FILTER_DATE_RANGE', 'Date range control'),
  ] },
]

/** Just the chart/control/content variants (excludes Content/Controls categories) - what the Insert
 * toolbar's "Charts" section and the docked panel's "Chart types" picker both show. */
export const DATA_CHART_VARIANT_CATEGORIES = CHART_VARIANT_CATEGORIES.filter(
  (c) => c.label !== 'Content' && c.label !== 'Controls'
)

/** Default `content` payload for static content types when freshly inserted, before the user edits it. */
export function defaultContentFor(chartType: ChartType): Record<string, unknown> | null {
  switch (chartType) {
    case 'LABEL':
      return { text: 'New text', fontSize: 18, fontWeight: 'normal', align: 'left' }
    case 'IMAGE':
      return { url: '', fit: 'contain' }
    case 'URL_EMBED':
      return { url: '' }
    case 'SHAPE':
      return { shape: 'rectangle', fillColor: '#4f8df5', fillTransparent: false, borderColor: '#2563eb', borderTransparent: false, borderWidth: 2, borderStyle: 'solid' }
    default:
      return null
  }
}
