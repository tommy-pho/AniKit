import type {
  LyricsLanguage,
  LyricsLanguageDetection,
  LyricsOutputInput,
  LyricsStanza,
  LyricsTranslation,
  LyricsTranslations
} from '../types/lyrics'

const SECTION_LABEL_PATTERN = /^\s*\[[^\]]+\]\s*$/

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0
}

/**
 * Detects the source language from the lyric lines only. Japanese is chosen
 * when kana is present, Korean when Hangul is present, and Chinese when Han
 * characters appear without kana or Hangul. Kana/Hangul mixes use the script
 * with more characters (Japanese on a tie) and expose that fact to the UI.
 */
export function detectLyricsLanguage(text: string): LyricsLanguageDetection {
  const counts = {
    kana: countMatches(text, /\p{Script=Hiragana}|\p{Script=Katakana}/gu),
    hangul: countMatches(text, /\p{Script=Hangul}/gu),
    han: countMatches(text, /\p{Script=Han}/gu)
  }
  const isMixed = counts.kana > 0 && counts.hangul > 0
  const isFallback = counts.kana + counts.hangul + counts.han === 0

  let language: LyricsLanguage
  if (isMixed) {
    language = counts.kana >= counts.hangul ? 'Japanese' : 'Korean'
  } else if (counts.kana > 0) {
    language = 'Japanese'
  } else if (counts.hangul > 0) {
    language = 'Korean'
  } else if (counts.han > 0) {
    language = 'Chinese'
  } else {
    language = 'Japanese'
  }

  return { language, counts, isMixed, isFallback }
}

/**
 * Splits lyrics into blank-line groups. Standalone bracketed lines such as
 * [Verse 1] are labels and attach to the next stanza without being treated as
 * lyric lines. Source lines are kept byte-for-byte apart from line-ending
 * normalization; only surrounding whitespace on labels is trimmed.
 */
export function parseLyricsStanzas(source: string): LyricsStanza[] {
  const stanzas: LyricsStanza[] = []
  let labels: string[] = []
  let lines: string[] = []

  const flush = (): void => {
    if (lines.length === 0) return
    stanzas.push({ labels, lines })
    labels = []
    lines = []
  }

  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.trim() === '') {
      flush()
      continue
    }

    if (SECTION_LABEL_PATTERN.test(line)) {
      flush()
      labels.push(line.trim())
      continue
    }

    lines.push(line)
  }

  flush()
  return stanzas
}

/**
 * Normalizes CRLF/CR and drops trailing newlines so a textarea's final Enter
 * press does not create a phantom extra lyric line. All other line content,
 * including indentation and internal blank lines, is preserved.
 */
export function normalizeLyricsBlockText(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(/\n+$/u, '')
}

export function countLyricsLines(value: string): number {
  const normalized = normalizeLyricsBlockText(value)
  return normalized === '' ? 0 : normalized.split('\n').length
}

export function getLyricsTranslation(
  translations: LyricsTranslations,
  index: number
): LyricsTranslation {
  return translations[String(index)] ?? { romanization: '', english: '' }
}

function getCodeFence(content: string): string {
  const longestRun = (content.match(/`+/g) ?? []).reduce(
    (longest, run) => Math.max(longest, run.length),
    0
  )
  return '`'.repeat(Math.max(3, longestRun + 1))
}

/**
 * Formats one heading and one fenced block. The fence grows when the content
 * itself contains a run of backticks, keeping the code block valid.
 */
export function formatLyricsBlock(heading: string, content: string): string {
  const normalized = normalizeLyricsBlockText(content)
  const fence = getCodeFence(normalized)
  const body = normalized === '' ? '' : `${normalized}\n`
  return `${heading}\n${fence}\n${body}${fence}`
}

/**
 * Builds the copyable Markdown document. Each stanza is always emitted as
 * Source, Romanization, English; there is one blank line between the three
 * blocks and two blank lines between stanzas. Labels sit directly above the
 * source heading. A supplied title and artist/source line are placed above
 * the stanzas as a document heading, not as commentary.
 */
export function formatLyricsOutput({
  title,
  artist,
  language,
  stanzas,
  translations
}: LyricsOutputInput): string {
  if (stanzas.length === 0) return ''

  const stanzaText = stanzas
    .map((stanza, index) => {
      const translation = getLyricsTranslation(translations, index)
      const labels = stanza.labels.length > 0 ? `${stanza.labels.join('\n')}\n` : ''
      return `${labels}${[
        formatLyricsBlock(`### [Source language: ${language}]`, stanza.lines.join('\n')),
        formatLyricsBlock('### Romanization', translation.romanization),
        formatLyricsBlock('### English', translation.english)
      ].join('\n\n')}`
    })
    .join('\n\n\n')

  const heading: string[] = []
  if (title.trim() !== '') heading.push(`# ${title.trim()}`)
  if (artist.trim() !== '') heading.push(artist.trim())

  return heading.length > 0 ? `${heading.join('\n')}\n\n${stanzaText}` : stanzaText
}
