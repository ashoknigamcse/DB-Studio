import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'

/** One clickable tile within a ribbon group - either a chart/control/shape variant (icon from
 * chartIcons.tsx) or a plain app action (Rename, Undo, ...) using a text/emoji glyph as its icon. */
export interface RibbonItem {
  id: string
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}

export interface RibbonGroupDef {
  title: string
  items: RibbonItem[]
}

export interface RibbonTabDef {
  id: string
  label: string
  groups: RibbonGroupDef[]
}

function RibbonGroupView({ group }: { group: RibbonGroupDef }) {
  return (
    <div className="ribbon-group">
      <div className="ribbon-group-tiles">
        {group.items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={'ribbon-tile' + (item.danger ? ' ribbon-tile-danger' : '')}
            title={item.label}
            disabled={item.disabled}
            onClick={item.onClick}
          >
            <span className="ribbon-tile-icon">{item.icon}</span>
            <span className="ribbon-tile-label">{item.label}</span>
          </button>
        ))}
      </div>
      <div className="ribbon-group-title">{group.title}</div>
    </div>
  )
}

/** MS-Office-style tabbed ribbon - a row of tab labels (File/Insert/View/... plus Charts/Controls/Shapes)
 * where only the active tab's groups are shown below, instead of every group being visible at once or
 * hidden behind a per-section dropdown. New tabs (Design, Layout, ...) just append to the `tabs` array. */
export default function Ribbon({ tabs, defaultTabId }: { tabs: RibbonTabDef[]; defaultTabId?: string }) {
  const [activeId, setActiveId] = useState(defaultTabId ?? tabs[0]?.id)
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0]

  return (
    <div className="ribbon">
      <div className="ribbon-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={'ribbon-tab' + (t.id === active?.id ? ' active' : '')}
            onClick={() => setActiveId(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="ribbon-strip">
        {active?.groups.map((g, i) => (
          <Fragment key={g.title}>
            {i > 0 && <div className="ribbon-divider" />}
            <RibbonGroupView group={g} />
          </Fragment>
        ))}
      </div>
    </div>
  )
}
