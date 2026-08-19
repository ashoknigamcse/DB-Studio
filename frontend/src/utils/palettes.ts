import type { DashboardTheme } from '../api/types'

export interface ThemePalette {
  key: string
  label: string
  mode: 'dark' | 'light'
  backgroundColor: string
  widgetBackgroundColor: string
  accentColor: string
  /** Kept muted/desaturated relative to the series colors below on purpose - chrome shouldn't compete with
   * the data for attention, it's just structure around it. */
  seriesColors: string[]
}

/** Ten built-in "pick one and go" starting points (five dark, five light) for the Theme panel's palette
 * grid - each one sets every color a dashboard actually shows (page/widget background, accent, AND the
 * chart data-series rotation), not just the chrome. Widget text/border/muted/grid all keep deriving
 * automatically from the widget background via utils/color.ts's contrast helpers, so they don't need their
 * own palette entry. Chosen to stay legible and distinct as data colors first - restrained backgrounds,
 * vivid but readable series - rather than for how the palette itself looks as a swatch. */
export const THEME_PALETTES: ThemePalette[] = [
  {
    key: 'midnight', label: 'Midnight', mode: 'dark',
    backgroundColor: '#0f1115', widgetBackgroundColor: '#161920', accentColor: '#2563eb',
    seriesColors: ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'],
  },
  {
    key: 'slate-noir', label: 'Slate Noir', mode: 'dark',
    backgroundColor: '#14161c', widgetBackgroundColor: '#1c1f27', accentColor: '#6366f1',
    seriesColors: ['#6366f1', '#22d3ee', '#f472b6', '#facc15', '#34d399', '#fb923c'],
  },
  {
    key: 'forest-dusk', label: 'Forest Dusk', mode: 'dark',
    backgroundColor: '#0d1512', widgetBackgroundColor: '#16211c', accentColor: '#10b981',
    seriesColors: ['#10b981', '#60a5fa', '#f59e0b', '#f87171', '#a78bfa', '#34d399'],
  },
  {
    key: 'deep-ocean', label: 'Deep Ocean', mode: 'dark',
    backgroundColor: '#0a1420', widgetBackgroundColor: '#101f30', accentColor: '#0ea5e9',
    seriesColors: ['#0ea5e9', '#f472b6', '#facc15', '#4ade80', '#f97316', '#38bdf8'],
  },
  {
    key: 'charcoal-amber', label: 'Charcoal Amber', mode: 'dark',
    backgroundColor: '#16130f', widgetBackgroundColor: '#221c15', accentColor: '#f59e0b',
    seriesColors: ['#f59e0b', '#38bdf8', '#f87171', '#a3e635', '#c084fc', '#fb923c'],
  },
  {
    key: 'paper', label: 'Paper', mode: 'light',
    backgroundColor: '#f8fafc', widgetBackgroundColor: '#ffffff', accentColor: '#2563eb',
    seriesColors: ['#2563eb', '#0891b2', '#d97706', '#dc2626', '#7c3aed', '#059669'],
  },
  {
    key: 'soft-sand', label: 'Soft Sand', mode: 'light',
    backgroundColor: '#f5f1e8', widgetBackgroundColor: '#fffdf8', accentColor: '#b45309',
    seriesColors: ['#b45309', '#0f766e', '#be123c', '#4338ca', '#65a30d', '#0369a1'],
  },
  {
    key: 'sky-mist', label: 'Sky Mist', mode: 'light',
    backgroundColor: '#eef4fb', widgetBackgroundColor: '#ffffff', accentColor: '#0284c7',
    seriesColors: ['#0284c7', '#0d9488', '#c026d3', '#ea580c', '#65a30d', '#4f46e5'],
  },
  {
    key: 'blossom', label: 'Blossom', mode: 'light',
    backgroundColor: '#fdf2f8', widgetBackgroundColor: '#ffffff', accentColor: '#db2777',
    seriesColors: ['#db2777', '#7c3aed', '#0891b2', '#ea580c', '#16a34a', '#2563eb'],
  },
  {
    key: 'mint-fresh', label: 'Mint Fresh', mode: 'light',
    backgroundColor: '#f0fdf4', widgetBackgroundColor: '#ffffff', accentColor: '#059669',
    seriesColors: ['#059669', '#0891b2', '#7c3aed', '#d97706', '#dc2626', '#2563eb'],
  },
]

export function paletteToTheme(p: ThemePalette): DashboardTheme {
  return {
    backgroundColor: p.backgroundColor,
    widgetBackgroundColor: p.widgetBackgroundColor,
    accentColor: p.accentColor,
    seriesColors: p.seriesColors,
  }
}
