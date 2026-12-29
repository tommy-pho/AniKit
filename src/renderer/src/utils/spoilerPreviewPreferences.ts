import { normalizeHexColor, resolveCssColorToHex } from './editorToolbarPreferences'

export const SPOILER_PREVIEW_BACKGROUND_KEY = 'anikit.spoilerPreviewBackground'
export const SPOILER_PREVIEW_TEXT_COLOR_KEY = 'anikit.spoilerPreviewTextColor'
export const SPOILER_PREVIEW_PREFERENCES_EVENT = 'anikit:spoiler-preview-preferences'
export const DEFAULT_SPOILER_PREVIEW_BACKGROUND = 'var(--spoiler-preview-background)'
export const DEFAULT_SPOILER_PREVIEW_TEXT_COLOR = 'var(--spoiler-preview-text-color)'

export type SpoilerPreviewColorSetting = 'background' | 'textColor'

export interface SpoilerPreviewColors {
  background: string
  textColor: string
}

const STORAGE_KEYS: Record<SpoilerPreviewColorSetting, string> = {
  background: SPOILER_PREVIEW_BACKGROUND_KEY,
  textColor: SPOILER_PREVIEW_TEXT_COLOR_KEY
}

const DEFAULT_VALUES: Record<SpoilerPreviewColorSetting, string> = {
  background: DEFAULT_SPOILER_PREVIEW_BACKGROUND,
  textColor: DEFAULT_SPOILER_PREVIEW_TEXT_COLOR
}

const INPUT_FALLBACKS: Record<SpoilerPreviewColorSetting, string> = {
  background: '#ffffff',
  textColor: '#0ea5e9'
}

function notifySpoilerPreviewChanged(): void {
  window.dispatchEvent(new Event(SPOILER_PREVIEW_PREFERENCES_EVENT))
}

export function loadSpoilerPreviewColor(setting: SpoilerPreviewColorSetting): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS[setting])
    return raw === null ? null : normalizeHexColor(raw)
  } catch {
    return null
  }
}

export function loadSpoilerPreviewColors(): SpoilerPreviewColors {
  return {
    background: loadSpoilerPreviewColor('background') ?? DEFAULT_SPOILER_PREVIEW_BACKGROUND,
    textColor: loadSpoilerPreviewColor('textColor') ?? DEFAULT_SPOILER_PREVIEW_TEXT_COLOR
  }
}

export function hasCustomSpoilerPreviewColors(): boolean {
  return (
    loadSpoilerPreviewColor('background') !== null || loadSpoilerPreviewColor('textColor') !== null
  )
}

export function saveSpoilerPreviewColor(
  setting: SpoilerPreviewColorSetting,
  value: string
): string | null {
  const normalized = normalizeHexColor(value)

  if (normalized === null) return null

  try {
    window.localStorage.setItem(STORAGE_KEYS[setting], normalized)
  } catch {
    // The open preview still updates through the custom event.
  }

  notifySpoilerPreviewChanged()
  return normalized
}

export function clearSpoilerPreviewColors(): void {
  try {
    window.localStorage.removeItem(SPOILER_PREVIEW_BACKGROUND_KEY)
    window.localStorage.removeItem(SPOILER_PREVIEW_TEXT_COLOR_KEY)
  } catch {
    // Nothing else to clear when storage is unavailable.
  }

  notifySpoilerPreviewChanged()
}

export function getSpoilerPreviewColorInputValue(setting: SpoilerPreviewColorSetting): string {
  const stored = loadSpoilerPreviewColor(setting)

  if (stored !== null) return stored

  return resolveCssColorToHex(DEFAULT_VALUES[setting]) ?? INPUT_FALLBACKS[setting]
}
