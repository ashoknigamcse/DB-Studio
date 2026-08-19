import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A compact, rounded "pill" button that opens a small popover panel below it - the toolbar filter-control
 * look (label + chevron, click to reveal options) rather than a full-height native <select>/checkbox list
 * sitting inside its own card.
 *
 * The panel is portaled to document.body and positioned with `fixed` coordinates computed from the
 * trigger's own bounding rect, instead of being an absolutely-positioned child of the pill. A plain
 * absolute-positioned child gets clipped by any ancestor with `overflow: auto/hidden` - here, the widget
 * card's own scrollable body - so without the portal the options list would be squeezed into whatever
 * space happened to be left inside the widget instead of floating freely over the canvas like a normal
 * HTML dropdown. */
export default function PillDropdown({
  label,
  tooltip,
  active,
  children,
}: {
  label: string
  /** Native browser tooltip shown on hover - lets the full selection (e.g. every checked value) stay
   * readable even once the pill's own label is truncated, matching Looker Studio's hover-to-see-all. */
  tooltip?: string
  active?: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number } | null>(null)
  // The panel is portaled to document.body (see below), which puts it outside the widget card's DOM
  // subtree - CSS custom properties only inherit through the real DOM tree, not React's, so var(--widget-bg,
  // ...) etc. would silently fall back to their hardcoded defaults inside the panel even when the trigger
  // right next to it is correctly themed. Reading the trigger's own *resolved* values here and copying them
  // onto the panel keeps the two visually attached regardless of where the color actually came from
  // (widget override, dashboard theme, or neither).
  const [panelVars, setPanelVars] = useState<Record<string, string>>({})
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) setPos({ top: rect.bottom + 6, left: rect.left, minWidth: rect.width })
    if (triggerRef.current) {
      const cs = getComputedStyle(triggerRef.current)
      const vars: Record<string, string> = {}
      for (const name of ['--widget-bg', '--widget-fg', '--widget-border', '--widget-muted', '--widget-hover']) {
        const value = cs.getPropertyValue(name).trim()
        if (value) vars[name] = value
      }
      setPanelVars(vars)
    }

    function handleDocMouseDown(e: MouseEvent) {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    // Closing on scroll/resize avoids the panel drifting away from its trigger once positioned - simpler
    // and more robust than continuously recomputing position while open.
    function handleClose() {
      setOpen(false)
    }

    document.addEventListener('mousedown', handleDocMouseDown)
    window.addEventListener('scroll', handleClose, true)
    window.addEventListener('resize', handleClose)
    return () => {
      document.removeEventListener('mousedown', handleDocMouseDown)
      window.removeEventListener('scroll', handleClose, true)
      window.removeEventListener('resize', handleClose)
    }
  }, [open])

  return (
    <div className="pill-dropdown">
      <button
        ref={triggerRef}
        type="button"
        className={'pill-dropdown-trigger' + (open ? ' open' : '') + (active ? ' active' : '')}
        onClick={() => setOpen((o) => !o)}
        title={tooltip}
      >
        <span className="pill-dropdown-label">{label}</span>
        <span className="pill-dropdown-caret">{open ? '▴' : '▾'}</span>
      </button>
      {open && pos && createPortal(
        <div ref={panelRef} className="pill-dropdown-panel" style={{ top: pos.top, left: pos.left, minWidth: pos.minWidth, ...panelVars }}>
          {children(() => setOpen(false))}
        </div>,
        document.body
      )}
    </div>
  )
}
