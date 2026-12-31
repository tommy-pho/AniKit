import { useEffect, useState } from 'react'
import {
  LYRICS_GATEWAY_DEFAULT_BASE_URL,
  LYRICS_GATEWAY_DEFAULT_MODEL
} from '../types/lyricsGateway'
import Button from './Button'
import './LyricsGatewaySettings.css'

type BusyAction = 'saving' | 'testing' | 'removing' | null
type Notice = { kind: 'success' | 'error'; text: string }

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : fallback
}

function LyricsGatewaySettings(): React.JSX.Element {
  const [hasKey, setHasKey] = useState(false)
  const [model, setModel] = useState(LYRICS_GATEWAY_DEFAULT_MODEL)
  const [baseUrl, setBaseUrl] = useState(LYRICS_GATEWAY_DEFAULT_BASE_URL)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<BusyAction>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const controlsDisabled = loading || busy !== null
  const canTest = !controlsDisabled && (hasKey || apiKeyInput.trim() !== '')

  useEffect(() => {
    let cancelled = false

    void window.api
      .getLyricsGatewaySettings()
      .then((result) => {
        if (cancelled) return

        if (result.ok) {
          setHasKey(result.settings.hasKey)
          setModel(result.settings.model)
          setBaseUrl(result.settings.baseUrl)
          setNotice(null)
        } else {
          setNotice({ kind: 'error', text: result.error })
        }

        setLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setNotice({
          kind: 'error',
          text: getErrorMessage(error, 'Could not load the AI Gateway settings.')
        })
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const saveForm = async (): Promise<boolean> => {
    const trimmedKey = apiKeyInput.trim()
    const result = await window.api.saveLyricsGatewaySettings({
      ...(trimmedKey !== '' ? { apiKey: trimmedKey } : {}),
      model,
      baseUrl
    })

    if (!result.ok) {
      setNotice({ kind: 'error', text: result.error })
      return false
    }

    setHasKey(result.settings.hasKey)
    setModel(result.settings.model)
    setBaseUrl(result.settings.baseUrl)
    setApiKeyInput('')
    return true
  }

  const handleSave = async (): Promise<void> => {
    if (controlsDisabled) return

    setBusy('saving')
    setNotice(null)

    try {
      if (await saveForm()) {
        setNotice({ kind: 'success', text: 'AI Gateway settings saved.' })
      }
    } catch (error) {
      setNotice({
        kind: 'error',
        text: getErrorMessage(error, 'Could not save the AI Gateway settings.')
      })
    } finally {
      setBusy(null)
    }
  }

  const handleTest = async (): Promise<void> => {
    if (!canTest) return

    setBusy('testing')
    setNotice(null)

    try {
      if (!(await saveForm())) return

      const result = await window.api.testLyricsGatewayConnection()

      if (!result.ok) {
        setNotice({ kind: 'error', text: `Connection test failed: ${result.error}` })
        return
      }

      setNotice({ kind: 'success', text: 'Connection successful.' })
    } catch (error) {
      setNotice({
        kind: 'error',
        text: getErrorMessage(error, 'The connection test could not be completed.')
      })
    } finally {
      setBusy(null)
    }
  }

  const handleRemove = async (): Promise<void> => {
    if (loading || busy !== null || !hasKey) return

    setBusy('removing')
    setNotice(null)

    try {
      const result = await window.api.removeLyricsGatewayKey()

      if (!result.ok) {
        setNotice({ kind: 'error', text: result.error })
        return
      }

      setHasKey(result.settings.hasKey)
      setModel(result.settings.model)
      setBaseUrl(result.settings.baseUrl)
      setApiKeyInput('')
      setNotice({ kind: 'success', text: 'API key removed.' })
    } catch (error) {
      setNotice({
        kind: 'error',
        text: getErrorMessage(error, 'Could not remove the API key.')
      })
    } finally {
      setBusy(null)
    }
  }

  const keyStatus = loading ? 'loading' : hasKey ? 'set' : 'unset'

  return (
    <section
      className="settings-view__panel lyrics-gateway-settings"
      aria-labelledby="lyrics-gateway-settings-title"
      data-loading={loading ? 'true' : 'false'}
      data-busy={busy ?? ''}
    >
      <div className="settings-view__panel-header">
        <div className="settings-view__panel-heading">
          <h3 id="lyrics-gateway-settings-title" className="settings-view__panel-title">
            Lyrics
          </h3>
          <p className="settings-view__panel-description">
            Optional Vercel AI Gateway translation for the Lyrics tool. Manual Romanization and
            English remain available without a key.
          </p>
        </div>
      </div>

      <div className="lyrics-gateway-settings__form">
        <div className="lyrics-gateway-settings__fields">
          <div className="settings-view__field lyrics-gateway-settings__field--wide">
            <div className="lyrics-gateway-settings__key-header">
              <label htmlFor="lyrics-gateway-api-key" className="settings-view__field-label">
                API key
              </label>
              <p
                className="lyrics-gateway-settings__key-status"
                role="status"
                data-has-key={keyStatus}
              >
                {loading
                  ? 'Checking saved API key…'
                  : hasKey
                    ? 'API key is set.'
                    : 'No API key is set.'}
              </p>
            </div>
            <input
              id="lyrics-gateway-api-key"
              className="settings-view__input"
              type="password"
              value={apiKeyInput}
              onChange={(event) => setApiKeyInput(event.target.value)}
              placeholder={
                hasKey
                  ? 'Enter a new key to replace the saved key'
                  : 'Enter your Token Pass API key'
              }
              aria-describedby="lyrics-gateway-token-note lyrics-gateway-storage-note"
              autoComplete="off"
              spellCheck={false}
              disabled={controlsDisabled}
            />
          </div>

          <div className="settings-view__field">
            <label htmlFor="lyrics-gateway-model" className="settings-view__field-label">
              Model
            </label>
            <input
              id="lyrics-gateway-model"
              className="settings-view__input"
              type="text"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder={LYRICS_GATEWAY_DEFAULT_MODEL}
              autoComplete="off"
              spellCheck={false}
              disabled={controlsDisabled}
            />
          </div>

          <div className="settings-view__field">
            <label htmlFor="lyrics-gateway-base-url" className="settings-view__field-label">
              Base URL
            </label>
            <input
              id="lyrics-gateway-base-url"
              className="settings-view__input"
              type="text"
              inputMode="url"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder={LYRICS_GATEWAY_DEFAULT_BASE_URL}
              autoComplete="off"
              spellCheck={false}
              disabled={controlsDisabled}
            />
          </div>
        </div>

        <div className="lyrics-gateway-settings__actions">
          <Button
            variant="primary"
            size="sm"
            loading={busy === 'saving'}
            disabled={controlsDisabled}
            onClick={() => void handleSave()}
          >
            Save settings
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busy === 'testing'}
            disabled={!canTest}
            onClick={() => void handleTest()}
          >
            Test connection
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busy === 'removing'}
            disabled={controlsDisabled || !hasKey}
            onClick={() => void handleRemove()}
          >
            Remove API key
          </Button>
        </div>

        {notice && (
          <p
            className={`settings-view__notice lyrics-gateway-settings__notice lyrics-gateway-settings__notice--${notice.kind}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        )}

        <p id="lyrics-gateway-token-note" className="lyrics-gateway-settings__note">
          Token Pass keys are scoped to Token Pass models. If the monthly allowance or 5-hour window
          is exhausted, requests fail with 429 or 403 until reset.
        </p>

        <p id="lyrics-gateway-storage-note" className="settings-view__hint">
          AniKit stores the API key in the main process under its userData folder (
          <code>ai-gateway-key.json</code>), never in localStorage, the JSON store, or backups. The
          Model and Base URL are kept in the same local settings file.
        </p>
      </div>
    </section>
  )
}

export default LyricsGatewaySettings
