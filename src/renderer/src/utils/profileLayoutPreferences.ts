import {
  DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS,
  PROFILE_LAYOUT_HIGHLIGHT_BORDER_TOKENS,
  type ProfileLayoutBio,
  type ProfileLayoutHighlight,
  type ProfileLayoutHighlightBorderColorSetting,
  type ProfileLayoutHighlightBorderColors
} from '../types/profileLayout'
import { normalizeHexColor } from './editorToolbarPreferences'

export const PROFILE_LAYOUT_BIOS_KEY = 'anikit.profileLayouts.bios'
export const PROFILE_LAYOUT_HIGHLIGHTS_KEY = 'anikit.profileLayouts.highlights'
export const PROFILE_LAYOUT_HIGHLIGHT_BORDER_START_KEY =
  'anikit.profileLayouts.highlightBorderStart'
export const PROFILE_LAYOUT_HIGHLIGHT_BORDER_END_KEY = 'anikit.profileLayouts.highlightBorderEnd'
export const PROFILE_LAYOUT_HIGHLIGHT_BORDER_STREAK_KEY =
  'anikit.profileLayouts.highlightBorderStreak'
export const PROFILE_LAYOUT_HIGHLIGHT_BORDER_PREFERENCES_EVENT =
  'anikit:profile-layout-highlight-border-preferences'

const BIO_SAVE_ERROR = 'Bio descriptions could not be saved because local storage is full.'
const HIGHLIGHT_SAVE_ERROR = 'Highlights could not be saved because local storage is full.'

const BORDER_STORAGE_KEYS: Record<ProfileLayoutHighlightBorderColorSetting, string> = {
  start: PROFILE_LAYOUT_HIGHLIGHT_BORDER_START_KEY,
  end: PROFILE_LAYOUT_HIGHLIGHT_BORDER_END_KEY,
  streak: PROFILE_LAYOUT_HIGHLIGHT_BORDER_STREAK_KEY
}

function notifyHighlightBorderChanged(): void {
  window.dispatchEvent(new Event(PROFILE_LAYOUT_HIGHLIGHT_BORDER_PREFERENCES_EVENT))
}

function metadataText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function highlightReference(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function isProfileLayoutBio(value: unknown): value is ProfileLayoutBio {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Partial<ProfileLayoutBio>

  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.text === 'string'
  )
}

function isProfileLayoutHighlight(value: unknown): value is ProfileLayoutHighlight {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Partial<ProfileLayoutHighlight>

  return typeof candidate.id === 'string' && candidate.id.length > 0
}

export function loadProfileLayoutBios(): ProfileLayoutBio[] {
  try {
    const raw = window.localStorage.getItem(PROFILE_LAYOUT_BIOS_KEY)

    if (raw === null) return []

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) return []

    const seen = new Set<string>()
    const bios: ProfileLayoutBio[] = []

    for (const candidate of parsed) {
      if (!isProfileLayoutBio(candidate) || seen.has(candidate.id)) continue

      seen.add(candidate.id)
      bios.push({
        id: candidate.id,
        title: metadataText(candidate.title),
        description: metadataText(candidate.description),
        text: candidate.text
      })
    }

    return bios
  } catch {
    return []
  }
}

export function saveProfileLayoutBios(
  bios: ProfileLayoutBio[]
): { ok: true } | { ok: false; message: string } {
  try {
    window.localStorage.setItem(
      PROFILE_LAYOUT_BIOS_KEY,
      JSON.stringify(
        bios.map((bio) => ({
          id: bio.id,
          title: bio.title,
          description: bio.description,
          text: bio.text
        }))
      )
    )
    return { ok: true }
  } catch {
    return { ok: false, message: BIO_SAVE_ERROR }
  }
}

export function createProfileLayoutBio(): ProfileLayoutBio {
  return { id: crypto.randomUUID(), title: '', description: '', text: '' }
}

export function loadProfileLayoutHighlights(): ProfileLayoutHighlight[] {
  try {
    const raw = window.localStorage.getItem(PROFILE_LAYOUT_HIGHLIGHTS_KEY)

    if (raw === null) return []

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) return []

    const seen = new Set<string>()
    const highlights: ProfileLayoutHighlight[] = []

    for (const candidate of parsed) {
      if (!isProfileLayoutHighlight(candidate) || seen.has(candidate.id)) continue

      seen.add(candidate.id)
      highlights.push({
        id: candidate.id,
        title: metadataText(candidate.title),
        description: metadataText(candidate.description),
        bannerId: highlightReference(candidate.bannerId),
        iconId: highlightReference(candidate.iconId),
        bioId: highlightReference(candidate.bioId)
      })
    }

    return highlights
  } catch {
    return []
  }
}

export function saveProfileLayoutHighlights(
  highlights: ProfileLayoutHighlight[]
): { ok: true } | { ok: false; message: string } {
  try {
    window.localStorage.setItem(
      PROFILE_LAYOUT_HIGHLIGHTS_KEY,
      JSON.stringify(
        highlights.map((highlight) => ({
          id: highlight.id,
          title: highlight.title,
          description: highlight.description,
          bannerId: highlight.bannerId,
          iconId: highlight.iconId,
          bioId: highlight.bioId
        }))
      )
    )
    return { ok: true }
  } catch {
    return { ok: false, message: HIGHLIGHT_SAVE_ERROR }
  }
}

export function createProfileLayoutHighlight(): ProfileLayoutHighlight {
  return {
    id: crypto.randomUUID(),
    title: '',
    description: '',
    bannerId: null,
    iconId: null,
    bioId: null
  }
}

function loadBorderColor(setting: ProfileLayoutHighlightBorderColorSetting): string {
  try {
    const raw = window.localStorage.getItem(BORDER_STORAGE_KEYS[setting])

    return raw === null
      ? DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS[setting]
      : (normalizeHexColor(raw) ?? DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS[setting])
  } catch {
    return DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS[setting]
  }
}

export function loadProfileLayoutHighlightBorderColors(): ProfileLayoutHighlightBorderColors {
  return {
    start: loadBorderColor('start'),
    end: loadBorderColor('end'),
    streak: loadBorderColor('streak')
  }
}

export function applyProfileLayoutHighlightBorderColors(
  colors: ProfileLayoutHighlightBorderColors = loadProfileLayoutHighlightBorderColors()
): void {
  const root = document.documentElement

  for (const setting of ['start', 'end', 'streak'] as const) {
    root.style.setProperty(PROFILE_LAYOUT_HIGHLIGHT_BORDER_TOKENS[setting], colors[setting])
  }
}

export function applyStoredProfileLayoutHighlightBorderColors(): void {
  applyProfileLayoutHighlightBorderColors()
}

export function saveProfileLayoutHighlightBorderColor(
  setting: ProfileLayoutHighlightBorderColorSetting,
  value: string
): string | null {
  const normalized = normalizeHexColor(value)

  if (normalized === null) return null

  try {
    window.localStorage.setItem(BORDER_STORAGE_KEYS[setting], normalized)
  } catch {
    // The current window still uses the selected color through the root variable.
  }

  const colors = loadProfileLayoutHighlightBorderColors()
  colors[setting] = normalized
  applyProfileLayoutHighlightBorderColors(colors)
  notifyHighlightBorderChanged()
  return normalized
}

export function resetProfileLayoutHighlightBorderColors(): void {
  try {
    window.localStorage.removeItem(PROFILE_LAYOUT_HIGHLIGHT_BORDER_START_KEY)
    window.localStorage.removeItem(PROFILE_LAYOUT_HIGHLIGHT_BORDER_END_KEY)
    window.localStorage.removeItem(PROFILE_LAYOUT_HIGHLIGHT_BORDER_STREAK_KEY)
  } catch {
    // Nothing else to clear when storage is unavailable.
  }

  applyProfileLayoutHighlightBorderColors(DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS)
  notifyHighlightBorderChanged()
}
