import type { ChartVariant } from './widgetTypes'
import { CHART_TYPE_ICONS, VARIANT_ICONS } from './chartIcons'

/** Grouped grid of chart-variant tiles (icon + label), one row per category - shared by ChartTypePicker
 * (change an existing widget's type/variant) and RibbonToolbar (insert a new one). Tiles within the same
 * category reuse their base ChartType's icon (Bar's six variants all show the same bar glyph) since the
 * label text is what actually distinguishes them, matching how Looker Studio's own gallery reads. */
export default function VariantGallery({
  categories,
  onSelect,
  selectedId,
}: {
  categories: { label: string; variants: ChartVariant[] }[]
  onSelect: (variant: ChartVariant) => void
  selectedId?: string
}) {
  return (
    <div className="chart-type-picker-body">
      {categories.map((cat) => (
        <div key={cat.label} className="chart-type-picker-category">
          <div className="chart-type-picker-category-title">{cat.label}</div>
          <div className="chart-type-picker-grid">
            {cat.variants.map((v) => {
              const Icon = VARIANT_ICONS[v.id] ?? CHART_TYPE_ICONS[v.chartType]
              return (
                <button
                  key={v.id}
                  type="button"
                  className={'insert-gallery-tile' + (v.id === selectedId ? ' selected' : '')}
                  title={v.label}
                  onClick={() => onSelect(v)}
                >
                  <span className="insert-gallery-tile-icon"><Icon /></span>
                  <span className="insert-gallery-tile-label">{v.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
