import { DEFAULT_THEME_COLOR, DEFAULT_THEME_ID, isThemeColorValue, isThemeId } from '../types/theme'

export const THEME_STORAGE_KEY = 'anikit.theme'
export const THEME_COLOR_STORAGE_KEY = 'anikit.hoverAccent'
export const APPEARANCE_PREFERENCES_EVENT = 'anikit:appearance-preferences'

function notifyAppearanceChanged(): void {
  window.dispatchEvent(new Event(APPEARANCE_PREFERENCES_EVENT))
}

export function loadThemeId(): string {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)

    return stored !== null && isThemeId(stored) ? stored : DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID
  }
}

export function loadThemeColor(): string {
  try {
    const stored = window.localStorage.getItem(THEME_COLOR_STORAGE_KEY)

    return stored !== null && isThemeColorValue(stored) ? stored : DEFAULT_THEME_COLOR
  } catch {
    return DEFAULT_THEME_COLOR
  }
}

export function applyThemeId(themeId: string): string {
  const next = isThemeId(themeId) ? themeId : DEFAULT_THEME_ID

  document.documentElement.dataset.theme = next
  return next
}

export function applyThemeColor(value: string): string {
  const next = isThemeColorValue(value) ? value : DEFAULT_THEME_COLOR

  document.documentElement.style.setProperty('--hover-accent', next)
  return next
}

export function saveThemeId(themeId: string): string {
  const next = applyThemeId(themeId)

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    // The current window still uses the selected theme through the root attribute.
  }

  notifyAppearanceChanged()
  return next
}

export function saveThemeColor(value: string): string {
  const next = applyThemeColor(value)

  try {
    window.localStorage.setItem(THEME_COLOR_STORAGE_KEY, next)
  } catch {
    // The current window still uses the selected color through the root variable.
  }

  notifyAppearanceChanged()
  return next
}

export function applyStoredAppearancePreferences(): void {
  applyThemeId(loadThemeId())
  applyThemeColor(loadThemeColor())
}
