import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { api } from '../api/client'
import type { ChartType, DashboardFilterParam, DashboardPage, Widget, WidgetRequest } from '../api/types'
import { FILTER_CHART_TYPES } from '../api/types'
import WidgetCard from './WidgetCard'

export interface DashboardCanvasHandle {
  undo: () => void
  redo: () => void
  zoomIn: () => void
  zoomOut: () => void
  resetZoom: () => void
  /** Canvas-space position that centers a widget of the given size in whatever part of the canvas is
   * currently scrolled/zoomed into view - so a freshly inserted widget lands where the user is actually
   * looking (and can immediately drag it into place) instead of at the next empty auto-flow grid cell,
   * which is often off-screen below/beside whatever the user has panned or zoomed to. */
  getCenterPosition: (width: number, height: number) => { posX: number; posY: number }
}

export const DEFAULT_WIDGET_WIDTH = 380
export const DEFAULT_WIDGET_HEIGHT = 300
const MIN_WIDTH = 220
const MIN_HEIGHT = 160
// Shapes, text captions, and filter controls render bare (no title/data chrome) and are typically compact
// - a filter pill, a short caption, or a thin line shape genuinely only needs a fraction of a chart's
// footprint, so forcing the same 220x160 floor on them (as every widget got before) wasted a lot of canvas
// space and made it impossible to lay several filter pills out in a tight toolbar row the way Looker
// Studio does. Images and URL embeds are content widgets too (also chrome-less - see WidgetCard's isBare)
// but genuinely need real visual space, so they stay on the standard chart-sized floor/default.
const DEFAULT_COMPACT_WIDTH = 240
const DEFAULT_COMPACT_HEIGHT = 56
const MIN_COMPACT_WIDTH = 120
const MIN_COMPACT_HEIGHT = 40
// KPI ("Scorecard"/big-number) widgets render bare too (see WidgetCard's isBare) now that they're just a
// number and a label sitting directly on the canvas - same reasoning as the compact types above, but they
// need a bit more room than a filter pill or caption to stay legible, so they get their own floor/default
// rather than sharing MIN_COMPACT_*/DEFAULT_COMPACT_*.
const DEFAULT_KPI_WIDTH = 200
const DEFAULT_KPI_HEIGHT = 110
const MIN_KPI_WIDTH = 100
const MIN_KPI_HEIGHT = 60
const GRID_COLS = 3
const CELL_GAP = 20
const TITLEBAR_HEIGHT = 22
const DRAG_THRESHOLD_PX = 3
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2.5
const ZOOM_STEP = 1.15

interface Rect {
  posX: number
  posY: number
  width: number
  height: number
}

interface Move {
  widgetId: number
  prev: Rect
  next: Rect
}

// A single undo/redo step - one entry per user gesture (drag, resize), holding every widget it moved.
// A single-widget drag/resize is just a one-element `moves` array; a group drag (see handleDragStart)
// bundles every selected widget's move into one entry so undo/redo treats the whole group as one action.
interface HistoryEntry {
  moves: Move[]
}

function isCompactSizeType(chartType: ChartType): boolean {
  return chartType === 'SHAPE' || chartType === 'LABEL' || FILTER_CHART_TYPES.includes(chartType)
}

function minSizeFor(chartType: ChartType): { minWidth: number; minHeight: number } {
  if (chartType === 'KPI') return { minWidth: MIN_KPI_WIDTH, minHeight: MIN_KPI_HEIGHT }
  return isCompactSizeType(chartType) ? { minWidth: MIN_COMPACT_WIDTH, minHeight: MIN_COMPACT_HEIGHT } : { minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT }
}

/** Auto-flow position for widgets that predate the canvas (or are freshly created) and have no saved
 * position yet - a simple 3-column grid keyed off render order, purely for layout until the user drags them.
 * Grid cell spacing always uses the full chart-sized unit (so widgets never overlap regardless of type),
 * but a bare widget's own box starts at its smaller default size within that cell. */
export function defaultWidgetPosition(index: number, chartType?: ChartType) {
  const col = index % GRID_COLS
  const row = Math.floor(index / GRID_COLS)
  return {
    posX: col * (DEFAULT_WIDGET_WIDTH + CELL_GAP),
    posY: row * (DEFAULT_WIDGET_HEIGHT + CELL_GAP),
    ...defaultWidgetSize(chartType),
  }
}

/** A freshly inserted widget's default footprint, before any position is decided - split out from
 * defaultWidgetPosition so a caller centering the widget in the current viewport (see
 * DashboardCanvasHandle.getCenterPosition) can know its size up front without also getting the unwanted
 * auto-flow grid position that comes bundled with it. */
export function defaultWidgetSize(chartType?: ChartType) {
  if (chartType === 'KPI') return { width: DEFAULT_KPI_WIDTH, height: DEFAULT_KPI_HEIGHT }
  const compact = chartType ? isCompactSizeType(chartType) : false
  return {
    width: compact ? DEFAULT_COMPACT_WIDTH : DEFAULT_WIDGET_WIDTH,
    height: compact ? DEFAULT_COMPACT_HEIGHT : DEFAULT_WIDGET_HEIGHT,
  }
}

function effectiveRect(w: Widget, index: number): Rect {
  if (w.posX != null && w.posY != null && w.width != null && w.height != null) {
    return { posX: w.posX, posY: w.posY, width: w.width, height: w.height }
  }
  return defaultWidgetPosition(index, w.chartType)
}

function toWidgetRequest(w: Widget): WidgetRequest {
  return {
    title: w.title,
    chartType: w.chartType,
    dataSourceType: w.dataSourceType,
    tableSchema: w.tableSchema,
    tableName: w.tableName,
    savedQueryId: w.savedQueryId,
    xColumn: w.xColumn,
    yColumns: w.yColumns,
    maxValue: w.maxValue,
    aggregate: w.aggregate,
    content: w.content,
    rowLimit: w.rowLimit,
    sortOrder: w.sortOrder,
    posX: w.posX,
    posY: w.posY,
    width: w.width,
    height: w.height,
    filters: w.filters,
    sortColumn: w.sortColumn,
    sortDirection: w.sortDirection,
    style: w.style,
    blendSourceType: w.blendSourceType,
    blendTableSchema: w.blendTableSchema,
    blendTableName: w.blendTableName,
    blendSavedQueryId: w.blendSavedQueryId,
    blendKey: w.blendKey,
    blendForeignKey: w.blendForeignKey,
    extraBlends: w.extraBlends,
    bucketRanges: w.bucketRanges,
  }
}

const DashboardCanvas = forwardRef<DashboardCanvasHandle, {
  connectionId: number
  widgets: Widget[]
  setWidgets: Dispatch<SetStateAction<Widget[]>>
  activeFilters: Record<string, DashboardFilterParam>
  selectedWidgetIds: number[]
  onFilterChange: (widgetId: number, column: string, param: DashboardFilterParam | null) => void
  /** Fires whenever the set of selected widgets changes - a plain click (replace with just this one), a
   * ctrl/shift+click (toggle this one's membership), or a marquee/shift+marquee drag on empty canvas
   * (replace with / add the widgets inside the dragged box). Selecting never opens the properties panel -
   * that's a deliberate, separate action via the Edit button below. */
  onSelectionChange: (ids: number[]) => void
  /** The widget's own Edit button (in WidgetCard's header/bare-actions) - opens the properties panel. */
  onEdit: (w: Widget) => void
  onDelete: (id: number) => void
  /** The active page's own Style settings - null/unset fields fall back to today's default behavior
   * (auto-fit canvas size, dashboard theme background). */
  page?: DashboardPage | null
  /** The dashboard theme's data-series color rotation (from its palette preset, if any) - passed through
   * to every widget's chart untouched. */
  seriesColors?: string[]
  /** The canvas's own Undo/Redo/zoom controls render in the page-tabs row instead of a separate toolbar
   * strip above the canvas (see DashboardDetailPage) - these mirror this component's internal zoom/history
   * state out to the parent so it has something to show/react to for those buttons. */
  onZoomChange?: (zoomPercent: number) => void
  onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void
}>(function DashboardCanvas({
  connectionId,
  widgets,
  setWidgets,
  activeFilters,
  selectedWidgetIds,
  onFilterChange,
  onSelectionChange,
  onEdit,
  onDelete,
  page,
  seriesColors,
  onZoomChange,
  onHistoryChange,
}, ref) {
  // Mutable drag/resize session state - kept in a ref (not React state) since it changes on every
  // mousemove and must be readable from the native event listeners attached for the drag's duration.
  const dragRef = useRef<{
    primaryId: number
    startX: number
    startY: number
    moved: boolean
    toggle: boolean
    // Every widget being dragged together - just the one under the cursor normally, or the whole current
    // selection when that widget is part of a multi-widget selection (see handleDragStart).
    items: { id: number; startRect: Rect; lastRect: Rect }[]
  } | null>(null)
  const resizeRef = useRef<{ id: number; startX: number; startY: number; startRect: Rect; lastRect: Rect; moved: boolean; minWidth: number; minHeight: number } | null>(null)

  // Zoom/pan - lets a widget hidden behind the (now floating) properties/theme panels be brought into view,
  // same idea as the ER Diagram page's canvas. `zoom`/`pan` drive a CSS transform on .dashboard-canvas
  // itself; the viewport around it clips to a fixed box instead of growing with the page, matching the ER
  // diagram's pannable/zoomable feel instead of the browser's own document scroll.
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const viewportRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<{ startX: number; startY: number; startPan: { x: number; y: number } } | null>(null)

  function zoomAt(clientX: number, clientY: number, nextZoom: number) {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom))
    setPan((prev) => {
      const cursorX = clientX - rect.left
      const cursorY = clientY - rect.top
      // Keep whatever canvas-space point is currently under the cursor fixed in place as the scale changes,
      // rather than always zooming toward the viewport's top-left corner.
      const canvasX = (cursorX - prev.x) / zoom
      const canvasY = (cursorY - prev.y) / zoom
      return { x: cursorX - canvasX * clamped, y: cursorY - canvasY * clamped }
    })
    setZoom(clamped)
  }

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    function handleWheel(e: WheelEvent) {
      e.preventDefault()
      const factor = e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP
      zoomAt(e.clientX, e.clientY, zoom * factor)
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, pan])

  function handlePanStart(e: React.MouseEvent) {
    // Only start a pan when the mousedown lands on empty canvas background, not on a widget (or its
    // titlebar/resize handle) sitting on top of it - those already have their own drag handlers.
    if (e.target !== e.currentTarget) return
    panRef.current = { startX: e.clientX, startY: e.clientY, startPan: pan }
    document.addEventListener('mousemove', handlePanMove)
    document.addEventListener('mouseup', handlePanEnd)
  }

  function handlePanMove(e: MouseEvent) {
    const p = panRef.current
    if (!p) return
    setPan({ x: p.startPan.x + (e.clientX - p.startX), y: p.startPan.y + (e.clientY - p.startY) })
  }

  function handlePanEnd() {
    panRef.current = null
    document.removeEventListener('mousemove', handlePanMove)
    document.removeEventListener('mouseup', handlePanEnd)
  }

  function resetZoom() {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  function zoomByButton(factor: number) {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, zoom * factor)
  }

  // Undo/redo history for move/resize actions - session-only (not persisted), kept in refs since pushing
  // an entry doesn't itself need a re-render; historyLen/redoLen mirror the stack sizes just to drive button state.
  const historyRef = useRef<HistoryEntry[]>([])
  const redoRef = useRef<HistoryEntry[]>([])
  const [historyLen, setHistoryLen] = useState(0)
  const [redoLen, setRedoLen] = useState(0)

  function persistPosition(widgetId: number) {
    setWidgets((prev) => {
      const w = prev.find((x) => x.id === widgetId)
      if (w) api.put(`/widgets/${widgetId}`, toWidgetRequest(w)).catch(() => {})
      return prev
    })
  }

  function applyRect(widgetId: number, rect: Rect) {
    setWidgets((prev) => prev.map((w) => (w.id === widgetId ? { ...w, ...rect } : w)))
  }

  function pushHistory(entry: HistoryEntry) {
    historyRef.current.push(entry)
    redoRef.current = []
    setHistoryLen(historyRef.current.length)
    setRedoLen(0)
  }

  function undo() {
    const entry = historyRef.current.pop()
    if (!entry) return
    entry.moves.forEach((m) => applyRect(m.widgetId, m.prev))
    entry.moves.forEach((m) => persistPosition(m.widgetId))
    redoRef.current.push(entry)
    setHistoryLen(historyRef.current.length)
    setRedoLen(redoRef.current.length)
  }

  function redo() {
    const entry = redoRef.current.pop()
    if (!entry) return
    entry.moves.forEach((m) => applyRect(m.widgetId, m.next))
    entry.moves.forEach((m) => persistPosition(m.widgetId))
    historyRef.current.push(entry)
    setHistoryLen(historyRef.current.length)
    setRedoLen(redoRef.current.length)
  }

  function getCenterPosition(width: number, height: number) {
    const rect = viewportRef.current?.getBoundingClientRect()
    const viewportWidth = rect?.width ?? DEFAULT_WIDGET_WIDTH * GRID_COLS
    const viewportHeight = rect?.height ?? DEFAULT_WIDGET_HEIGHT * 2
    // Same coordinate conversion zoomAt() uses (screen-relative point -> canvas-space point), just aimed
    // at the viewport's own center instead of the cursor.
    const canvasCenterX = (viewportWidth / 2 - pan.x) / zoom
    const canvasCenterY = (viewportHeight / 2 - pan.y) / zoom
    return {
      posX: Math.max(0, Math.round(canvasCenterX - width / 2)),
      posY: Math.max(0, Math.round(canvasCenterY - height / 2)),
    }
  }

  useImperativeHandle(ref, () => ({
    undo,
    redo,
    zoomIn: () => zoomByButton(ZOOM_STEP),
    zoomOut: () => zoomByButton(1 / ZOOM_STEP),
    resetZoom,
    getCenterPosition,
  }))

  useEffect(() => {
    onZoomChange?.(Math.round(zoom * 100))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom])

  useEffect(() => {
    onHistoryChange?.(historyLen > 0, redoLen > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLen, redoLen])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleDragStart(e: React.MouseEvent, widget: Widget, index: number) {
    const toggle = e.ctrlKey || e.metaKey
    // A plain drag on a widget that's already part of a multi-widget selection moves the whole selection
    // together, not just the one under the cursor - saves re-dragging each widget individually after a
    // ctrl-click selection. A ctrl/cmd+click never drags (it's a toggle-select gesture instead - see
    // handleDragEnd's !moved branch), and dragging an unselected widget only ever moves that one.
    const groupIds = !toggle && selectedWidgetIds.length > 1 && selectedWidgetIds.includes(widget.id)
      ? selectedWidgetIds
      : [widget.id]
    const items = groupIds.map((id) => {
      const i = widgets.findIndex((w) => w.id === id)
      const rect = i === -1 ? effectiveRect(widget, index) : effectiveRect(widgets[i], i)
      return { id, startRect: rect, lastRect: rect }
    })
    dragRef.current = { primaryId: widget.id, startX: e.clientX, startY: e.clientY, moved: false, toggle, items }
    document.addEventListener('mousemove', handleDragMove)
    document.addEventListener('mouseup', handleDragEnd)
  }

  function handleDragMove(e: MouseEvent) {
    const d = dragRef.current
    if (!d) return
    // clientX/Y deltas are real screen pixels, but the rect being dragged lives in the canvas's own
    // (unscaled) coordinate space - dividing by zoom converts one to the other, so a 10px mouse move drags
    // a widget by 10 canvas-px at 100% zoom but only 5 canvas-px at 200% zoom, matching what the cursor
    // visually tracks either way.
    const dx = (e.clientX - d.startX) / zoom
    const dy = (e.clientY - d.startY) / zoom
    if (Math.abs(dx) > DRAG_THRESHOLD_PX || Math.abs(dy) > DRAG_THRESHOLD_PX) d.moved = true
    if (!d.moved) return
    d.items.forEach((it) => {
      it.lastRect = { ...it.startRect, posX: Math.max(0, it.startRect.posX + dx), posY: Math.max(0, it.startRect.posY + dy) }
      applyRect(it.id, it.lastRect)
    })
  }

  function handleDragEnd() {
    document.removeEventListener('mousemove', handleDragMove)
    document.removeEventListener('mouseup', handleDragEnd)
    const d = dragRef.current
    dragRef.current = null
    if (!d) return
    if (!d.moved) {
      // A titlebar mousedown+mouseup with no movement in between is just a click - select the widget
      // rather than treating it as a drag or opening the properties panel (that only happens via the
      // widget's own Edit button). Ctrl/Cmd/Shift+click toggles this widget's membership in whatever's
      // already selected instead of replacing the selection outright.
      if (d.toggle) {
        const set = new Set(selectedWidgetIds)
        if (set.has(d.primaryId)) set.delete(d.primaryId)
        else set.add(d.primaryId)
        onSelectionChange(Array.from(set))
      } else {
        onSelectionChange([d.primaryId])
      }
      return
    }
    // pushHistory (and the setState calls inside it) must run outside any setWidgets updater - nesting a
    // different component's setState inside another component's state updater is a React render violation.
    pushHistory({ moves: d.items.map((it) => ({ widgetId: it.id, prev: it.startRect, next: it.lastRect })) })
    d.items.forEach((it) => persistPosition(it.id))
  }

  function handleResizeStart(e: React.MouseEvent, widget: Widget, index: number) {
    e.stopPropagation()
    const rect = effectiveRect(widget, index)
    const { minWidth, minHeight } = minSizeFor(widget.chartType)
    resizeRef.current = { id: widget.id, startX: e.clientX, startY: e.clientY, startRect: rect, lastRect: rect, moved: false, minWidth, minHeight }
    document.addEventListener('mousemove', handleResizeMove)
    document.addEventListener('mouseup', handleResizeEnd)
  }

  function handleResizeMove(e: MouseEvent) {
    const r = resizeRef.current
    if (!r) return
    const dx = (e.clientX - r.startX) / zoom
    const dy = (e.clientY - r.startY) / zoom
    if (Math.abs(dx) > DRAG_THRESHOLD_PX || Math.abs(dy) > DRAG_THRESHOLD_PX) r.moved = true
    if (!r.moved) return
    r.lastRect = { ...r.startRect, width: Math.max(r.minWidth, r.startRect.width + dx), height: Math.max(r.minHeight, r.startRect.height + dy) }
    applyRect(r.id, r.lastRect)
  }

  function handleResizeEnd() {
    document.removeEventListener('mousemove', handleResizeMove)
    document.removeEventListener('mouseup', handleResizeEnd)
    const r = resizeRef.current
    resizeRef.current = null
    if (!r || !r.moved) return
    pushHistory({ moves: [{ widgetId: r.id, prev: r.startRect, next: r.lastRect }] })
    persistPosition(r.id)
  }

  const autoHeight = widgets.reduce((max, w, i) => {
    const rect = effectiveRect(w, i)
    return Math.max(max, rect.posY + rect.height + 40)
  }, 500)
  // A page with an explicit canvas size (set via Page Settings > Style) gets a fixed-size box instead of
  // auto-fitting to its widgets - useful for a print/screen-shaped page rather than a free-scrolling one.
  const hasFixedSize = page?.canvasWidth != null && page?.canvasHeight != null
  const canvasStyle: React.CSSProperties = hasFixedSize
    ? { width: page!.canvasWidth!, height: page!.canvasHeight!, maxWidth: '100%' }
    : { height: autoHeight }
  if (page?.backgroundColor) {
    canvasStyle.backgroundColor = page.backgroundColor
  }

  return (
    <div className="dashboard-canvas-wrap">
      {/* Fixed, clipped viewport (unlike the browser's own document scroll) so the canvas can be panned/
       * zoomed like the ER Diagram page - mousewheel to zoom (toward the cursor), drag empty background to
       * pan. Needed now that the widget-properties/theme panels float over the canvas instead of reserving
       * space for themselves, so a widget hidden behind one of them can be brought back into view. */}
      <div className="dashboard-canvas-viewport" ref={viewportRef}>
        <div
          className="dashboard-canvas"
          style={{ ...canvasStyle, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}
          onMouseDown={handlePanStart}
        >
          {widgets.map((w, i) => {
            const rect = effectiveRect(w, i)
            return (
              <div
                key={w.id}
                className={`canvas-widget${selectedWidgetIds.includes(w.id) ? ' canvas-widget-selected' : ''}`}
                style={{ left: rect.posX, top: rect.posY, width: rect.width, height: rect.height }}
              >
                <div className="canvas-widget-titlebar" style={{ height: TITLEBAR_HEIGHT }} onMouseDown={(e) => handleDragStart(e, w, i)} title="Drag to move">
                  ⠿⠿
                </div>
                <div className="canvas-widget-body">
                  <WidgetCard
                    connectionId={connectionId}
                    widget={w}
                    activeFilters={activeFilters}
                    onFilterChange={onFilterChange}
                    onEdit={() => onEdit(w)}
                    onDelete={() => onDelete(w.id)}
                    seriesColors={seriesColors}
                  />
                </div>
                <div className="canvas-resize-handle" onMouseDown={(e) => handleResizeStart(e, w, i)} title="Drag to resize" />
              </div>
            )
          })}
          {widgets.length === 0 && (
            <div className="empty-state">No widgets yet — insert a chart, control, or shape from the toolbar above.</div>
          )}
        </div>
      </div>
    </div>
  )
})

export default DashboardCanvas
