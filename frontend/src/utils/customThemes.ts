import type { DashboardTheme } from '../api/types'

export interface CustomTheme {
  id: string
  name: string
  theme: DashboardTheme
}

const STORAGE_KEY = 'dbstudio.customThemes'

/** User-created theme presets, saved from the Theme panel's "Save as custom theme…" button - kept in
 * localStorage (not the backend) since they're a personal shortcut list for this browser, not something
 * that needs to sync across devices or be tied to any one dashboard/connection. */
export function loadCustomThemes(): CustomTheme[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function persist(themes: CustomTheme[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(themes))
}

export function saveCustomTheme(name: string, theme: DashboardTheme): CustomTheme[] {
  const existing = loadCustomThemes()
  const entry: CustomTheme = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, theme }
  const next = [...existing, entry]
  persist(next)
  return next
}

export function deleteCustomTheme(id: string): CustomTheme[] {
  const next = loadCustomThemes().filter((t) => t.id !== id)
  persist(next)
  return next
}
