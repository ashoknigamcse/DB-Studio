# Chart Type Catalog Roadmap

Tracks the Looker-Studio-style chart type catalog for the dashboard designer's Insert ribbon
(`frontend/src/components/widgetTypes.ts`, `RibbonToolbar.tsx`, `Ribbon.tsx`). Split into tiers by
implementation cost when the full catalog was scoped out.

## Tier 1 — Done

Style variations of existing chart types (BAR/LINE/AREA/KPI/COMBO), implemented as `ChartVariant` presets
with no backend/schema changes (`Widget.style` is already an opaque JSON blob).

- **Table**: Standard Table
- **Scorecard**: Standard, Compact Numbers, Custom Text
- **Time Series**: Standard, Smooth, Stepped
- **Bar**: Standard, Stacked, 100% Stacked, Horizontal, Horizontal Stacked, Horizontal 100% Stacked
- **Line**: Standard, Smooth, Stepped, Multi-Line/Combo
- **Area**: Standard, Stacked, 100% Stacked
- **Pie**: Pie, Donut
- **Scatter, Radar, Funnel, Treemap, Gauge**: single variant each (pre-existing)

## Tier 2 — Not started

Moderate new work: new rendering logic reusing existing infra, no new backend subsystems.

- **Histogram** (via bucket-range reuse — `Widget.bucketRangesJson` already exists for range grouping)
- **Bubble Chart** (Scatter variant with a third numeric column driving point radius)
- **Table with Bars** / **Table with Heatmap** (per-cell bar/heatmap rendering in the table widget)
- **Pivot Table with Bars** / **Pivot Table with Heatmap** (depends on Tier 3's base Pivot Table first)

## Tier 3 — Not started

Large new subsystems: new chart types, new backend data shapes, or new external dependencies.

- **Google Maps**: Bubble Map, Filled Map/Choropleth, Heatmap, Route Map, Flow Map, Combined Marker Map
- **Geo chart** (non-Google-Maps choropleth)
- **Candlestick/OHLC Chart**, **Filled Candlestick Chart**
- **Pivot Table** (Standard) — new backend aggregation shape (row + column grouping, not just row grouping)

## Decision log

- 2026-08-18: Scoped the full ~40-variant catalog into these 3 tiers; user chose to ship Tier 1 first and
  reassess before starting Tier 2/3.
