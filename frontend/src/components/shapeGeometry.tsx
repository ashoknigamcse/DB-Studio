export type ShapeKind =
  | 'rectangle' | 'roundedRectangle' | 'ellipse' | 'triangle' | 'diamond'
  | 'pentagon' | 'hexagon' | 'star' | 'arrow' | 'callout' | 'line'

export const SHAPE_KINDS: ShapeKind[] = [
  'rectangle', 'roundedRectangle', 'ellipse', 'triangle', 'diamond',
  'pentagon', 'hexagon', 'star', 'arrow', 'callout', 'line',
]

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  rectangle: 'Rectangle',
  roundedRectangle: 'Rounded rectangle',
  ellipse: 'Ellipse',
  triangle: 'Triangle',
  diamond: 'Diamond',
  pentagon: 'Pentagon',
  hexagon: 'Hexagon',
  star: 'Star',
  arrow: 'Arrow',
  callout: 'Callout',
  line: 'Line',
}

/** Regular N-gon vertex points on a 100x100 viewBox, first vertex pointing straight up - shared by the
 * pentagon/hexagon polygons below. r=50 reaches the viewBox edge exactly - safe because the SVG has
 * overflow:visible, so a border stroke can extend past it without being clipped (see .widget-shape-svg). */
function polygonPoints(sides: number, cx = 50, cy = 50, r = 50, rotationDeg = -90): string {
  const pts: string[] = []
  for (let i = 0; i < sides; i++) {
    const angle = (rotationDeg + (360 / sides) * i) * (Math.PI / 180)
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`)
  }
  return pts.join(' ')
}

function starPoints(cx = 50, cy = 50, outerR = 50, innerR = 20, points = 5): string {
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR
    const angle = (-90 + (180 / points) * i) * (Math.PI / 180)
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`)
  }
  return pts.join(' ')
}

export interface ShapeStyleProps {
  fill: string
  stroke: string
  strokeWidth: number
  strokeDasharray?: string
}

/** Renders just the shape's fill/stroke elements (no outer <svg>/<line>-vs-fill distinction handled by the
 * caller) on a shared 0-100 viewBox, so the same geometry serves both small fixed-size picker icons and the
 * full-size, non-uniformly-stretched widget itself (matching how PowerPoint autoshapes stretch to their
 * bounding box). `vector-effect="non-scaling-stroke"` keeps the outline a constant pixel width regardless
 * of how much the shape is stretched, also matching PowerPoint. Every shape reaches the full 0-100 edge of
 * the viewBox (no inset) so it can be resized flush against the edges of the page like any other widget -
 * safe because `.widget-shape-svg` sets overflow:visible, so a thick border stroke can extend past the
 * viewBox boundary without being clipped instead of needing a margin to avoid that. */
export function renderShape(kind: ShapeKind, { fill, stroke, strokeWidth, strokeDasharray }: ShapeStyleProps) {
  const common = { fill, stroke, strokeWidth, strokeDasharray, vectorEffect: 'non-scaling-stroke' as const }
  switch (kind) {
    case 'rectangle':
      return <rect x={0} y={0} width={100} height={100} {...common} />
    case 'roundedRectangle':
      return <rect x={0} y={0} width={100} height={100} rx={16} ry={16} {...common} />
    case 'ellipse':
      return <ellipse cx={50} cy={50} rx={50} ry={50} {...common} />
    case 'triangle':
      return <polygon points="50,0 100,100 0,100" {...common} />
    case 'diamond':
      return <polygon points="50,0 100,50 50,100 0,50" {...common} />
    case 'pentagon':
      return <polygon points={polygonPoints(5)} {...common} />
    case 'hexagon':
      return <polygon points={polygonPoints(6, undefined, undefined, undefined, -30)} {...common} />
    case 'star':
      return <polygon points={starPoints()} {...common} />
    case 'arrow':
      return <polygon points="0,35 60,35 60,10 100,50 60,90 60,65 0,65" {...common} />
    case 'callout':
      return (
        <>
          <rect x={0} y={0} width={100} height={72} rx={10} ry={10} {...common} />
          <polygon points="14,72 14,100 38,72" fill={fill} stroke={stroke} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" />
        </>
      )
    case 'line':
      return <line x1={0} y1={50} x2={100} y2={50} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={strokeDasharray} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
  }
}
