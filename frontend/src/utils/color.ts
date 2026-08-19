function isLight(hex: string): boolean | null {
  const m = hex.replace('#', '')
  const full = m.length === 3 ? m.split('').map((c) => c + c).join('') : m
  if (full.length !== 6 || /[^0-9a-fA-F]/.test(full)) return null
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  // Standard YIQ perceived-brightness formula - good enough for a UI contrast decision, not trying to be
  // WCAG-exact.
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150
}

/** Picks readable light/dark text for an arbitrary background color. Falls back to light text for
 * anything unparseable, matching this app's own dark-theme default. */
export function getContrastTextColor(hex: string | null | undefined, light = '#e5e7eb', dark = '#12141a'): string {
  if (!hex) return light
  const light_ = isLight(hex)
  return light_ === null ? light : light_ ? dark : light
}

/** A widget card's own border needs to flip too - the app's usual subtle dark border is nearly invisible
 * on a light card background. */
export function getContrastBorderColor(hex: string | null | undefined): string | undefined {
  if (!hex) return undefined
  const light = isLight(hex)
  if (light === null) return undefined
  return light ? 'rgba(0, 0, 0, 0.14)' : '#21252f'
}

/** Muted/secondary text (axis labels, "3 rows Β· 9 columns", chart legends) needs its own mid-gray rather
 * than the full-contrast text color - the app's usual light-gray-on-dark muted tone reads as too-low-
 * contrast once the background flips to something light. */
export function getContrastMutedColor(hex: string | null | undefined): string | undefined {
  if (!hex) return undefined
  const light = isLight(hex)
  if (light === null) return undefined
  return light ? '#5b6270' : '#9aa4b2'
}

/** Chart gridlines should stay subtle either way, not flip to a full-contrast color. */
export function getContrastGridColor(hex: string | null | undefined): string | undefined {
  if (!hex) return undefined
  const light = isLight(hex)
  if (light === null) return undefined
  return light ? 'rgba(0, 0, 0, 0.1)' : '#2b2b2b'
}

/** The translucent highlight Recharts paints behind a bar/point on hover - needs to darken a light
 * background and lighten a dark one, never the fixed mid-gray Recharts defaults to (invisible on dark,
 * muddy on light). */
export function getContrastHoverColor(hex: string | null | undefined): string | undefined {
  if (!hex) return undefined
  const light = isLight(hex)
  if (light === null) return undefined
  return light ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.06)'
}
