import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  LyricsDraft,
  LyricsLanguageDetection,
  LyricsStanza,
  LyricsTranslation
} from '../types/lyrics'
import { copyTextToClipboard } from '../utils/clipboard'
import {
  countLyricsLines,
  detectLyricsLanguage,
  fillLyricsTranslationsFromModel,
  formatLyricsOutput,
  getLyricsTranslationResponseError,
  getLyricsTranslation,
  LYRICS_UNPARSEABLE_RESPONSE_ERROR,
  normalizeLyricsBlockText,
  parseLyricsTranslationOutput,
  parseLyricsStanzas,
  type LyricsModelFillResult
} from '../utils/lyrics'
import { loadLyricsDraft, saveLyricsDraft } from '../utils/lyricsDraft'
import Button from './Button'
import './LyricsView.css'

const COPY_FEEDBACK_MS = 1500
const DRAFT_SAVE_ERROR =
  'The lyrics draft could not be saved locally. Local storage may be unavailable or full.'
const COPY_ERROR = 'Could not copy to the clipboard. Please try again.'

type TranslationField = 'romanization' | 'english'
type MetaField = 'title' | 'artist'
type TranslationNotice = { kind: 'success' | 'warning'; text: string }

function getLineCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'line' : 'lines'}`
}

function getStanzaCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'stanza' : 'stanzas'}`
}

function getStanzaName(index: number, stanza: LyricsStanza): string {
  const labels = stanza.labels.length > 0 ? ` ${stanza.labels.join(' ')}` : ''
  return `Stanza ${index + 1}${labels}`
}

function getMismatchNotice(
  index: number,
  stanza: LyricsStanza,
  translation: LyricsTranslation
): string | null {
  const expected = stanza.lines.length
  const romanizationLines = countLyricsLines(translation.romanization)
  const englishLines = countLyricsLines(translation.english)
  const mismatches: string[] = []

  if (romanizationLines !== expected) {
    mismatches.push(
      `Romanization has ${getLineCountLabel(romanizationLines)} (expected ${expected})`
    )
  }
  if (englishLines !== expected) {
    mismatches.push(`English has ${getLineCountLabel(englishLines)} (expected ${expected})`)
  }

  if (mismatches.length === 0) return null
  return `${getStanzaName(index, stanza)}: ${mismatches.join('; ')}.`
}

function getAlignmentTotalsMessage(result: LyricsModelFillResult): string {
  const sourceSummary = `Source has ${getStanzaCountLabel(result.sourceStanzaCount)} / ${getLineCountLabel(result.sourceLineTotal)}`
  const responseSummary = `response has ${getStanzaCountLabel(result.responseStanzaCount)}`
  const romanizationTotal = result.romanization.responseLineTotal
  const englishTotal = result.english.responseLineTotal

  if (romanizationTotal === englishTotal) {
    return `${sourceSummary}; ${responseSummary} / ${getLineCountLabel(romanizationTotal)}.`
  }

  return `${sourceSummary}; ${responseSummary} / ${romanizationTotal} Romanization ${romanizationTotal === 1 ? 'line' : 'lines'} and ${englishTotal} English ${englishTotal === 1 ? 'line' : 'lines'}.`
}

function getDetectionDetail(detection: LyricsLanguageDetection): string {
  const { counts, language } = detection

  if (detection.isFallback) {
    return 'No kana, Hangul, or Han characters detected; Japanese is used as the fallback.'
  }

  if (detection.isMixed) {
    if (counts.kana === counts.hangul) {
      return `Mixed kana and Hangul text — counts are tied (kana ${counts.kana}, Hangul ${counts.hangul}), so Japanese is used.`
    }
    return `Mixed kana and Hangul text — ${language} selected from the dominant script (kana ${counts.kana}, Hangul ${counts.hangul}).`
  }

  return `Kana ${counts.kana} · Hangul ${counts.hangul} · Han ${counts.han} characters.`
}

interface LyricsBlockHeaderProps {
  heading: string
  countLabel: string
  copyKey: string
  copyLabel: string
  copiedKey: string | null
  onCopy: () => void
}

function LyricsBlockHeader({
  heading,
  countLabel,
  copyKey,
  copyLabel,
  copiedKey,
  onCopy
}: LyricsBlockHeaderProps): React.JSX.Element {
  return (
    <div className="lyrics-block__header">
      <div className="lyrics-block__heading-group">
        <p className="lyrics-block__heading">{heading}</p>
        <span className="lyrics-block__count">{countLabel}</span>
      </div>
      <div className="lyrics-block__actions">
        <span className="lyrics-copy-status" role="status" data-copy-status={copyKey}>
          {copiedKey === copyKey ? 'Copied!' : ''}
        </span>
        <Button
          variant="secondary"
          size="sm"
          data-copy-key={copyKey}
          aria-label={copyLabel}
          onClick={onCopy}
        >
          Copy
        </Button>
      </div>
    </div>
  )
}

function LyricsView(): React.JSX.Element {
  const [draft, setDraft] = useState<LyricsDraft>(() => loadLyricsDraft())
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [draftSaveError, setDraftSaveError] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const copyRequestRef = useRef(0)
  const draftRef = useRef(draft)
  const mountedRef = useRef(true)
  const translatingRef = useRef(false)
  const [gatewayKeyState, setGatewayKeyState] = useState<'checking' | 'set' | 'unset' | 'error'>(
    'checking'
  )
  const [gatewayCheckError, setGatewayCheckError] = useState<string | null>(null)
  const [translating, setTranslating] = useState(false)
  const [translationError, setTranslationError] = useState<string | null>(null)
  const [translationNotice, setTranslationNotice] = useState<TranslationNotice | null>(null)
  const [rawTranslationResponse, setRawTranslationResponse] = useState<string | null>(null)
  const [showRawTranslationResponse, setShowRawTranslationResponse] = useState(false)

  const stanzas = useMemo(() => parseLyricsStanzas(draft.source), [draft.source])
  const lyricsText = useMemo(() => stanzas.flatMap((stanza) => stanza.lines).join('\n'), [stanzas])
  const detection = useMemo(() => detectLyricsLanguage(lyricsText), [lyricsText])
  const formattedOutput = useMemo(
    () =>
      formatLyricsOutput({
        title: draft.title,
        artist: draft.artist,
        language: detection.language,
        stanzas,
        translations: draft.translations
      }),
    [detection.language, draft.title, draft.artist, draft.translations, stanzas]
  )
  const hasStanzas = stanzas.length > 0
  const translationHint =
    gatewayKeyState === 'checking'
      ? 'Checking for a saved API key…'
      : gatewayKeyState === 'set'
        ? hasStanzas
          ? 'Uses the saved model and Base URL from Settings → Lyrics.'
          : 'Paste lyrics to enable translation.'
        : gatewayKeyState === 'error'
          ? 'Manual mode is still available.'
          : 'Manual mode. Add a Token Pass API key in Settings → Lyrics to enable translation.'

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      copyRequestRef.current += 1
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    void window.api
      .getLyricsGatewaySettings()
      .then((result) => {
        if (cancelled) return

        if (result.ok) {
          setGatewayKeyState(result.settings.hasKey ? 'set' : 'unset')
          setGatewayCheckError(null)
        } else {
          setGatewayKeyState('error')
          setGatewayCheckError(result.error)
        }
      })
      .catch(() => {
        if (cancelled) return
        setGatewayKeyState('error')
        setGatewayCheckError(
          'Could not check the saved API key. Manual editing is still available.'
        )
      })

    return () => {
      cancelled = true
    }
  }, [])

  const clearCopyTimer = (): void => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
  }

  const handleCopy = async (key: string, text: string): Promise<void> => {
    const requestId = copyRequestRef.current + 1
    copyRequestRef.current = requestId
    clearCopyTimer()
    setCopyError(null)
    setCopiedKey(null)

    try {
      await copyTextToClipboard(text)
      if (copyRequestRef.current !== requestId) return
      setCopiedKey(key)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopiedKey((current) => (current === key ? null : current))
      }, COPY_FEEDBACK_MS)
    } catch (error) {
      if (copyRequestRef.current !== requestId) return
      console.error('[lyrics] Could not copy to the clipboard.', error)
      setCopyError(COPY_ERROR)
    }
  }

  // Draft writes stay in the input handlers so an idle mount never rewrites
  // storage and a storage error can be reported alongside the draft state.
  const commitDraft = (nextDraft: LyricsDraft): void => {
    draftRef.current = nextDraft
    setDraft(nextDraft)
    setDraftSaveError(saveLyricsDraft(nextDraft) ? null : DRAFT_SAVE_ERROR)
  }

  const clearTranslationFeedback = (): void => {
    setTranslationError(null)
    setTranslationNotice(null)
    setRawTranslationResponse(null)
    setShowRawTranslationResponse(false)
  }

  const handleMetaChange = (field: MetaField, value: string): void => {
    const current = draftRef.current
    commitDraft(field === 'title' ? { ...current, title: value } : { ...current, artist: value })
  }

  const handleSourceChange = (value: string): void => {
    const current = draftRef.current
    const nextStanzas = parseLyricsStanzas(value)
    const nextTranslations: LyricsDraft['translations'] = {}

    clearTranslationFeedback()

    nextStanzas.forEach((_, index) => {
      const key = String(index)
      const existing = current.translations[key]
      if (existing) nextTranslations[key] = existing
    })

    commitDraft({ ...current, source: value, translations: nextTranslations })
  }

  const handleTranslationChange = (index: number, field: TranslationField, value: string): void => {
    const current = draftRef.current
    const key = String(index)
    const existing = getLyricsTranslation(current.translations, index)
    clearTranslationFeedback()
    commitDraft({
      ...current,
      translations: {
        ...current.translations,
        [key]: { ...existing, [field]: value }
      }
    })
  }

  const handleTranslate = async (): Promise<void> => {
    if (translatingRef.current || gatewayKeyState !== 'set' || stanzas.length === 0) return

    translatingRef.current = true
    setTranslating(true)
    clearTranslationFeedback()

    const requestedSource = draftRef.current.source
    const requestedStanzas = stanzas
    const requestedLanguage = detection.language

    try {
      const result = await window.api.translateLyrics({
        source: requestedSource,
        title: draftRef.current.title.trim() || undefined,
        artist: draftRef.current.artist.trim() || undefined,
        language: requestedLanguage
      })

      if (!mountedRef.current) return
      if (!result.ok) {
        setTranslationError(result.error)
        return
      }

      const current = draftRef.current
      if (current.source !== requestedSource) {
        setTranslationError(
          'The lyrics changed while the translation was running, so no fields were updated. Run Translate again.'
        )
        return
      }

      const modelStanzas = parseLyricsTranslationOutput(result.text)
      if (modelStanzas.length === 0) {
        setTranslationError(
          getLyricsTranslationResponseError(result.text) ?? LYRICS_UNPARSEABLE_RESPONSE_ERROR
        )
        setRawTranslationResponse(result.text)
        setShowRawTranslationResponse(false)
        return
      }

      const fill = fillLyricsTranslationsFromModel(
        requestedStanzas,
        modelStanzas,
        current.translations
      )

      if (fill.filledStanzas === 0) {
        setTranslationError(
          'The translation response did not contain usable Romanization or English text. Existing fields were left unchanged.'
        )
        setRawTranslationResponse(result.text)
        setShowRawTranslationResponse(false)
        return
      }

      const mismatchedStanzaNames: string[] = []
      for (const index of fill.changedStanzaIndexes) {
        if (
          getMismatchNotice(
            index,
            requestedStanzas[index],
            getLyricsTranslation(fill.translations, index)
          )
        ) {
          mismatchedStanzaNames.push(getStanzaName(index, requestedStanzas[index]))
        }
      }

      commitDraft({ ...current, translations: fill.translations })

      const warnings: string[] = []
      const totalsMatch = fill.romanization.totalsMatch && fill.english.totalsMatch
      const boundaryNote =
        fill.countsDiffer && totalsMatch
          ? `The AI inferred ${getStanzaCountLabel(fill.responseStanzaCount)} (source: ${fill.sourceStanzaCount}); matching line totals were aligned to your source stanzas.`
          : null

      if (fill.countsDiffer && !totalsMatch) {
        warnings.push(getAlignmentTotalsMessage(fill))
      }
      if (fill.missingBlocks > 0) {
        warnings.push(
          `${fill.missingBlocks} Romanization or English block${fill.missingBlocks === 1 ? '' : 's'} ${fill.missingBlocks === 1 ? 'was' : 'were'} missing or empty and skipped.`
        )
      }
      if (mismatchedStanzaNames.length > 0) {
        warnings.push(
          `Line counts still differ in ${mismatchedStanzaNames.join(', ')}. Check those stanza alerts.`
        )
      }

      if (warnings.length > 0) {
        setTranslationNotice({
          kind: 'warning',
          text: `Translation applied with warnings. ${[...warnings, ...(boundaryNote ? [boundaryNote] : [])].join(' ')}`
        })
      } else {
        setTranslationNotice({
          kind: 'success',
          text: `Filled Romanization and English for ${fill.filledStanzas} stanza${fill.filledStanzas === 1 ? '' : 's'}.${boundaryNote ? ` ${boundaryNote}` : ''}`
        })
      }
    } catch {
      if (mountedRef.current) {
        setTranslationError('Translation failed. Please try again.')
      }
    } finally {
      translatingRef.current = false
      if (mountedRef.current) setTranslating(false)
    }
  }

  return (
    <section className="lyrics-view" aria-labelledby="lyrics-title">
      <header className="lyrics-view__header">
        <h2 id="lyrics-title" className="lyrics-view__title">
          Lyrics
        </h2>
        <p className="lyrics-view__subtitle">
          Build aligned Source, Romanization, and English lyric blocks. Manual editing always works;
          optional DeepSeek translation sends lyrics to the configured Vercel AI Gateway only when
          you click Translate.
        </p>
      </header>

      {copyError && (
        <p className="lyrics-view__notice lyrics-view__notice--error" role="alert">
          {copyError}
        </p>
      )}
      {draftSaveError && (
        <p className="lyrics-view__notice lyrics-view__notice--error" role="alert">
          {draftSaveError}
        </p>
      )}

      <section className="lyrics-view__panel" aria-labelledby="lyrics-input-title">
        <div className="lyrics-view__panel-header">
          <div className="lyrics-view__panel-heading">
            <h3 id="lyrics-input-title" className="lyrics-view__panel-title">
              Lyrics source
            </h3>
            <p id="lyrics-source-help" className="lyrics-view__panel-description">
              Paste Japanese, Korean, or Chinese lyrics. Blank lines separate stanzas; standalone
              labels such as [Verse 1] or [Chorus] are kept above their stanza.
            </p>
          </div>
        </div>

        <div className="lyrics-source__meta">
          <label className="lyrics-field" htmlFor="lyrics-title-input">
            <span className="lyrics-field__label">
              Title <span className="lyrics-field__optional">(optional)</span>
            </span>
            <input
              id="lyrics-title-input"
              className="lyrics-field__input"
              type="text"
              value={draft.title}
              onChange={(event) => handleMetaChange('title', event.target.value)}
              placeholder="Song title"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="lyrics-field" htmlFor="lyrics-artist-input">
            <span className="lyrics-field__label">
              Artist / source <span className="lyrics-field__optional">(optional)</span>
            </span>
            <input
              id="lyrics-artist-input"
              className="lyrics-field__input"
              type="text"
              value={draft.artist}
              onChange={(event) => handleMetaChange('artist', event.target.value)}
              placeholder="Artist or source line"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        </div>

        <label className="lyrics-field" htmlFor="lyrics-source-input">
          <span className="lyrics-field__label">Original lyrics</span>
          <textarea
            id="lyrics-source-input"
            className="lyrics-field__textarea lyrics-field__textarea--source"
            value={draft.source}
            onChange={(event) => handleSourceChange(event.target.value)}
            placeholder="Paste Japanese, Korean, or Chinese lyrics here."
            aria-describedby="lyrics-source-help"
            rows={10}
            spellCheck={false}
          />
        </label>

        <div
          className="lyrics-source__translate"
          data-gateway-key={gatewayKeyState}
          data-translating={translating ? 'true' : 'false'}
        >
          <div className="lyrics-source__translate-row">
            <Button
              variant="primary"
              size="md"
              loading={translating}
              disabled={gatewayKeyState !== 'set' || !hasStanzas || translating}
              onClick={() => void handleTranslate()}
            >
              Translate with DeepSeek
            </Button>
            <p className="lyrics-source__translate-hint">{translationHint}</p>
          </div>
          {gatewayCheckError && (
            <p
              className="lyrics-source__translate-message lyrics-source__translate-message--error"
              role="alert"
            >
              {gatewayCheckError}
            </p>
          )}
          {translationError && (
            <p
              className="lyrics-source__translate-message lyrics-source__translate-message--error"
              role="alert"
            >
              {translationError}
            </p>
          )}
          {translationNotice && (
            <p
              className={`lyrics-source__translate-message lyrics-source__translate-message--${translationNotice.kind}`}
              role={translationNotice.kind === 'warning' ? 'alert' : 'status'}
            >
              {translationNotice.text}
            </p>
          )}
          {rawTranslationResponse !== null && (
            <div className="lyrics-source__raw">
              <Button
                variant="secondary"
                size="sm"
                aria-expanded={showRawTranslationResponse}
                aria-controls="lyrics-raw-translation-response"
                onClick={() => setShowRawTranslationResponse((current) => !current)}
              >
                {showRawTranslationResponse ? 'Hide raw response' : 'Show raw response'}
              </Button>
              {showRawTranslationResponse && (
                <pre
                  id="lyrics-raw-translation-response"
                  className="lyrics-source__raw-text"
                  aria-label="Raw translation response"
                  data-raw-translation-response="true"
                  tabIndex={0}
                >
                  {rawTranslationResponse}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="lyrics-detection">
          <p
            className="lyrics-detection__main"
            role="status"
            data-detected-language={hasStanzas ? detection.language : 'undetermined'}
          >
            {hasStanzas
              ? `Detected source language: ${detection.language}`
              : 'Detected source language: waiting for lyrics'}
          </p>
          {hasStanzas && (
            <p className="lyrics-detection__detail">{getDetectionDetail(detection)}</p>
          )}
        </div>
      </section>

      <section className="lyrics-stanzas" aria-labelledby="lyrics-stanzas-title">
        <div className="lyrics-view__section-header">
          <div className="lyrics-view__panel-heading">
            <h3 id="lyrics-stanzas-title" className="lyrics-view__section-title">
              Stanza alignment
            </h3>
            <p className="lyrics-view__section-description">
              Fill Romanization and English manually or use Translate with DeepSeek, one line per
              source line. Mismatch warnings never block copying.
            </p>
          </div>
        </div>

        {hasStanzas ? (
          <div className="lyrics-stanzas__list">
            {stanzas.map((stanza, index) => {
              const translation = getLyricsTranslation(draft.translations, index)
              const sourceText = stanza.lines.join('\n')
              const romanizationText = normalizeLyricsBlockText(translation.romanization)
              const englishText = normalizeLyricsBlockText(translation.english)
              const mismatchNotice = getMismatchNotice(index, stanza, translation)
              const sourceCopyKey = `stanza-${index}-source`
              const romanizationCopyKey = `stanza-${index}-romanization`
              const englishCopyKey = `stanza-${index}-english`
              const rows = Math.max(stanza.lines.length, 4)

              return (
                <article
                  key={index}
                  className="lyrics-stanza"
                  aria-labelledby={`lyrics-stanza-${index}-title`}
                  data-stanza-index={index}
                >
                  <header className="lyrics-stanza__header">
                    <h4 id={`lyrics-stanza-${index}-title`} className="lyrics-stanza__title">
                      Stanza {index + 1}
                    </h4>
                    <span className="lyrics-stanza__source-count">
                      {getLineCountLabel(stanza.lines.length)} of source
                    </span>
                  </header>

                  {stanza.labels.length > 0 && (
                    <div className="lyrics-stanza__labels">
                      {stanza.labels.map((label, labelIndex) => (
                        <p key={`${label}-${labelIndex}`} className="lyrics-stanza__label">
                          {label}
                        </p>
                      ))}
                    </div>
                  )}

                  {mismatchNotice && (
                    <p className="lyrics-stanza__alert" role="alert">
                      {mismatchNotice}
                    </p>
                  )}

                  <div className="lyrics-stanza__blocks">
                    <div className="lyrics-block" data-block="source">
                      <LyricsBlockHeader
                        heading={`### [Source language: ${detection.language}]`}
                        countLabel={getLineCountLabel(stanza.lines.length)}
                        copyKey={sourceCopyKey}
                        copyLabel={`Copy source text for stanza ${index + 1}`}
                        copiedKey={copiedKey}
                        onCopy={() => void handleCopy(sourceCopyKey, sourceText)}
                      />
                      <pre
                        className="lyrics-block__source"
                        aria-label={`Source text for stanza ${index + 1}`}
                        tabIndex={0}
                      >
                        {sourceText}
                      </pre>
                    </div>

                    <div className="lyrics-block" data-block="romanization">
                      <LyricsBlockHeader
                        heading="### Romanization"
                        countLabel={getLineCountLabel(countLyricsLines(translation.romanization))}
                        copyKey={romanizationCopyKey}
                        copyLabel={`Copy Romanization for stanza ${index + 1}`}
                        copiedKey={copiedKey}
                        onCopy={() => void handleCopy(romanizationCopyKey, romanizationText)}
                      />
                      <textarea
                        className="lyrics-block__textarea"
                        aria-label={`Romanization for stanza ${index + 1}`}
                        data-block="romanization"
                        data-stanza-index={index}
                        rows={rows}
                        wrap="off"
                        spellCheck={false}
                        value={translation.romanization}
                        onChange={(event) =>
                          handleTranslationChange(index, 'romanization', event.target.value)
                        }
                        placeholder="Romanization, one line per source line"
                      />
                    </div>

                    <div className="lyrics-block" data-block="english">
                      <LyricsBlockHeader
                        heading="### English"
                        countLabel={getLineCountLabel(countLyricsLines(translation.english))}
                        copyKey={englishCopyKey}
                        copyLabel={`Copy English for stanza ${index + 1}`}
                        copiedKey={copiedKey}
                        onCopy={() => void handleCopy(englishCopyKey, englishText)}
                      />
                      <textarea
                        className="lyrics-block__textarea"
                        aria-label={`English for stanza ${index + 1}`}
                        data-block="english"
                        data-stanza-index={index}
                        rows={rows}
                        wrap="off"
                        spellCheck={false}
                        value={translation.english}
                        onChange={(event) =>
                          handleTranslationChange(index, 'english', event.target.value)
                        }
                        placeholder="English, one line per source line"
                      />
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <p className="lyrics-stanzas__empty">
            No stanzas yet. Paste lyrics above to create stanza editors and a formatted output.
          </p>
        )}
      </section>

      <section className="lyrics-view__panel lyrics-output" aria-labelledby="lyrics-output-title">
        <div className="lyrics-view__panel-header">
          <div className="lyrics-view__panel-heading">
            <h3 id="lyrics-output-title" className="lyrics-view__panel-title">
              Formatted output
            </h3>
            <p className="lyrics-view__panel-description">
              Three fenced Markdown blocks per stanza in Source, Romanization, English order. The
              title and artist/source line, when supplied, are included above the stanzas. Each
              block’s Copy action copies only its text; Copy all copies this full document.
            </p>
          </div>
          <div className="lyrics-copy-all">
            <span className="lyrics-copy-status" role="status" data-copy-status="all">
              {copiedKey === 'all' ? 'Copied!' : ''}
            </span>
            <Button
              variant="primary"
              size="sm"
              data-copy-key="all"
              aria-label="Copy all formatted lyrics"
              disabled={formattedOutput === ''}
              onClick={() => void handleCopy('all', formattedOutput)}
            >
              Copy all
            </Button>
          </div>
        </div>

        {formattedOutput === '' ? (
          <p className="lyrics-output__empty">Paste lyrics above to build the formatted output.</p>
        ) : (
          <pre
            id="lyrics-formatted-output"
            className="lyrics-output__text"
            aria-label="Formatted lyrics Markdown"
            tabIndex={0}
          >
            {formattedOutput}
          </pre>
        )}
      </section>
    </section>
  )
}

export default LyricsView
