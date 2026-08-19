import { useState } from 'react'
import type { ChartType } from '../api/types'
import { CHART_TYPE_ICONS } from './chartIcons'
import { CHART_TYPE_LABELS, CHART_VARIANT_CATEGORIES } from './widgetTypes'
import type { ChartVariant } from './widgetTypes'
import VariantGallery from './VariantGallery'

/** Looker-Studio-style "Chart types" section inside the properties panel: collapsed it shows just the
 * current selection + a count badge, expanded it shows every variant as an icon+label tile grouped by
 * category - lets you change an existing widget's type (or switch e.g. Bar to Stacked Bar) visually
 * instead of hunting through a plain <select>. */
export default function ChartTypePicker({ value, onChange }: { value: ChartType; onChange: (variant: ChartVariant) => void }) {
  const [expanded, setExpanded] = useState(false)
  const CurrentIcon = CHART_TYPE_ICONS[value]
  const count = CHART_VARIANT_CATEGORIES.reduce((n, c) => n + c.variants.length, 0)

  return (
    <div className="chart-type-picker">
      <button type="button" className="chart-type-picker-header" onClick={() => setExpanded((e) => !e)}>
        <span className="chart-type-picker-title">Chart types</span>
        <span className="chart-type-picker-count">{count}</span>
        <span className="chart-type-picker-caret">{expanded ? '▲' : '▼'}</span>
      </button>

      {!expanded && (
        <div className="chart-type-picker-current" onClick={() => setExpanded(true)}>
          <span className="insert-gallery-tile-icon"><CurrentIcon /></span>
          <span>{CHART_TYPE_LABELS[value]}</span>
        </div>
      )}

      {expanded && (
        <VariantGallery categories={CHART_VARIANT_CATEGORIES} onSelect={(v) => { onChange(v); setExpanded(false) }} />
      )}
    </div>
  )
}
