export const LYRICS_LANGUAGES = ['Japanese', 'Korean', 'Chinese'] as const

export type LyricsLanguage = (typeof LYRICS_LANGUAGES)[number]
export type LyricsBlockKind = 'source' | 'romanization' | 'english'

export interface LyricsScriptCounts {
  kana: number
  hangul: number
  han: number
}

export interface LyricsLanguageDetection {
  language: LyricsLanguage
  counts: LyricsScriptCounts
  isMixed: boolean
  isFallback: boolean
}

export interface LyricsStanza {
  labels: string[]
  lines: string[]
}

export interface LyricsTranslation {
  romanization: string
  english: string
}

export type LyricsTranslations = Record<string, LyricsTranslation>

export interface LyricsDraft {
  title: string
  artist: string
  source: string
  translations: LyricsTranslations
}

export interface LyricsOutputInput {
  title: string
  artist: string
  language: LyricsLanguage
  stanzas: LyricsStanza[]
  translations: LyricsTranslations
}

export interface LyricsModelStanza {
  labels: string[]
  language: string
  source: string
  romanization: string | null
  english: string | null
}
