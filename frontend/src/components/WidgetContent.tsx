import type { ChartType } from '../api/types'
import { renderShape } from './shapeGeometry'
import type { ShapeKind } from './shapeGeometry'

interface LabelContent {
  text?: string
  fontSize?: number
  fontWeight?: 'normal' | 'bold'
  align?: 'left' | 'center' | 'right'
  color?: string
}

interface ImageContent {
  url?: string
  fit?: 'contain' | 'cover'
}

interface UrlEmbedContent {
  url?: string
}

export interface ShapeContent {
  shape?: ShapeKind
  fillColor?: string
  fillTransparent?: boolean
  borderColor?: string
  borderTransparent?: boolean
  borderWidth?: number
  borderStyle?: 'solid' | 'dashed' | 'dotted'
}

export default function WidgetContent({ chartType, content }: { chartType: ChartType; content: Record<string, unknown> | null }) {
  if (chartType === 'LABEL') {
    const c = (content ?? {}) as LabelContent
    return (
      <div
        className="widget-label"
        style={{
          fontSize: `${c.fontSize ?? 18}px`,
          fontWeight: c.fontWeight ?? 'normal',
          textAlign: c.align ?? 'left',
          color: c.color ?? undefined,
        }}
      >
        {c.text ?? ''}
      </div>
    )
  }

  if (chartType === 'IMAGE') {
    const c = (content ?? {}) as ImageContent
    if (!c.url) return <div className="empty-state">No image URL set.</div>
    return (
      <div className="widget-image-wrapper">
        <img src={c.url} alt="" style={{ objectFit: c.fit ?? 'contain' }} className="widget-image" />
      </div>
    )
  }

  if (chartType === 'URL_EMBED') {
    const c = (content ?? {}) as UrlEmbedContent
    if (!c.url) return <div className="empty-state">No URL set.</div>
    return <iframe src={c.url} className="widget-iframe" title="Embedded content" />
  }

  if (chartType === 'SHAPE') {
    const c = (content ?? {}) as ShapeContent
    const shape = c.shape ?? 'rectangle'
    const fill = c.fillTransparent ? 'none' : (c.fillColor ?? '#4f8df5')
    const strokeWidth = c.borderTransparent ? 0 : (c.borderWidth ?? 2)
    const stroke = c.borderTransparent ? 'none' : (c.borderColor ?? '#2563eb')
    const strokeDasharray = c.borderStyle === 'dashed' ? '10 6' : c.borderStyle === 'dotted' ? '2 6' : undefined
    return (
      <svg className="widget-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        {renderShape(shape, { fill, stroke, strokeWidth, strokeDasharray })}
      </svg>
    )
  }

  return null
}
