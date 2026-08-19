import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import type { Dashboard, DashboardFilterParam, DashboardPage, DashboardTheme, Widget, WidgetRequest } from '../api/types'
import DashboardCanvas, { defaultWidgetPosition, defaultWidgetSize } from '../components/DashboardCanvas'
import type { DashboardCanvasHandle } from '../components/DashboardCanvas'
import WidgetEditor from '../components/WidgetEditor'
import Ribbon from '../components/Ribbon'
import type { RibbonTabDef } from '../components/Ribbon'
import { buildChartRibbonTabs } from '../components/RibbonToolbar'
import PageSettingsPanel from '../components/PageSettingsPanel'
import { getContrastBorderColor, getContrastGridColor, getContrastHoverColor, getContrastMutedColor, getContrastTextColor } from '../utils/color'
import { THEME_PALETTES, paletteToTheme } from '../utils/palettes'
import { SERIES_COLORS } from '../components/WidgetChart'
import { deleteCustomTheme, loadCustomThemes, saveCustomTheme } from '../utils/customThemes'
import type { CustomTheme } from '../utils/customThemes'
import { CONTENT_CHART_TYPES, COUNT_DEFAULT_TYPES, defaultContentFor } from '../components/widgetTypes'
import type { ChartVariant } from '../components/widgetTypes'

const FONT_OPTIONS = [
  { value: '', label: 'Default' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Courier New", monospace', label: 'Courier New' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
]

// How far (canvas px) a pasted widget is nudged from its copied source's position, so pasting onto the
// same page it was copied from doesn't stack it exactly on top of the original.
const PASTE_OFFSET = 24

// Ctrl/Cmd+C/X/V should only drive widget cut/copy/paste when the user isn't actively typing somewhere -
// otherwise it'd hijack normal text copy/paste inside a widget's title field, a filter value input, the
// custom-text template box, etc.
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable
}

function widgetToRequest(w: Widget): WidgetRequest {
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

export default function DashboardDetailPage() {
  const { dashboardId } = useParams()
  const navigate = useNavigate()
  const canvasRef = useRef<DashboardCanvasHandle>(null)
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [pages, setPages] = useState<DashboardPage[]>([])
  const [activePageId, setActivePageId] = useState<number | null>(null)
  const [widgets, setWidgets] = useState<Widget[]>([])
  // A plain click on a widget only selects it (highlight + Cut/Copy/keyboard-shortcut target) - the
  // properties panel is a separate, deliberate action (the widget's own Edit button, or inserting a brand
  // new widget) tracked by editingWidgetId below, not a side effect of merely clicking the widget.
  // Multiple widgets can be selected at once (marquee drag, shift+drag, ctrl+click - see DashboardCanvas),
  // so this is a list rather than a single id; the properties panel still only ever targets one widget.
  const [selectedWidgetIds, setSelectedWidgetIds] = useState<number[]>([])
  const [editingWidgetId, setEditingWidgetId] = useState<number | null>(null)
  // Session-only (not persisted) - the request shape of every widget currently selected at the moment of a
  // Copy/Cut, ready to replay via POST wherever the user pastes it.
  const [clipboardWidgets, setClipboardWidgets] = useState<WidgetRequest[]>([])
  const [error, setError] = useState<string | null>(null)
  const [themeOpen, setThemeOpen] = useState(false)
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false)
  const [sharingOpen, setSharingOpen] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [themeDraft, setThemeDraft] = useState<DashboardTheme>({})
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>(() => loadCustomThemes())
  // Mirrors DashboardCanvas's own internal zoom/undo-redo state, so its controls can render up in the
  // page-tabs row (see below) instead of a separate toolbar strip that used to sit right above the canvas.
  const [zoomPercent, setZoomPercent] = useState(100)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [busy, setBusy] = useState(false)
  // Keyed by "widgetId:column" so multiple filter controls targeting the same column don't clobber each other.
  const [activeFilters, setActiveFilters] = useState<Record<string, DashboardFilterParam>>({})

  const selectedWidgets = widgets.filter((w) => selectedWidgetIds.includes(w.id))
  const editingWidget = widgets.find((w) => w.id === editingWidgetId) ?? null
  const activePage = pages.find((p) => p.id === activePageId) ?? null

  function loadDashboard() {
    if (!dashboardId) return
    api.get(`/dashboards/${dashboardId}`).then((res) => {
      setDashboard(res.data)
      setThemeDraft(res.data.theme ?? {})
    }).catch((err) => setError(err.message))
  }

  function loadPages(preferPageId?: number) {
    if (!dashboardId) return
    api.get(`/dashboards/${dashboardId}/pages`).then((res) => {
      const loaded: DashboardPage[] = res.data
      setPages(loaded)
      const next = preferPageId && loaded.some((p) => p.id === preferPageId) ? preferPageId : loaded[0]?.id ?? null
      setActivePageId(next)
    }).catch((err) => setError(err.message))
  }

  useEffect(() => { loadDashboard(); loadPages() }, [dashboardId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSelectedWidgetIds([])
    setEditingWidgetId(null)
    if (!activePageId) { setWidgets([]); return }
    api.get(`/pages/${activePageId}/widgets`).then((res) => setWidgets(res.data)).catch((err) => setError(err.message))
  }, [activePageId])

  function refreshWidgets() {
    if (!activePageId) return
    api.get(`/pages/${activePageId}/widgets`).then((res) => setWidgets(res.data)).catch(() => {})
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || isEditableTarget(e.target)) return
      const key = e.key.toLowerCase()
      if (key === 'c' && selectedWidgets.length > 0) { e.preventDefault(); handleCopyWidget() }
      else if (key === 'x' && selectedWidgets.length > 0) { e.preventDefault(); handleCutWidget() }
      else if (key === 'v' && clipboardWidgets.length > 0) { e.preventDefault(); handlePasteWidget() }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWidgets, clipboardWidgets, activePageId])

  // Insert-first workflow (matches Looker Studio): clicking a chart/control/shape type in the toolbar
  // creates it immediately with sensible defaults, selects it, and the left panel opens for configuring
  // its data source and data points - no separate "new widget" modal step.
  async function insertWidget(variant: ChartVariant) {
    if (!activePageId) return
    const { chartType, label, presetStyle } = variant
    const isContent = CONTENT_CHART_TYPES.includes(chartType)
    const size = defaultWidgetSize(chartType)
    const position = canvasRef.current?.getCenterPosition(size.width, size.height) ?? defaultWidgetPosition(widgets.length, chartType)
    const req: WidgetRequest = {
      title: label,
      chartType,
      dataSourceType: isContent ? null : 'TABLE',
      tableSchema: null,
      tableName: null,
      savedQueryId: null,
      xColumn: null,
      yColumns: [],
      maxValue: null,
      aggregate: COUNT_DEFAULT_TYPES.includes(chartType) ? 'COUNT' : 'NONE',
      content: defaultContentFor(chartType),
      rowLimit: 100,
      sortOrder: 0,
      ...position,
      ...size,
      filters: [],
      sortColumn: null,
      sortDirection: null,
      style: presetStyle ?? null,
      blendSourceType: null,
      blendTableSchema: null,
      blendTableName: null,
      blendSavedQueryId: null,
      blendKey: null,
      blendForeignKey: null,
      extraBlends: [],
      bucketRanges: [],
    }
    const res = await api.post(`/pages/${activePageId}/widgets`, req)
    refreshWidgets()
    setSelectedWidgetIds([res.data.id])
    setEditingWidgetId(res.data.id)
  }

  async function handleWidgetSaved(req: WidgetRequest, widgetId: number | null) {
    if (widgetId) {
      await api.put(`/widgets/${widgetId}`, req)
    } else if (activePageId) {
      const size = defaultWidgetSize(req.chartType)
      const position = canvasRef.current?.getCenterPosition(req.width ?? size.width, req.height ?? size.height) ?? defaultWidgetPosition(widgets.length, req.chartType)
      const placed = req.posX == null ? { ...req, ...position, width: req.width ?? size.width, height: req.height ?? size.height } : req
      const res = await api.post(`/pages/${activePageId}/widgets`, placed)
      setSelectedWidgetIds([res.data.id])
      setEditingWidgetId(res.data.id)
    }
    refreshWidgets()
  }

  // Shared by the actual Delete action and Cut (which removes the widget immediately, same as Delete,
  // just without the confirmation prompt - cutting is a deliberate "move" gesture, not a destructive one).
  function removeWidgetLocally(id: number) {
    setActiveFilters((prev) => {
      const next = { ...prev }
      Object.keys(next).forEach((key) => { if (key.startsWith(`${id}:`)) delete next[key] })
      return next
    })
    setWidgets((prev) => prev.filter((w) => w.id !== id))
    setSelectedWidgetIds((prev) => prev.filter((x) => x !== id))
    setEditingWidgetId((prev) => (prev === id ? null : prev))
  }

  async function handleDeleteWidget(id: number) {
    if (!confirm('Delete this widget?')) return
    await api.delete(`/widgets/${id}`)
    removeWidgetLocally(id)
  }

  // Copy snapshots every currently-selected widget's own request shape into the clipboard, unaffected by
  // any live edits made afterward. Cut does the same, then removes them all immediately (no confirm - see
  // above). Paste re-creates all of them on whichever page is currently active - which may be a different
  // page (or, since clipboardWidgets is plain component state, still valid after switching pages) - each
  // nudged a little off its original spot so a same-page paste doesn't land exactly on top of the source.
  function handleCopyWidget() {
    if (selectedWidgets.length > 0) setClipboardWidgets(selectedWidgets.map(widgetToRequest))
  }

  async function handleCutWidget() {
    if (selectedWidgets.length === 0) return
    const ids = selectedWidgets.map((w) => w.id)
    setClipboardWidgets(selectedWidgets.map(widgetToRequest))
    await Promise.all(ids.map((id) => api.delete(`/widgets/${id}`)))
    ids.forEach(removeWidgetLocally)
  }

  async function handlePasteWidget() {
    if (clipboardWidgets.length === 0 || !activePageId) return
    const createdIds: number[] = []
    for (const clipboardWidget of clipboardWidgets) {
      const req: WidgetRequest = {
        ...clipboardWidget,
        posX: clipboardWidget.posX != null ? clipboardWidget.posX + PASTE_OFFSET : null,
        posY: clipboardWidget.posY != null ? clipboardWidget.posY + PASTE_OFFSET : null,
      }
      const res = await api.post(`/pages/${activePageId}/widgets`, req)
      createdIds.push(res.data.id)
    }
    refreshWidgets()
    setSelectedWidgetIds(createdIds)
  }

  function handleFilterChange(widgetId: number, column: string, param: DashboardFilterParam | null) {
    const key = `${widgetId}:${column}`
    setActiveFilters((prev) => {
      const next = { ...prev }
      if (param) next[key] = param
      else delete next[key]
      return next
    })
  }

  async function handleAddPage() {
    if (!dashboardId) return
    const name = prompt('New page name?', `Page ${pages.length + 1}`)
    if (!name) return
    const res = await api.post(`/dashboards/${dashboardId}/pages`, { name })
    loadPages(res.data.id)
  }

  async function handlePageSettingsSave(page: DashboardPage, values: { name: string; backgroundColor: string | null; canvasWidth: number | null; canvasHeight: number | null }) {
    await api.put(`/pages/${page.id}`, { ...values, sortOrder: page.sortOrder })
    loadPages(page.id)
  }

  async function handleDeletePage(page: DashboardPage) {
    if (pages.length <= 1) {
      alert('A dashboard needs at least one page.')
      return
    }
    if (!confirm(`Delete page "${page.name}" and all its widgets?`)) return
    await api.delete(`/pages/${page.id}`)
    loadPages()
  }

  async function handleSaveTheme() {
    if (!dashboard) return
    const res = await api.put(`/dashboards/${dashboard.id}`, { name: dashboard.name, theme: themeDraft })
    setDashboard(res.data)
    setThemeOpen(false)
  }

  function handleSaveCustomTheme() {
    const name = prompt('Save current theme as…')
    if (!name || !name.trim()) return
    setCustomThemes(saveCustomTheme(name.trim(), themeDraft))
  }

  function handleDeleteCustomTheme(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Delete this saved theme?')) return
    setCustomThemes(deleteCustomTheme(id))
  }

  async function handleToggleVisibility(next: 'PRIVATE' | 'PUBLIC') {
    if (!dashboard) return
    const res = await api.put(`/dashboards/${dashboard.id}`, { name: dashboard.name, theme: dashboard.theme, visibility: next })
    setDashboard(res.data)
  }

  async function handleRenameDashboard() {
    if (!dashboard) return
    const name = prompt('Rename dashboard', dashboard.name)
    if (!name || name === dashboard.name) return
    const res = await api.put(`/dashboards/${dashboard.id}`, { name, theme: dashboard.theme })
    setDashboard(res.data)
  }

  async function handleDeleteDashboard() {
    if (!dashboard) return
    if (!confirm(`Delete dashboard "${dashboard.name}" and all its pages/widgets?`)) return
    await api.delete(`/dashboards/${dashboard.id}`)
    navigate('/dashboards')
  }

  // Clones the dashboard's name/theme, every page (in order), and every widget on each page - including
  // its saved layout - by replaying the same create calls used elsewhere in this page against a new dashboard.
  async function handleDuplicateDashboard() {
    if (!dashboard) return
    setBusy(true)
    setError(null)
    try {
      const created = await api.post(`/connections/${dashboard.connectionId}/dashboards`, { name: `${dashboard.name} (copy)` })
      const newDashboardId = created.data.id
      if (dashboard.theme) {
        await api.put(`/dashboards/${newDashboardId}`, { name: created.data.name, theme: dashboard.theme })
      }
      const newPagesRes = await api.get(`/dashboards/${newDashboardId}/pages`)
      const defaultPageId = newPagesRes.data[0].id

      for (let i = 0; i < pages.length; i++) {
        const srcPage = pages[i]
        let destPageId: number
        if (i === 0) {
          await api.put(`/pages/${defaultPageId}`, {
            name: srcPage.name,
            sortOrder: 0,
            backgroundColor: srcPage.backgroundColor,
            canvasWidth: srcPage.canvasWidth,
            canvasHeight: srcPage.canvasHeight,
          })
          destPageId = defaultPageId
        } else {
          const pageRes = await api.post(`/dashboards/${newDashboardId}/pages`, { name: srcPage.name })
          destPageId = pageRes.data.id
          await api.put(`/pages/${destPageId}`, {
            name: srcPage.name,
            sortOrder: i,
            backgroundColor: srcPage.backgroundColor,
            canvasWidth: srcPage.canvasWidth,
            canvasHeight: srcPage.canvasHeight,
          })
        }
        const srcWidgets = await api.get(`/pages/${srcPage.id}/widgets`)
        for (const w of srcWidgets.data as Widget[]) {
          await api.post(`/pages/${destPageId}/widgets`, widgetToRequest(w))
        }
      }
      navigate(`/dashboards/${newDashboardId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplicate failed')
    } finally {
      setBusy(false)
    }
  }

  if (!dashboard) {
    return error ? <div className="error-text">{error}</div> : <div className="empty-state">Loading…</div>
  }

  const widgetBg = dashboard.theme?.widgetBackgroundColor || undefined
  // Only set these when a custom widget background is actually chosen - each CSS rule has its own distinct
  // hardcoded fallback (e.g. the header's #d5d9e0 vs. the card body's #cbd2dc), and forcing one uniform
  // value here even when the feature is unused would subtly change the look for every dashboard that never
  // opted into it.
  const themeVars = {
    '--dash-accent': dashboard.theme?.accentColor || undefined,
    '--dash-bg': dashboard.theme?.backgroundColor || undefined,
    '--widget-bg': widgetBg,
    '--widget-fg': widgetBg ? getContrastTextColor(widgetBg) : undefined,
    '--widget-border': getContrastBorderColor(widgetBg),
    '--widget-muted': getContrastMutedColor(widgetBg),
    '--widget-grid': getContrastGridColor(widgetBg),
    '--widget-hover': getContrastHoverColor(widgetBg),
    fontFamily: dashboard.theme?.fontFamily || undefined,
  } as React.CSSProperties

  const chromeTabs: RibbonTabDef[] = [
    {
      id: 'file', label: 'File', groups: [{
        title: 'Dashboard', items: [
          { id: 'rename', label: 'Rename', icon: '✎', onClick: handleRenameDashboard },
          { id: 'duplicate', label: busy ? 'Duplicating…' : 'Duplicate', icon: '⧉', onClick: handleDuplicateDashboard, disabled: busy },
          { id: 'delete', label: 'Delete', icon: '🗑', onClick: handleDeleteDashboard, danger: true },
          { id: 'back', label: 'Back', icon: '←', onClick: () => navigate('/dashboards') },
        ],
      }],
    },
    {
      id: 'edit', label: 'Edit', groups: [
        {
          title: 'Actions', items: [
            { id: 'undo', label: 'Undo', icon: '↶', onClick: () => canvasRef.current?.undo() },
            { id: 'redo', label: 'Redo', icon: '↷', onClick: () => canvasRef.current?.redo() },
          ],
        },
        {
          title: 'Clipboard', items: [
            { id: 'cut', label: 'Cut', icon: '✂', onClick: handleCutWidget, disabled: selectedWidgets.length === 0 },
            { id: 'copy', label: 'Copy', icon: '⧉', onClick: handleCopyWidget, disabled: selectedWidgets.length === 0 },
            { id: 'paste', label: 'Paste', icon: '📋', onClick: handlePasteWidget, disabled: clipboardWidgets.length === 0 },
          ],
        },
      ],
    },
    {
      id: 'insert', label: 'Insert', groups: [{
        title: 'Page', items: [
          { id: 'add-page', label: '+ Page', icon: '📄', onClick: handleAddPage },
        ],
      }],
    },
    {
      id: 'view', label: 'View', groups: [{
        title: 'Panels', items: [
          { id: 'theme-panel', label: themeOpen ? 'Hide Theme' : 'Show Theme', icon: '🎨', onClick: () => setThemeOpen((o) => !o) },
        ],
      }],
    },
    ...buildChartRibbonTabs(insertWidget),
  ]

  return (
    <div className="dashboard-detail-page" style={themeVars}>
      <div className="dashboard-detail-header">
        <h2>{dashboard.name}</h2>
        <div className="dashboard-toolbar">
          <span className={`visibility-badge visibility-badge-${dashboard.visibility.toLowerCase()}`}>
            {dashboard.visibility === 'PUBLIC' ? '🌐 Public' : '🔒 Private'}
          </span>
          <button onClick={() => { setSharingOpen((o) => !o); setLinkCopied(false) }}>🔗 Sharing</button>
          <button onClick={() => setThemeOpen((o) => !o)}>🎨 Theme</button>
        </div>
      </div>

      <Ribbon tabs={chromeTabs} defaultTabId="charts" />

      {sharingOpen && (
        <div className="theme-panel sharing-panel">
          <div className="sharing-visibility-choice">
            <label className="qb-column-checkbox">
              <input type="radio" name="visibility" checked={dashboard.visibility === 'PRIVATE'} onChange={() => handleToggleVisibility('PRIVATE')} />
              🔒 Private — only signed-in users can open this dashboard
            </label>
            <label className="qb-column-checkbox">
              <input type="radio" name="visibility" checked={dashboard.visibility === 'PUBLIC'} onChange={() => handleToggleVisibility('PUBLIC')} />
              🌐 Public — anyone with the link can view it, live, without signing in
            </label>
          </div>
          {dashboard.visibility === 'PUBLIC' && (
            <div className="sharing-link-row">
              <input readOnly value={`${window.location.origin}/public/dashboards/${dashboard.id}`} onFocus={(e) => e.target.select()} />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/public/dashboards/${dashboard.id}`)
                  setLinkCopied(true)
                }}
              >
                {linkCopied ? 'Copied!' : 'Copy link'}
              </button>
              <span className="qb-muted">Also listed in the public gallery on the login page. Filter controls won't be usable by public visitors — only the charts/tables/content.</span>
            </div>
          )}
          <button onClick={() => setSharingOpen(false)}>Close</button>
        </div>
      )}

      <div className="page-tabs">
        {pages.map((p) => (
          <div key={p.id} className="page-tab-group">
            <button className={p.id === activePageId ? 'active' : ''} onClick={() => setActivePageId(p.id)}>{p.name}</button>
            {p.id === activePageId && (
              <>
                <button onClick={() => setPageSettingsOpen(true)} title="Page settings">✎</button>
                <button onClick={() => handleDeletePage(p)} title="Delete page">×</button>
              </>
            )}
          </div>
        ))}
        <button onClick={handleAddPage}>+ Page</button>

        <div className="canvas-toolbar">
          <button type="button" onClick={() => canvasRef.current?.undo()} disabled={!canUndo} title="Undo (Ctrl+Z)">↶ Undo</button>
          <button type="button" onClick={() => canvasRef.current?.redo()} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">↷ Redo</button>
          <div className="canvas-zoom-controls">
            <button type="button" onClick={() => canvasRef.current?.zoomOut()} title="Zoom out">−</button>
            <button type="button" className="canvas-zoom-reset" onClick={() => canvasRef.current?.resetZoom()} title="Reset zoom">{zoomPercent}%</button>
            <button type="button" onClick={() => canvasRef.current?.zoomIn()} title="Zoom in">+</button>
          </div>
        </div>
      </div>

      {pageSettingsOpen && activePage && (
        <PageSettingsPanel
          page={activePage}
          onSave={(values) => handlePageSettingsSave(activePage, values)}
          onClose={() => setPageSettingsOpen(false)}
        />
      )}

      {error && <div className="error-text">{error}</div>}

      <div className="dashboard-designer-layout">
        {editingWidget && (
          <aside className="dashboard-props-panel">
            <WidgetEditor
              key={editingWidget.id}
              connectionId={dashboard.connectionId}
              existing={editingWidget}
              onSaved={handleWidgetSaved}
              onCancel={() => setEditingWidgetId(null)}
              onDelete={() => handleDeleteWidget(editingWidget.id)}
            />
          </aside>
        )}

        <DashboardCanvas
          ref={canvasRef}
          connectionId={dashboard.connectionId}
          widgets={widgets}
          setWidgets={setWidgets}
          activeFilters={activeFilters}
          selectedWidgetIds={selectedWidgetIds}
          onFilterChange={handleFilterChange}
          onSelectionChange={setSelectedWidgetIds}
          onEdit={(w) => { setSelectedWidgetIds([w.id]); setEditingWidgetId(w.id) }}
          onDelete={handleDeleteWidget}
          page={activePage}
          seriesColors={dashboard.theme?.seriesColors}
          onZoomChange={setZoomPercent}
          onHistoryChange={(u, r) => { setCanUndo(u); setCanRedo(r) }}
        />

        {themeOpen && (
          <aside className="theme-side-panel">
            <div className="page-settings-header">
              <span className="page-settings-title">🎨 Theme</span>
              <button type="button" className="widget-editor-close" onClick={() => { setThemeDraft(dashboard.theme ?? {}); setThemeOpen(false) }} title="Close">×</button>
            </div>

            <div className="widget-editor-section" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
              <span className="qb-muted">Palette presets</span>
              <div className="palette-grid">
                {THEME_PALETTES.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    className="palette-swatch"
                    title={`${p.label} (${p.mode})`}
                    onClick={() => setThemeDraft({ ...themeDraft, ...paletteToTheme(p) })}
                  >
                    <span className="palette-swatch-preview" style={{ background: p.backgroundColor }}>
                      <span className="palette-swatch-card" style={{ background: p.widgetBackgroundColor }}>
                        {p.seriesColors.slice(0, 3).map((c, i) => <span key={i} className="palette-swatch-dot" style={{ background: c }} />)}
                      </span>
                    </span>
                    <span className="palette-swatch-label">{p.label}</span>
                  </button>
                ))}
                {customThemes.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="palette-swatch palette-swatch-custom"
                    title={`${t.name} (your saved theme)`}
                    onClick={() => setThemeDraft({ ...themeDraft, ...t.theme })}
                  >
                    <span className="palette-swatch-preview" style={{ background: t.theme.backgroundColor || '#0f1115' }}>
                      <span className="palette-swatch-card" style={{ background: t.theme.widgetBackgroundColor || '#161920' }}>
                        {(t.theme.seriesColors ?? SERIES_COLORS).slice(0, 3).map((c, i) => <span key={i} className="palette-swatch-dot" style={{ background: c }} />)}
                      </span>
                    </span>
                    <span className="palette-swatch-label">{t.name}</span>
                    <span className="palette-swatch-delete" onClick={(e) => handleDeleteCustomTheme(t.id, e)} title="Delete this saved theme">×</span>
                  </button>
                ))}
              </div>
              <div className="theme-panel-actions">
                <button type="button" className="qb-remove-btn" onClick={() => setThemeDraft({})}>Reset to default</button>
                <button type="button" onClick={handleSaveCustomTheme}>Save as custom theme…</button>
              </div>
            </div>

            <div className="widget-editor-section">
              <span className="qb-muted">Series colors</span>
              <span className="qb-muted">Used for chart bars, lines, pie slices, and everything else driven by your data.</span>
              <div className="series-color-row">
                {(themeDraft.seriesColors ?? SERIES_COLORS).map((c, i) => (
                  <input
                    key={i}
                    type="color"
                    value={c}
                    onChange={(e) => {
                      const next = [...(themeDraft.seriesColors ?? SERIES_COLORS)]
                      next[i] = e.target.value
                      setThemeDraft({ ...themeDraft, seriesColors: next })
                    }}
                  />
                ))}
              </div>
              {themeDraft.seriesColors && (
                <button type="button" className="qb-remove-btn" onClick={() => setThemeDraft({ ...themeDraft, seriesColors: undefined })}>
                  Reset series colors
                </button>
              )}
            </div>

            <div className="widget-editor-section">
              <span className="qb-muted">Page</span>
              <div className="form-grid">
                <label>Background<input type="color" value={themeDraft.backgroundColor || '#0f1115'} onChange={(e) => setThemeDraft({ ...themeDraft, backgroundColor: e.target.value })} /></label>
                <label>Accent<input type="color" value={themeDraft.accentColor || '#2563eb'} onChange={(e) => setThemeDraft({ ...themeDraft, accentColor: e.target.value })} /></label>
              </div>
            </div>

            <div className="widget-editor-section">
              <span className="qb-muted">Widgets</span>
              <div className="form-grid">
                <label>Background<input type="color" value={themeDraft.widgetBackgroundColor || '#161920'} onChange={(e) => setThemeDraft({ ...themeDraft, widgetBackgroundColor: e.target.value })} /></label>
              </div>
              <span className="qb-muted">Text color auto-adjusts for contrast against this background. Override it per-widget from that widget's own Style tab.</span>
              {themeDraft.widgetBackgroundColor && (
                <button type="button" className="qb-remove-btn" onClick={() => setThemeDraft({ ...themeDraft, widgetBackgroundColor: undefined })}>
                  Reset widget color
                </button>
              )}
            </div>

            <div className="widget-editor-section">
              <span className="qb-muted">Typography</span>
              <div className="form-grid">
                <label>
                  Font
                  <select value={themeDraft.fontFamily || ''} onChange={(e) => setThemeDraft({ ...themeDraft, fontFamily: e.target.value || undefined })}>
                    {FONT_OPTIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <div className="form-actions">
              <button onClick={handleSaveTheme}>Save Theme</button>
              <button onClick={() => { setThemeDraft(dashboard.theme ?? {}); setThemeOpen(false) }}>Cancel</button>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
