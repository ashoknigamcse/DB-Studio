import { CHART_VARIANT_CATEGORIES } from './widgetTypes'
import type { ChartVariant } from './widgetTypes'
import { CHART_TYPE_ICONS, VARIANT_ICONS } from './chartIcons'
import type { RibbonItem, RibbonTabDef } from './Ribbon'

const CHART_CATEGORY_LABELS = new Set([
  'Table', 'Scorecard', 'Time Series', 'Bar', 'Line', 'Area', 'Pie', 'Scatter', 'Radar', 'Funnel', 'Treemap', 'Gauge',
])

function toRibbonItems(variants: ChartVariant[], onSelect: (variant: ChartVariant) => void): RibbonItem[] {
  return variants.map((v) => {
    const Icon = VARIANT_ICONS[v.id] ?? CHART_TYPE_ICONS[v.chartType]
    return { id: v.id, label: v.label, icon: <Icon />, onClick: () => onSelect(v) }
  })
}

/** Builds the "Charts" / "Controls" / "Shapes" ribbon tabs - every insertable chart/control/shape variant
 * as its own tile, grouped by category within the Charts tab (Table, Scorecard, Bar, Line, ...), matching
 * Looker Studio's insert gallery but laid out as MS-Office-style ribbon groups instead of a dropdown. */
export function buildChartRibbonTabs(onSelect: (variant: ChartVariant) => void): RibbonTabDef[] {
  const chartGroups = CHART_VARIANT_CATEGORIES
    .filter((c) => CHART_CATEGORY_LABELS.has(c.label))
    .map((c) => ({ title: c.label, items: toRibbonItems(c.variants, onSelect) }))

  const controls = CHART_VARIANT_CATEGORIES.find((c) => c.label === 'Controls')
  const content = CHART_VARIANT_CATEGORIES.find((c) => c.label === 'Content')

  return [
    { id: 'charts', label: 'Charts', groups: chartGroups },
    { id: 'controls', label: 'Controls', groups: controls ? [{ title: 'Filter Controls', items: toRibbonItems(controls.variants, onSelect) }] : [] },
    { id: 'shapes', label: 'Shapes', groups: content ? [{ title: 'Content', items: toRibbonItems(content.variants, onSelect) }] : [] },
  ]
}
