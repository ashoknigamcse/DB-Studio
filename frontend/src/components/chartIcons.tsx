import type { ChartType } from '../api/types'

/** Small two-tone chart-type icons for the Insert gallery - one glyph per ChartType/content/filter type,
 * styled to match Looker Studio's insert picker (blue + orange accent, simple geometric glyphs). */

const BLUE = '#5b9bf7'
const ORANGE = '#f7a35b'

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      {children}
    </svg>
  )
}

const BarIcon = () => (
  <Svg>
    <rect x="3" y="12" width="4" height="9" rx="0.5" fill={BLUE} />
    <rect x="10" y="6" width="4" height="15" rx="0.5" fill={ORANGE} />
    <rect x="17" y="9" width="4" height="12" rx="0.5" fill={BLUE} />
  </Svg>
)

/** Vertical stacked bar - each column split into two stacked segments, so it reads as "stacking" rather
 * than the plain three-separate-bars glyph BarIcon uses. */
const BarStackedIcon = () => (
  <Svg>
    <rect x="3" y="15" width="4" height="6" rx="0.5" fill={BLUE} />
    <rect x="3" y="9" width="4" height="6" rx="0.5" fill={ORANGE} />
    <rect x="10" y="13" width="4" height="8" rx="0.5" fill={BLUE} />
    <rect x="10" y="4" width="4" height="9" rx="0.5" fill={ORANGE} />
    <rect x="17" y="17" width="4" height="4" rx="0.5" fill={BLUE} />
    <rect x="17" y="9" width="4" height="8" rx="0.5" fill={ORANGE} />
  </Svg>
)

/** Vertical 100% stacked bar - every column reaches the same full height, only the split point between
 * segments differs, matching how a percent-stacked chart always fills the axis. */
const BarPercentIcon = () => (
  <Svg>
    <rect x="3" y="11" width="4" height="10" rx="0.5" fill={BLUE} />
    <rect x="3" y="3" width="4" height="8" rx="0.5" fill={ORANGE} />
    <rect x="10" y="15" width="4" height="6" rx="0.5" fill={BLUE} />
    <rect x="10" y="3" width="4" height="12" rx="0.5" fill={ORANGE} />
    <rect x="17" y="7" width="4" height="14" rx="0.5" fill={BLUE} />
    <rect x="17" y="3" width="4" height="4" rx="0.5" fill={ORANGE} />
  </Svg>
)

/** Horizontal bar - BarIcon rotated: bars extend rightward with varying width instead of upward with
 * varying height, so the glyph itself communicates the orientation swap. */
const BarHorizontalIcon = () => (
  <Svg>
    <rect x="3" y="4" width="14" height="4" rx="0.5" fill={BLUE} />
    <rect x="3" y="10" width="20" height="4" rx="0.5" fill={ORANGE} />
    <rect x="3" y="16" width="11" height="4" rx="0.5" fill={BLUE} />
  </Svg>
)

const BarHorizontalStackedIcon = () => (
  <Svg>
    <rect x="3" y="4" width="7" height="4" rx="0.5" fill={BLUE} />
    <rect x="10" y="4" width="5" height="4" rx="0.5" fill={ORANGE} />
    <rect x="3" y="10" width="4" height="4" rx="0.5" fill={BLUE} />
    <rect x="7" y="10" width="10" height="4" rx="0.5" fill={ORANGE} />
    <rect x="3" y="16" width="9" height="4" rx="0.5" fill={BLUE} />
    <rect x="12" y="16" width="3" height="4" rx="0.5" fill={ORANGE} />
  </Svg>
)

const BarHorizontalPercentIcon = () => (
  <Svg>
    <rect x="3" y="4" width="10" height="4" rx="0.5" fill={BLUE} />
    <rect x="13" y="4" width="8" height="4" rx="0.5" fill={ORANGE} />
    <rect x="3" y="10" width="6" height="4" rx="0.5" fill={BLUE} />
    <rect x="9" y="10" width="12" height="4" rx="0.5" fill={ORANGE} />
    <rect x="3" y="16" width="13" height="4" rx="0.5" fill={BLUE} />
    <rect x="16" y="16" width="5" height="4" rx="0.5" fill={ORANGE} />
  </Svg>
)

const LineIcon = () => (
  <Svg>
    <polyline points="3,17 8,10 13,14 21,4" stroke={BLUE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <circle cx="21" cy="4" r="1.6" fill={ORANGE} />
  </Svg>
)

/** Curved (monotone) line instead of straight segments, for the "Smooth" line/time-series variants. */
const LineSmoothIcon = () => (
  <Svg>
    <path d="M3,17 C5,12 6,8 8,10 C10,12 11,16 13,14 C16,11 18,4 21,4" stroke={BLUE} strokeWidth="2" strokeLinecap="round" fill="none" />
    <circle cx="21" cy="4" r="1.6" fill={ORANGE} />
  </Svg>
)

/** Right-angle step segments, for the "Stepped" line/time-series variants. */
const LineSteppedIcon = () => (
  <Svg>
    <polyline points="3,17 8,17 8,10 13,10 13,14 18,14 18,4 21,4" stroke={BLUE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <circle cx="21" cy="4" r="1.6" fill={ORANGE} />
  </Svg>
)

const AreaIcon = () => (
  <Svg>
    <path d="M3 17 L8 10 L13 14 L21 5 L21 21 L3 21 Z" fill={BLUE} opacity="0.55" />
    <polyline points="3,17 8,10 13,14 21,5" stroke={BLUE} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
)

/** Two stacked area regions sharing a boundary line - the orange series sits directly on top of the
 * blue series' cumulative value, matching what a stacked area chart actually renders. */
const AreaStackedIcon = () => (
  <Svg>
    <path d="M3 21 L3 14 L8 10 L13 12 L21 8 L21 21 Z" fill={BLUE} opacity="0.6" />
    <path d="M3 14 L3 8 L8 4 L13 6 L21 2 L21 8 Z" fill={ORANGE} opacity="0.75" />
  </Svg>
)

/** 100%-stacked area - the combined top edge is always flat (fills the full height), only the boundary
 * between the two series moves, matching a percent-stacked area chart. */
const AreaPercentIcon = () => (
  <Svg>
    <path d="M3 21 L3 12 L8 15 L13 9 L21 13 L21 21 Z" fill={BLUE} opacity="0.6" />
    <path d="M3 12 L3 3 L21 3 L21 13 L13 9 L8 15 Z" fill={ORANGE} opacity="0.75" />
  </Svg>
)

const PieIcon = () => (
  <Svg>
    <path d="M12 2 A10 10 0 0 1 21.5 15 L12 12 Z" fill={ORANGE} />
    <path d="M12 2 A10 10 0 1 0 21.5 15 L12 12 Z" fill={BLUE} />
  </Svg>
)

const DonutIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" fill={BLUE} />
    <path d="M12 3 A9 9 0 0 1 20 9 L12 12 Z" fill={ORANGE} />
    <circle cx="12" cy="12" r="4.2" fill="#1a1d24" />
  </Svg>
)

const ScatterIcon = () => (
  <Svg>
    <circle cx="6" cy="16" r="2" fill={BLUE} />
    <circle cx="11" cy="8" r="2" fill={ORANGE} />
    <circle cx="16" cy="13" r="2" fill={BLUE} />
    <circle cx="19" cy="6" r="2" fill={ORANGE} />
  </Svg>
)

const ComboIcon = () => (
  <Svg>
    <rect x="3" y="13" width="4" height="8" rx="0.5" fill={BLUE} />
    <rect x="10" y="9" width="4" height="12" rx="0.5" fill={BLUE} />
    <rect x="17" y="15" width="4" height="6" rx="0.5" fill={BLUE} />
    <polyline points="3,9 8,12 13,4 21,7" stroke={ORANGE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
)

const RadarIcon = () => (
  <Svg>
    <polygon points="12,3 20,9 17,19 7,19 4,9" stroke="#565d6b" strokeWidth="1" fill="none" />
    <polygon points="12,7 16,10 14.5,16 9.5,16 8,10" fill={BLUE} opacity="0.75" />
  </Svg>
)

const FunnelIcon = () => (
  <Svg>
    <path d="M3 4 H21 L14.5 13 V20 H9.5 V13 Z" fill={BLUE} />
    <path d="M3 4 H21 L18 8 H6 Z" fill={ORANGE} />
  </Svg>
)

const TreemapIcon = () => (
  <Svg>
    <rect x="3" y="3" width="10" height="10" fill={BLUE} />
    <rect x="14" y="3" width="7" height="6" fill={ORANGE} />
    <rect x="14" y="10" width="7" height="8" fill={BLUE} opacity="0.6" />
    <rect x="3" y="14" width="10" height="7" fill={ORANGE} opacity="0.7" />
  </Svg>
)

const GaugeIcon = () => (
  <Svg>
    <path d="M4 18 A8 8 0 0 1 20 18" stroke="#565d6b" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    <path d="M4 18 A8 8 0 0 1 14 10.7" stroke={ORANGE} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    <line x1="12" y1="18" x2="16" y2="12" stroke={BLUE} strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="18" r="1.4" fill={BLUE} />
  </Svg>
)

const TableIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="16" rx="1" stroke="#565d6b" strokeWidth="1.4" fill="none" />
    <line x1="3" y1="9" x2="21" y2="9" stroke="#565d6b" strokeWidth="1.4" />
    <line x1="9" y1="4" x2="9" y2="20" stroke="#565d6b" strokeWidth="1.4" />
    <line x1="15" y1="4" x2="15" y2="20" stroke="#565d6b" strokeWidth="1.4" />
    <rect x="3" y="4" width="18" height="5" fill={BLUE} opacity="0.5" />
  </Svg>
)

const KpiIcon = () => (
  <Svg>
    <rect x="3" y="6" width="18" height="12" rx="1.5" stroke="#565d6b" strokeWidth="1.4" fill="none" />
    <text x="12" y="14.5" fontSize="7" fontWeight="700" fill={BLUE} textAnchor="middle">1.2K</text>
  </Svg>
)

const LabelIcon = () => (
  <Svg>
    <text x="12" y="17" fontSize="15" fontWeight="700" fill={BLUE} textAnchor="middle">T</text>
  </Svg>
)

const ImageIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="16" rx="1.5" stroke="#565d6b" strokeWidth="1.4" fill="none" />
    <circle cx="8.5" cy="9.5" r="1.8" fill={ORANGE} />
    <path d="M4 18 L9.5 12 L13 15 L16 11 L20 18 Z" fill={BLUE} opacity="0.7" />
  </Svg>
)

const UrlEmbedIcon = () => (
  <Svg>
    <path d="M9 15 L15 9" stroke={BLUE} strokeWidth="2" strokeLinecap="round" />
    <path d="M11 6 H7 A4 4 0 0 0 7 14 H9" stroke={ORANGE} strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M13 18 H17 A4 4 0 0 0 17 10 H15" stroke={ORANGE} strokeWidth="2" fill="none" strokeLinecap="round" />
  </Svg>
)

const ShapeIcon = () => (
  <Svg>
    <rect x="4" y="6" width="16" height="12" rx="2" fill={BLUE} opacity="0.75" />
  </Svg>
)

const DropdownIcon = () => (
  <Svg>
    <rect x="3" y="7" width="18" height="10" rx="1.5" stroke="#565d6b" strokeWidth="1.4" fill="none" />
    <path d="M15 10.5 L17.5 13 L20 10.5" stroke={ORANGE} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
)

const ChecklistIcon = () => (
  <Svg>
    <rect x="3" y="4.5" width="4" height="4" rx="0.8" stroke={BLUE} strokeWidth="1.4" fill="none" />
    <path d="M4 6.5 L5 7.5 L6.5 5.5" stroke={ORANGE} strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="3" y="10.5" width="4" height="4" rx="0.8" stroke={BLUE} strokeWidth="1.4" fill="none" />
    <line x1="10" y1="6.5" x2="21" y2="6.5" stroke="#565d6b" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="10" y1="12.5" x2="21" y2="12.5" stroke="#565d6b" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="10" y1="18.5" x2="21" y2="18.5" stroke="#565d6b" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="3" y="16.5" width="4" height="4" rx="0.8" stroke={BLUE} strokeWidth="1.4" fill="none" />
  </Svg>
)

const InputBoxIcon = () => (
  <Svg>
    <rect x="3" y="9" width="18" height="6" rx="1.5" stroke="#565d6b" strokeWidth="1.4" fill="none" />
    <line x1="5.5" y1="12" x2="12" y2="12" stroke={BLUE} strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
)

const SliderIcon = () => (
  <Svg>
    <line x1="3" y1="12" x2="21" y2="12" stroke="#565d6b" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="8" y1="12" x2="16" y2="12" stroke={BLUE} strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="8" cy="12" r="2.4" fill={ORANGE} />
    <circle cx="16" cy="12" r="2.4" fill={ORANGE} />
  </Svg>
)

const DateRangeIcon = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="15" rx="1.5" stroke="#565d6b" strokeWidth="1.4" fill="none" />
    <line x1="3" y1="9.5" x2="21" y2="9.5" stroke="#565d6b" strokeWidth="1.4" />
    <rect x="6" y="12" width="4" height="3.2" fill={BLUE} opacity="0.8" />
    <rect x="14" y="12" width="4" height="3.2" fill={ORANGE} opacity="0.8" />
  </Svg>
)

export const CHART_TYPE_ICONS: Record<ChartType, () => React.ReactElement> = {
  BAR: BarIcon,
  LINE: LineIcon,
  AREA: AreaIcon,
  PIE: PieIcon,
  DONUT: DonutIcon,
  SCATTER: ScatterIcon,
  COMBO: ComboIcon,
  RADAR: RadarIcon,
  FUNNEL: FunnelIcon,
  TREEMAP: TreemapIcon,
  GAUGE: GaugeIcon,
  TABLE: TableIcon,
  KPI: KpiIcon,
  LABEL: LabelIcon,
  IMAGE: ImageIcon,
  URL_EMBED: UrlEmbedIcon,
  SHAPE: ShapeIcon,
  FILTER_DROPDOWN: DropdownIcon,
  FILTER_CHECKLIST: ChecklistIcon,
  FILTER_INPUT: InputBoxIcon,
  FILTER_RANGE: SliderIcon,
  FILTER_DATE_RANGE: DateRangeIcon,
}

/** Per-variant icon overrides, keyed by ChartVariant.id (see widgetTypes.ts) - several variants share one
 * ChartType (e.g. Bar's six variants are all chartType BAR) so CHART_TYPE_ICONS alone can't tell them
 * apart; these glyphs encode the actual stacking/orientation/curve difference the variant's label names. */
export const VARIANT_ICONS: Record<string, () => React.ReactElement> = {
  'bar-standard': BarIcon,
  'bar-stacked': BarStackedIcon,
  'bar-percent': BarPercentIcon,
  'bar-horizontal': BarHorizontalIcon,
  'bar-horizontal-stacked': BarHorizontalStackedIcon,
  'bar-horizontal-percent': BarHorizontalPercentIcon,
  'line-standard': LineIcon,
  'line-smooth': LineSmoothIcon,
  'line-stepped': LineSteppedIcon,
  'time-series-standard': LineIcon,
  'time-series-smooth': LineSmoothIcon,
  'time-series-stepped': LineSteppedIcon,
  'area-standard': AreaIcon,
  'area-stacked': AreaStackedIcon,
  'area-percent': AreaPercentIcon,
}
