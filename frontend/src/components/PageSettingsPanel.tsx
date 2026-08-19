import { useState } from 'react'
import type { DashboardPage } from '../api/types'

export interface PageSettingsValues {
  name: string
  backgroundColor: string | null
  canvasWidth: number | null
  canvasHeight: number | null
}

interface CanvasPreset {
  key: string
  label: string
  width: number
  height: number
}

const CANVAS_PRESETS: CanvasPreset[] = [
  { key: 'letter-landscape', label: 'US Letter (4:3) — Landscape', width: 1200, height: 900 },
  { key: 'a4-portrait', label: 'A4 (1.41:1) — Portrait', width: 850, height: 1200 },
  { key: 'a4-landscape', label: 'A4 (1.41:1) — Landscape', width: 1200, height: 850 },
  { key: 'screen-portrait', label: 'Screen (16:9) — Portrait', width: 900, height: 1600 },
  { key: 'screen-landscape', label: 'Screen (16:9) — Landscape', width: 1600, height: 900 },
]

function presetKeyFor(width: number | null, height: number | null): string {
  if (width == null || height == null) return 'auto'
  const match = CANVAS_PRESETS.find((p) => p.width === width && p.height === height)
  return match ? match.key : 'custom'
}

/** Looker-Studio-style "Current Page Settings" panel - Setup (page name) and Style (background + canvas
 * size) tabs, opened from the pencil icon next to the active page tab. Canvas size presets are stored as
 * plain pixel width/height on the page; "Auto" (the default for every page today) clears both back to
 * null, letting the canvas keep auto-fitting itself to the widgets like it always has. */
export default function PageSettingsPanel({
  page,
  onSave,
  onClose,
}: {
  page: DashboardPage
  onSave: (values: PageSettingsValues) => Promise<void>
  onClose: () => void
}) {
  const [tab, setTab] = useState<'setup' | 'style'>('setup')
  const [name, setName] = useState(page.name)
  const [useThemeBackground, setUseThemeBackground] = useState(page.backgroundColor == null)
  const [backgroundColor, setBackgroundColor] = useState(page.backgroundColor ?? '#ffffff')
  const [presetKey, setPresetKey] = useState(() => presetKeyFor(page.canvasWidth, page.canvasHeight))
  const [customWidth, setCustomWidth] = useState(String(page.canvasWidth ?? 1200))
  const [customHeight, setCustomHeight] = useState(String(page.canvasHeight ?? 900))
  const [saving, setSaving] = useState(false)

  const selectedPreset = CANVAS_PRESETS.find((p) => p.key === presetKey)

  async function handleSave() {
    if (!name.trim()) return
    setSaving(true)
    try {
      const canvasWidth = presetKey === 'auto' ? null : presetKey === 'custom' ? Number(customWidth) || null : selectedPreset!.width
      const canvasHeight = presetKey === 'auto' ? null : presetKey === 'custom' ? Number(customHeight) || null : selectedPreset!.height
      await onSave({
        name: name.trim(),
        backgroundColor: useThemeBackground ? null : backgroundColor,
        canvasWidth,
        canvasHeight,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-settings-panel">
      <div className="page-settings-header">
        <span className="page-settings-title">✎ Current Page Settings</span>
        <button type="button" className="widget-editor-close" onClick={onClose} title="Close">×</button>
      </div>

      <div className="widget-editor-tabs">
        <button type="button" className={tab === 'setup' ? 'active' : ''} onClick={() => setTab('setup')}>Setup</button>
        <button type="button" className={tab === 'style' ? 'active' : ''} onClick={() => setTab('style')}>Style</button>
      </div>

      {tab === 'setup' && (
        <div className="form-grid">
          <label>
            Page name
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
        </div>
      )}

      {tab === 'style' && (
        <>
          <div className="widget-editor-section">
            <span className="qb-muted">Page background</span>
            <label className="qb-column-checkbox">
              <input type="checkbox" checked={useThemeBackground} onChange={(e) => setUseThemeBackground(e.target.checked)} />
              Use dashboard theme background
            </label>
            {!useThemeBackground && (
              <label>Color<input type="color" value={backgroundColor} onChange={(e) => setBackgroundColor(e.target.value)} /></label>
            )}
          </div>

          <div className="widget-editor-section">
            <span className="qb-muted">Canvas size</span>
            <select value={presetKey} onChange={(e) => setPresetKey(e.target.value)}>
              <option value="auto">Auto — fit to widgets</option>
              {CANVAS_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              <option value="custom">Customise</option>
            </select>
            {presetKey === 'custom' && (
              <div className="form-grid">
                <label>Width (px)<input type="number" min={200} value={customWidth} onChange={(e) => setCustomWidth(e.target.value)} /></label>
                <label>Height (px)<input type="number" min={200} value={customHeight} onChange={(e) => setCustomHeight(e.target.value)} /></label>
              </div>
            )}
          </div>
        </>
      )}

      <div className="form-actions">
        <button onClick={handleSave} disabled={!name.trim() || saving}>{saving ? 'Applying…' : 'Apply'}</button>
      </div>
    </div>
  )
}
