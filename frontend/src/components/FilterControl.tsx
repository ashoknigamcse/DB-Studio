import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { DashboardFilterParam, Widget } from '../api/types'
import PillDropdown from './PillDropdown'

export default function FilterControl({
  connectionId: _connectionId,
  widget,
  onChange,
  publicMode = false,
}: {
  connectionId: number
  widget: Widget
  onChange: (param: DashboardFilterParam | null) => void
  publicMode?: boolean
}) {
  const [options, setOptions] = useState<string[]>([])
  const [selected, setSelected] = useState<string>('')
  const [selectedMulti, setSelectedMulti] = useState<string[]>([])
  const [text, setText] = useState('')
  const [rangeMin, setRangeMin] = useState('')
  const [rangeMax, setRangeMax] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const needsOptions = widget.chartType === 'FILTER_DROPDOWN' || widget.chartType === 'FILTER_CHECKLIST'
  const needsRange = widget.chartType === 'FILTER_RANGE' || widget.chartType === 'FILTER_DATE_RANGE'
  const column = widget.xColumn

  // One endpoint, server-side, handles TABLE/SAVED_QUERY/blended widgets alike - same source-building
  // logic the widget's own chart data uses, so options are always consistent with what's actually filterable.
  useEffect(() => {
    if (!needsOptions || !column) return
    const path = publicMode ? `/public/widgets/${widget.id}/distinct-values` : `/widgets/${widget.id}/distinct-values`
    api.get(path).then((res) => setOptions(res.data.values)).catch(() => {
      // best-effort - leave options empty on failure
    })
  }, [needsOptions, column, widget.id, publicMode])

  // Defaults a range/date-range control's bounds to the data's actual min/max, so it starts showing the
  // real span instead of two blank inputs. Only sets local state (never calls onChange) - the full data
  // range is functionally a no-op filter anyway, and leaving it uncommitted means the "filtered by ..."
  // badge only appears once the user actually narrows the range themselves.
  useEffect(() => {
    if (!needsRange || !column) return
    const path = publicMode ? `/public/widgets/${widget.id}/column-range` : `/widgets/${widget.id}/column-range`
    api.get(path).then((res) => {
      const { min, max } = res.data as { min: string | null; max: string | null }
      if (min == null || max == null) return
      if (widget.chartType === 'FILTER_RANGE') {
        setRangeMin(String(min))
        setRangeMax(String(max))
      } else {
        // DATE input needs "yyyy-MM-dd" - the DB value may be a plain date or a full timestamp string,
        // but both start with that prefix.
        setDateFrom(String(min).slice(0, 10))
        setDateTo(String(max).slice(0, 10))
      }
    }).catch(() => {
      // best-effort - inputs just stay blank on failure
    })
  }, [needsRange, column, widget.id, publicMode, widget.chartType])

  if (!column) {
    return <div className="empty-state">This filter has no target column configured.</div>
  }

  if (widget.chartType === 'FILTER_DROPDOWN') {
    return (
      <PillDropdown
        label={selected ? `${widget.title}: ${selected}` : widget.title}
        tooltip={selected || undefined}
        active={!!selected}
      >
        {(close) => (
          <div className="pill-dropdown-list">
            <button
              type="button"
              className={'pill-dropdown-option' + (selected === '' ? ' selected' : '')}
              onClick={() => { setSelected(''); onChange(null); close() }}
            >
              (all)
            </button>
            {options.map((o) => (
              <button
                key={o}
                type="button"
                className={'pill-dropdown-option' + (selected === o ? ' selected' : '')}
                onClick={() => { setSelected(o); onChange({ column, operator: '=', value: o }); close() }}
              >
                {o}
              </button>
            ))}
            {options.length === 0 && <span className="qb-muted pill-dropdown-empty">No values found.</span>}
          </div>
        )}
      </PillDropdown>
    )
  }

  if (widget.chartType === 'FILTER_CHECKLIST') {
    const checklistLabel = selectedMulti.length === 0
      ? widget.title
      : selectedMulti.length === 1
        ? `${widget.title}: ${selectedMulti[0]}`
        : `${widget.title}: ${selectedMulti[0]}, …(${selectedMulti.length})`
    return (
      <PillDropdown
        label={checklistLabel}
        tooltip={selectedMulti.length > 0 ? selectedMulti.join(', ') : undefined}
        active={selectedMulti.length > 0}
      >
        {() => (
          <div className="pill-dropdown-list filter-checklist">
            {options.map((o) => (
              <label key={o} className="qb-column-checkbox pill-dropdown-option">
                <input
                  type="checkbox"
                  checked={selectedMulti.includes(o)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...selectedMulti, o] : selectedMulti.filter((v) => v !== o)
                    setSelectedMulti(next)
                    onChange(next.length > 0 ? { column, operator: 'IN', values: next } : null)
                  }}
                />
                {o}
              </label>
            ))}
            {options.length === 0 && <span className="qb-muted pill-dropdown-empty">No values found.</span>}
          </div>
        )}
      </PillDropdown>
    )
  }

  if (widget.chartType === 'FILTER_INPUT') {
    return (
      <div className="pill-input-group">
        <span className="pill-input-label">{widget.title}</span>
        <input
          className="pill-input"
          placeholder="Enter a value…"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            onChange(e.target.value ? { column, operator: 'LIKE', value: `%${e.target.value}%` } : null)
          }}
        />
      </div>
    )
  }

  if (widget.chartType === 'FILTER_RANGE') {
    return (
      <div className="pill-input-group">
        <span className="pill-input-label">{widget.title}</span>
        <input className="pill-input pill-input-narrow" type="number" placeholder="min" value={rangeMin} onChange={(e) => {
          setRangeMin(e.target.value)
          applyRange(e.target.value, rangeMax)
        }} />
        <span className="qb-muted">–</span>
        <input className="pill-input pill-input-narrow" type="number" placeholder="max" value={rangeMax} onChange={(e) => {
          setRangeMax(e.target.value)
          applyRange(rangeMin, e.target.value)
        }} />
      </div>
    )
  }

  if (widget.chartType === 'FILTER_DATE_RANGE') {
    return (
      <div className="pill-input-group">
        <span className="pill-input-label">{widget.title}</span>
        <input className="pill-input" type="date" value={dateFrom} onChange={(e) => {
          setDateFrom(e.target.value)
          applyDateRange(e.target.value, dateTo)
        }} />
        <span className="qb-muted">–</span>
        <input className="pill-input" type="date" value={dateTo} onChange={(e) => {
          setDateTo(e.target.value)
          applyDateRange(dateFrom, e.target.value)
        }} />
      </div>
    )
  }

  return null

  function applyRange(min: string, max: string) {
    if (min && max) onChange({ column: column!, operator: 'BETWEEN', values: [Number(min), Number(max)] })
    else onChange(null)
  }

  function applyDateRange(from: string, to: string) {
    if (from && to) onChange({ column: column!, operator: 'BETWEEN', values: [from, to] })
    else onChange(null)
  }
}
