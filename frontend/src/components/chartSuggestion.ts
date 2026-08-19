import type { ChartType } from '../api/types'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}:\d{2}.*)?$/

/** Auto-suggest a chart type from a small data preview - the user can always override it. */
export function suggestChartType(rows: unknown[][], columns: string[], xColumn: string, yColumns: string[]): ChartType {
  if (yColumns.length === 1 && rows.length <= 1) {
    return 'KPI'
  }
  const xIndex = columns.indexOf(xColumn)
  if (xIndex >= 0) {
    const sampleValues = rows.slice(0, 5).map((r) => r[xIndex])
    const looksLikeDate = sampleValues.length > 0 && sampleValues.every((v) => v != null && DATE_PATTERN.test(String(v)))
    if (looksLikeDate) {
      return 'LINE'
    }
  }
  if (yColumns.length >= 1 && xColumn) {
    return 'BAR'
  }
  return 'TABLE'
}
