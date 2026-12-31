import type {
  LyricsLanguage,
  LyricsLanguageDetection,
  LyricsModelStanza,
  LyricsOutputInput,
  LyricsStanza,
  LyricsTranslation,
  LyricsTranslations
} from '../types/lyrics'

const SECTION_LABEL_PATTERN = /^\s*\[[^\]]+\]\s*$/
const ATX_HEADING_PATTERN = /^\s*#{1,6}\s*(.*?)\s*#*\s*$/
const BOLD_HEADING_PATTERN = /^\s*(?:\*\*|__)([\s\S]+?)(?:\*\*|__)\s*:?\s*$/
const SOURCE_LANGUAGE_HEADING_PATTERN = /^(?:\[\s*)?Source language\s*:\s*([^\]]+?)\s*\]?\s*$/i
const SOURCE_LANGUAGE_BRACKET_PREFIX_PATTERN = /^\[\s*Source language\s*:\s*[^\]]+\]\s*/i
const SOURCE_LANGUAGE_PLAIN_PREFIX_PATTERN =
  /^Source language\s*:\s*(?:Japanese|Korean|Chinese)(?:\s*\/\s*(?:Japanese|Korean|Chinese))*\s*/i
const LANGUAGE_ONLY_PATTERN =
  /^(?:Japanese|Korean|Chinese)(?:\s*\/\s*(?:Japanese|Korean|Chinese))*$/i
const CODE_FENCE_OPEN_PATTERN = /^\s*(`{3,}|~{3,})(.*)$/
const CODE_FENCE_CLOSE_PATTERN = /^\s*(`{3,}|~{3,})\s*$/

export const LYRICS_UNPARSEABLE_RESPONSE_ERROR =
  'The translation response could not be parsed. The raw response has been logged.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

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

export type LyricsTranslationField = keyof LyricsTranslation

export interface LyricsModelFillFieldSummary {
  sourceLineTotal: number
  responseLineTotal: number
  totalsMatch: boolean
  alignedByTotals: boolean
}

export interface LyricsModelFillResult {
  translations: LyricsTranslations
  filledStanzas: number
  changedStanzaIndexes: number[]
  missingBlocks: number
  countsDiffer: boolean
  sourceStanzaCount: number
  responseStanzaCount: number
  sourceLineTotal: number
  romanization: LyricsModelFillFieldSummary
  english: LyricsModelFillFieldSummary
}

type ModelBlockField = 'source' | 'romanization' | 'english'

function getUsableModelFieldValue(
  stanza: LyricsModelStanza,
  field: LyricsTranslationField
): string | null {
  const value = stanza[field]
  if (value === null || value.trim() === '') return null
  return value
}

function getFlattenedModelField(
  modelStanzas: LyricsModelStanza[],
  field: LyricsTranslationField
): { text: string; missingBlocks: number } {
  const blocks: string[] = []
  let missingBlocks = 0

  for (const stanza of modelStanzas) {
    const value = getUsableModelFieldValue(stanza, field)
    if (value === null) {
      missingBlocks += 1
      continue
    }

    const normalized = normalizeLyricsBlockText(value)
    if (normalized === '') {
      missingBlocks += 1
      continue
    }
    blocks.push(normalized)
  }

  return { text: blocks.join('\n'), missingBlocks }
}

/**
 * Fills editable stanza fields from the model response. Equal stanza counts
 * keep the original index-by-index behavior. When the counts differ, each
 * field's non-empty blocks are concatenated in order and redistributed at the
 * user's stanza boundaries according to the source line counts. A field whose
 * total matches has the expected count in every stanza; a field whose total
 * differs keeps the per-stanza validation warnings. Stanzas beyond a short
 * response keep their existing values, and surplus lines stay in the last
 * stanza. No lyric line is added, removed, merged with another line, or padded.
 */
export function fillLyricsTranslationsFromModel(
  sourceStanzas: LyricsStanza[],
  modelStanzas: LyricsModelStanza[],
  existingTranslations: LyricsTranslations
): LyricsModelFillResult {
  const sourceStanzaCount = sourceStanzas.length
  const responseStanzaCount = modelStanzas.length
  const countsDiffer = sourceStanzaCount !== responseStanzaCount
  const sourceLineTotal = sourceStanzas.reduce((total, stanza) => total + stanza.lines.length, 0)
  const stanzaLineCounts = sourceStanzas.map((stanza) => stanza.lines.length)
  const nextTranslations: LyricsTranslations = { ...existingTranslations }
  const changedStanzaIndexes = new Set<number>()
  const usableCount = Math.min(sourceStanzaCount, responseStanzaCount)
  let missingBlocks = 0

  const setField = (index: number, field: LyricsTranslationField, value: string): void => {
    const existing = getLyricsTranslation(nextTranslations, index)
    if (existing[field] === value) return

    nextTranslations[String(index)] = { ...existing, [field]: value }
    changedStanzaIndexes.add(index)
  }

  const fillField = (field: LyricsTranslationField): LyricsModelFillFieldSummary => {
    const flattened = getFlattenedModelField(modelStanzas, field)
    const responseLineTotal = countLyricsLines(flattened.text)
    const totalsMatch = responseLineTotal === sourceLineTotal
    const alignedByTotals = countsDiffer && totalsMatch

    if (countsDiffer) {
      missingBlocks += flattened.missingBlocks
      if (flattened.text !== '') {
        const lines = flattened.text.split('\n')
        let offset = 0

        for (let index = 0; index < sourceStanzaCount; index += 1) {
          if (offset >= lines.length) break
          const lineCount = stanzaLineCounts[index]
          const isLast = index === sourceStanzaCount - 1
          const end = isLast ? lines.length : Math.min(lines.length, offset + lineCount)
          const chunk = lines.slice(offset, end).join('\n')
          offset = end
          if (chunk !== '') setField(index, field, chunk)
        }
      }
    } else {
      for (let index = 0; index < usableCount; index += 1) {
        const value = getUsableModelFieldValue(modelStanzas[index], field)
        if (value === null) {
          missingBlocks += 1
          continue
        }
        setField(index, field, value)
      }
    }

    return {
      sourceLineTotal,
      responseLineTotal,
      totalsMatch,
      alignedByTotals
    }
  }

  const romanization = fillField('romanization')
  const english = fillField('english')

  return {
    translations: nextTranslations,
    filledStanzas: changedStanzaIndexes.size,
    changedStanzaIndexes: [...changedStanzaIndexes].sort((first, second) => first - second),
    missingBlocks,
    countsDiffer,
    sourceStanzaCount,
    responseStanzaCount,
    sourceLineTotal,
    romanization,
    english
  }
}

function stripOuterCodeFence(text: string): string {
  const normalized = text.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  let first = 0
  let last = lines.length - 1

  while (first < lines.length && lines[first].trim() === '') first += 1
  while (last >= 0 && lines[last].trim() === '') last -= 1
  if (first >= last) return normalized

  const opening = lines[first].match(CODE_FENCE_OPEN_PATTERN)
  const closing = lines[last].match(CODE_FENCE_CLOSE_PATTERN)
  if (!opening || !closing) return normalized
  if (opening[1][0] !== closing[1][0] || closing[1].length < opening[1].length) {
    return normalized
  }

  return lines.slice(first + 1, last).join('\n')
}

function normalizeHeadingText(raw: string): string | null {
  let text = raw.trim()
  const bold = text.match(/^\*\*([\s\S]+?)\*\*$/) ?? text.match(/^__([\s\S]+?)__$/)
  if (bold) text = bold[1].trim()
  text = text.replace(/\s*:\s*$/u, '').trim()
  return text === '' ? null : text
}

function getMarkdownHeadingText(line: string): string | null {
  const trimmed = line.trim()
  if (trimmed === '') return null

  const atx = trimmed.match(ATX_HEADING_PATTERN)
  if (atx) return normalizeHeadingText(atx[1])

  const bold = trimmed.match(BOLD_HEADING_PATTERN)
  if (bold) return normalizeHeadingText(bold[1])

  return null
}

function stripSourceLanguagePrefix(text: string): string {
  const bracketPrefix = text.match(SOURCE_LANGUAGE_BRACKET_PREFIX_PATTERN)
  if (bracketPrefix) return text.slice(bracketPrefix[0].length).trim()

  const plainPrefix = text.match(SOURCE_LANGUAGE_PLAIN_PREFIX_PATTERN)
  if (plainPrefix) return text.slice(plainPrefix[0].length).trim()

  return text
}

function getFieldHeading(text: string): ModelBlockField | null {
  const remainder = stripSourceLanguagePrefix(text)
    .replace(/\s*:\s*$/u, '')
    .trim()
  if (/^Romanization$/i.test(remainder)) return 'romanization'
  if (/^English$/i.test(remainder)) return 'english'
  return null
}

function getSourceLanguage(text: string): string | null {
  const prefixed = text.match(SOURCE_LANGUAGE_HEADING_PATTERN)
  if (prefixed) return prefixed[1].trim()

  const bare = text
    .trim()
    .replace(/^\[(.*)\]$/u, '$1')
    .trim()
  return LANGUAGE_ONLY_PATTERN.test(bare) ? bare : null
}

function getLabelText(line: string, headingText: string | null): string | null {
  if (headingText !== null && SECTION_LABEL_PATTERN.test(headingText)) {
    return headingText.trim()
  }
  if (SECTION_LABEL_PATTERN.test(line)) return line.trim()
  return null
}

function getResponseErrorText(error: unknown): string {
  if (typeof error === 'string') {
    return error.trim() || 'The AI Gateway returned an error.'
  }
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message.trim() || 'The AI Gateway returned an error.'
  }
  if (error === null || error === undefined) return 'The AI Gateway returned an error.'

  try {
    return JSON.stringify(error)
  } catch {
    return 'The AI Gateway returned an error.'
  }
}

export function getLyricsTranslationResponseError(text: string): string | null {
  const candidate = stripOuterCodeFence(text).trim()
  if (!candidate.startsWith('{')) return null

  try {
    const parsed: unknown = JSON.parse(candidate)
    if (!isRecord(parsed) || !('error' in parsed)) return null
    return getResponseErrorText(parsed.error)
  } catch {
    return null
  }
}

/**
 * Parses the engine response into stanza records without trusting the source
 * text to equal the user's input. The UI maps the Romanization and English
 * values back by stanza index. Headings inside code blocks are content, not
 * section markers, and fences may be longer than three backticks.
 */
export function parseLyricsTranslationOutput(text: string): LyricsModelStanza[] {
  const stanzas: LyricsModelStanza[] = []
  const stanzaStartLines: number[] = []
  const lines = stripOuterCodeFence(text).split('\n')
  let pendingLabels: string[] = []
  let current: LyricsModelStanza | null = null
  let expectedField: ModelBlockField | null = null
  let fence: { character: string; length: number; field: ModelBlockField } | null = null
  let blockLines: string[] = []
  let lastEnglishEndLine = -1

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]

    if (fence) {
      const close = line.match(CODE_FENCE_CLOSE_PATTERN)

      if (close && close[1][0] === fence.character && close[1].length >= fence.length) {
        const content = normalizeLyricsBlockText(blockLines.join('\n'))

        if (current) {
          if (fence.field === 'source') current.source = content
          else if (fence.field === 'romanization') current.romanization = content
          else {
            current.english = content
            lastEnglishEndLine = lineIndex
          }
        }

        fence = null
        blockLines = []
      } else {
        blockLines.push(line)
      }

      continue
    }

    const trimmed = line.trim()

    if (trimmed === '') continue

    const headingText = getMarkdownHeadingText(line)

    if (headingText !== null) {
      const field = getFieldHeading(headingText)
      if (field !== null) {
        expectedField = current ? field : null
        if (!current) pendingLabels = []
        continue
      }

      const language = getSourceLanguage(headingText)
      if (language !== null) {
        current = {
          labels: pendingLabels,
          language,
          source: '',
          romanization: null,
          english: null
        }
        stanzas.push(current)
        stanzaStartLines.push(lineIndex)
        pendingLabels = []
        expectedField = 'source'
        continue
      }
    }

    const label = getLabelText(line, headingText)
    if (label !== null) {
      pendingLabels.push(label)
      continue
    }

    const fenceOpen = line.match(CODE_FENCE_OPEN_PATTERN)

    if (fenceOpen) {
      if (current && expectedField) {
        fence = {
          character: fenceOpen[1][0],
          length: fenceOpen[1].length,
          field: expectedField
        }
        blockLines = []
        expectedField = null
      }

      continue
    }

    pendingLabels = []
    expectedField = null
  }

  if (lastEnglishEndLine >= 0) {
    return stanzas.filter((_stanza, index) => stanzaStartLines[index] <= lastEnglishEndLine)
  }

  return stanzas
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
