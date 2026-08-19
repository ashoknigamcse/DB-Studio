import { CHART_VARIANT_CATEGORIES } from './widgetTypes'
import { CHART_TYPE_ICONS, VARIANT_ICONS } from './chartIcons'

/** Landing-page grid of every chart/control variant the dashboard designer's Insert ribbon actually offers
 * - reuses the same catalog and icon set as the real ribbon (widgetTypes.ts, chartIcons.tsx), so this is
 * never out of sync with what the product can actually do. */
export default function ChartGalleryShowcase() {
  return (
    <div className="landing-chart-gallery">
      {CHART_VARIANT_CATEGORIES.map((cat) => (
        <div key={cat.label} className="landing-chart-gallery-group">
          <div className="landing-chart-gallery-group-title">{cat.label}</div>
          <div className="landing-chart-gallery-group-tiles">
            {cat.variants.map((v) => {
              const Icon = VARIANT_ICONS[v.id] ?? CHART_TYPE_ICONS[v.chartType]
              return (
                <div key={v.id} className="landing-chart-gallery-tile" title={v.label}>
                  <span className="landing-chart-gallery-tile-icon"><Icon /></span>
                  <span className="landing-chart-gallery-tile-label">{v.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
