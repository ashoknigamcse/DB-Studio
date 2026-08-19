import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { api } from '../api/client'
import { CONTENT_CHART_TYPES, FILTER_CHART_TYPES } from '../api/types'
import type { DashboardFilterParam, SqlExecutionResult, Widget } from '../api/types'
import WidgetChart from './WidgetChart'
import WidgetContent from './WidgetContent'
import FilterControl from './FilterControl'
import { getContrastBorderColor, getContrastGridColor, getContrastHoverColor, getContrastMutedColor, getContrastTextColor } from '../utils/color'

export default function WidgetCard({
  connectionId,
  widget,
  activeFilters = {},
  onFilterChange,
  onEdit,
  onDelete,
  publicMode = false,
  hideActions,
  seriesColors,
}: {
  connectionId: number
  widget: Widget
  activeFilters?: Record<string, DashboardFilterParam>
  onFilterChange?: (widgetId: number, column: string, param: DashboardFilterParam | null) => void
  onEdit?: () => void
  onDelete?: () => void
  // Fetches data - including filter-control options - via the unauthenticated /api/public/* endpoints
  // instead, for the standalone public dashboard viewer. Implies hideActions unless overridden below.
  publicMode?: boolean
  /** Hides the Edit/Delete chrome without switching to the unauthenticated public API - for an
   * authenticated read-only "preview" of a dashboard (including private ones), as opposed to the actual
   * editor (false, the default there) or the fully-unauthenticated public viewer (true via publicMode).
   * Defaults to whatever publicMode is, so existing callers don't need to pass this explicitly. */
  hideActions?: boolean
  /** The dashboard theme's data-series color rotation (from its palette preset, if any) - passed through to
   * WidgetChart untouched. */
  seriesColors?: string[]
}) {
  const hideActionsResolved = hideActions ?? publicMode
  const isContent = CONTENT_CHART_TYPES.includes(widget.chartType)
  const isFilter = FILTER_CHART_TYPES.includes(widget.chartType)
  const isData = !isContent && !isFilter
  const isTable = widget.chartType === 'TABLE'
  const dataPath = publicMode ? `/public/widgets/${widget.id}/data` : `/widgets/${widget.id}/data`

  const [data, setData] = useState<SqlExecutionResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(isData)
  // Current page's row offset - only meaningful for TABLE widgets, which page through results instead
  // of always showing just the first rowLimit rows. Reset to 0 whenever the underlying query changes.
  const [offset, setOffset] = useState(0)

  // Only send filters whose column this widget's own result set actually has - avoids errors
  // on widgets pulling from an unrelated table/query.
  const applicableFilters = data
    ? Object.values(activeFilters).filter((f) => data.columns.includes(f.column))
    : []
  const applicableKey = JSON.stringify(applicableFilters)

  // Everything that changes what SQL the backend runs for this widget - editing any of these in the
  // properties panel (same widget id) must trigger a refetch, not just creating a brand-new widget.
  const dataConfigKey = JSON.stringify({
    dataSourceType: widget.dataSourceType,
    tableSchema: widget.tableSchema,
    tableName: widget.tableName,
    savedQueryId: widget.savedQueryId,
    filters: widget.filters,
    sortColumn: widget.sortColumn,
    sortDirection: widget.sortDirection,
    rowLimit: widget.rowLimit,
    blendSourceType: widget.blendSourceType,
    blendTableSchema: widget.blendTableSchema,
    blendTableName: widget.blendTableName,
    blendSavedQueryId: widget.blendSavedQueryId,
    blendKey: widget.blendKey,
    blendForeignKey: widget.blendForeignKey,
  })

  useEffect(() => {
    if (!isData) return
    setLoading(true)
    setError(null)
    setOffset(0)
    api.post(dataPath, isTable ? { offset: 0 } : {})
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load widget data'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widget.id, isData, dataConfigKey])

  useEffect(() => {
    // Runs whenever this widget's applicable filters change, including back to none (e.g. picking "(all)"
    // in a dropdown) - it must still re-fetch in that case to drop the filter, not just when adding one.
    // The `!data` guard above already prevents a spurious duplicate fetch on first mount (data is still
    // null on that render pass), so there's no need to also skip on an empty filter set here.
    if (!isData || !data) return
    const filtersToSend = Object.values(activeFilters).filter((f) => data.columns.includes(f.column))
    setOffset(0)
    api.post(dataPath, isTable ? { filters: filtersToSend, offset: 0 } : { filters: filtersToSend })
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Filtered load failed'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicableKey])

  function goToPage(newOffset: number) {
    setLoading(true)
    setError(null)
    const filtersToSend = data ? Object.values(activeFilters).filter((f) => data.columns.includes(f.column)) : []
    api.post(dataPath, { filters: filtersToSend, offset: newOffset })
      .then((res) => { setData(res.data); setOffset(newOffset) })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load page'))
      .finally(() => setLoading(false))
  }

  // Every non-data widget renders bare - text, images, URL embeds, shapes, and filter controls all sit
  // directly on the canvas with no title bar/border/background, matching Looker Studio (only actual
  // charts/tables get a title header - a text caption or an inserted image never shows "Text"/"Image"
  // written above it). Edit/Delete surface only on hover instead of taking up permanent chrome.
  // KPI ("Scorecard"/big-number) widgets join this group too - visually they're just a number and a label,
  // no different from a text caption, so the same fixed title bar + 200px card floor that a bar chart
  // legitimately needs was mostly wasted empty space around them.
  const isBare = isContent || isFilter || widget.chartType === 'KPI'

  // A widget's own Style-tab background/font color overrides the dashboard-wide "Widget background" theme
  // pick, same as a page's own background overrides the dashboard's - set as an inline style so it always
  // wins over the .widget-card/.widget-card-bare stylesheet rules regardless of specificity. Always set the
  // --widget-* custom properties (so descendants - table cells, chart colors, and for bare widgets the
  // pill controls themselves via their own var(--widget-bg, ...) rules - pick it up), but only paint the
  // literal background/color directly onto .widget-card for non-bare widgets: a bare filter/content
  // widget's wrapper spans its entire canvas box (for layout), so giving IT a literal background paints a
  // rectangle behind the actual (smaller, rounded) pill control instead of just tinting the pill.
  const styleOverride = widget.style
  const overrideBg = styleOverride?.backgroundColor || undefined
  const overrideFontColor = styleOverride?.fontColor || (overrideBg ? getContrastTextColor(overrideBg) : undefined)
  const cardStyle: CSSProperties & Record<string, string | number> = {}
  if (overrideBg) {
    if (!isBare) cardStyle.background = overrideBg
    cardStyle['--widget-bg'] = overrideBg
    cardStyle['--widget-border'] = getContrastBorderColor(overrideBg) ?? ''
    cardStyle['--widget-muted'] = getContrastMutedColor(overrideBg) ?? ''
    cardStyle['--widget-grid'] = getContrastGridColor(overrideBg) ?? ''
    cardStyle['--widget-hover'] = getContrastHoverColor(overrideBg) ?? ''
  }
  if (overrideFontColor) {
    if (!isBare) cardStyle.color = overrideFontColor
    cardStyle['--widget-fg'] = overrideFontColor
  }
  if (styleOverride?.fontSize) cardStyle.fontSize = styleOverride.fontSize

  return (
    <div className={`widget-card ${isBare ? 'widget-card-bare' : ''}`} style={cardStyle}>
      {!isBare && (
        <div className="widget-card-header">
          <h3>{widget.title}</h3>
          {!hideActionsResolved && (
            <div className="widget-card-actions">
              <button onClick={onEdit}>Edit</button>
              <button onClick={onDelete}>Delete</button>
            </div>
          )}
        </div>
      )}
      {isBare && !hideActionsResolved && (
        <div className="widget-card-bare-actions">
          <button onClick={onEdit}>Edit</button>
          <button onClick={onDelete}>Delete</button>
        </div>
      )}
      <div className="widget-card-body">
        {isContent && <WidgetContent chartType={widget.chartType} content={widget.content} />}

        {isFilter && onFilterChange && (
          <FilterControl
            connectionId={connectionId}
            widget={widget}
            onChange={(param) => onFilterChange(widget.id, widget.xColumn!, param)}
            publicMode={publicMode}
          />
        )}

        {isData && (
          <>
            {loading && <div className="empty-state">Loading…</div>}
            {error && <div className="error-text">{error}</div>}
            {data && !loading && (
              <WidgetChart
                chartType={widget.chartType}
                xColumn={widget.xColumn}
                yColumns={widget.yColumns}
                maxValue={widget.maxValue}
                data={data}
                style={widget.style}
                seriesColors={seriesColors}
                tableOffset={offset}
                tablePager={isTable ? (
                  <div className="widget-table-pager">
                    <button type="button" disabled={offset === 0 || loading} onClick={() => goToPage(Math.max(0, offset - widget.rowLimit))}>‹</button>
                    <span>Page {Math.floor(offset / widget.rowLimit) + 1}</span>
                    <button type="button" disabled={!data.truncated || loading} onClick={() => goToPage(offset + widget.rowLimit)}>›</button>
                  </div>
                ) : undefined}
              />
            )}
            {applicableFilters.length > 0 && (
              <div className="widget-filter-badge">filtered by {applicableFilters.map((f) => f.column).join(', ')}</div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
