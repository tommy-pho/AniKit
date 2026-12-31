import type { LyricsDraft, LyricsTranslation } from '../types/lyrics'

export const LYRICS_DRAFT_KEY = 'anikit.lyricsDraft'

export function createEmptyLyricsDraft(): LyricsDraft {
  return { title: '', artist: '', source: '', translations: {} }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readTranslation(value: unknown): LyricsTranslation | null {
  if (!isRecord(value)) return null
  if (typeof value.romanization !== 'string' || typeof value.english !== 'string') {
    return null
  }

  return { romanization: value.romanization, english: value.english }
}

function readTranslations(value: unknown): LyricsDraft['translations'] {
  const translations: LyricsDraft['translations'] = {}
  if (!isRecord(value)) return translations

  for (const [key, entry] of Object.entries(value)) {
    if (!/^\d+$/.test(key)) continue
    const translation = readTranslation(entry)
    if (translation) translations[key] = translation
  }

  return translations
}

/**
 * Read the optional local draft. Malformed values are ignored field by field
 * so a corrupt draft cannot prevent the workspace from opening.
 */
export function loadLyricsDraft(): LyricsDraft {
  const empty = createEmptyLyricsDraft()

  try {
    if (typeof window === 'undefined') return empty
    const stored = window.localStorage.getItem(LYRICS_DRAFT_KEY)
    if (stored === null) return empty

    const parsed: unknown = JSON.parse(stored)
    if (!isRecord(parsed)) return empty

    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      artist: typeof parsed.artist === 'string' ? parsed.artist : '',
      source: typeof parsed.source === 'string' ? parsed.source : '',
      translations: readTranslations(parsed.translations)
    }
  } catch {
    return empty
  }
}

export function saveLyricsDraft(draft: LyricsDraft): boolean {
  try {
    if (typeof window === 'undefined') return false
    window.localStorage.setItem(LYRICS_DRAFT_KEY, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}
