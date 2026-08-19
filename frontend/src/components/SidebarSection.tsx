import { useState, type ReactNode } from 'react'

export default function SidebarSection({
  title,
  defaultOpen = true,
  children,
  actions,
}: {
  title: string
  defaultOpen?: boolean
  children: ReactNode
  actions?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="sidebar-section">
      <div className="sidebar-section-header" onClick={() => setOpen(!open)}>
        <span className={`sidebar-chevron ${open ? 'open' : ''}`}>▸</span>
        <span className="sidebar-section-title">{title}</span>
        {actions && (
          <span className="sidebar-section-actions" onClick={(e) => e.stopPropagation()}>
            {actions}
          </span>
        )}
      </div>
      {open && <div className="sidebar-section-body">{children}</div>}
    </div>
  )
}
