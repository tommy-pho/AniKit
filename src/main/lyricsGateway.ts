import { app, ipcMain } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { LYRICS_ENGINE_PROMPT } from './lyricsEnginePrompt'
import { splitLyricsForGateway } from './lyricsBatching'
import { parseLyricsTranslationOutput } from '../renderer/src/utils/lyrics'
import {
  LYRICS_GATEWAY_DEFAULT_BASE_URL,
  LYRICS_GATEWAY_DEFAULT_MODEL,
  LYRICS_GET_GATEWAY_SETTINGS_CHANNEL,
  LYRICS_REMOVE_GATEWAY_KEY_CHANNEL,
  LYRICS_SAVE_GATEWAY_SETTINGS_CHANNEL,
  LYRICS_TEST_GATEWAY_CONNECTION_CHANNEL,
  LYRICS_TRANSLATE_CHANNEL,
  type LyricsGatewaySettings,
  type LyricsGatewaySettingsResult,
  type LyricsGatewayTestResult,
  type LyricsTranslateInput,
  type LyricsTranslateResult
} from '../renderer/src/types/lyricsGateway'

const LYRICS_GATEWAY_KEY_FILE_NAME = 'ai-gateway-key.json'
const REQUEST_TIMEOUT_MS = 300_000
const REQUEST_RETRY_DELAY_MS = 2_000
const MAX_REQUEST_ATTEMPTS = 2
const DIAGNOSTIC_PREFIX_LENGTH = 400
const REQUEST_BUSY_ERROR =
  'A request to the AI Gateway is already in progress. Please wait for it to finish.'
const NO_API_KEY_ERROR = 'No API key is configured. Add one in Settings → Lyrics.'
const TIMEOUT_ERROR = `The AI Gateway request timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds.`
const GATEWAY_CLOSED_ERROR =
  'The AI Gateway closed the request before completing it (HTTP 499). Try again.'
const NETWORK_ERROR = 'Could not reach the AI Gateway. Check the network connection and Base URL.'
const INVALID_RESPONSE_ERROR = 'The AI Gateway returned an invalid response.'

interface StoredGatewaySettings {
  apiKey: string
  model: string
  baseUrl: string
}

interface GatewayMessage {
  role: 'system' | 'user'
  content: string
}

type SaveInput =
  { ok: true; model: string; baseUrl: string; apiKey?: string } | { ok: false; error: string }

type CompletionAttempt =
  { ok: true; text: string } | { ok: false; error: string; retryable: boolean }

type GatewaySetup = { ok: true; endpoint: string } | { ok: false; error: string }

let requestInFlight = false

function getGatewaySettingsFilePath(): string {
  return join(app.getPath('userData'), LYRICS_GATEWAY_KEY_FILE_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function defaultGatewaySettings(): StoredGatewaySettings {
  return {
    apiKey: '',
    model: LYRICS_GATEWAY_DEFAULT_MODEL,
    baseUrl: LYRICS_GATEWAY_DEFAULT_BASE_URL
  }
}

async function readStoredSettings(): Promise<StoredGatewaySettings> {
  try {
    const raw = await fs.readFile(getGatewaySettingsFilePath(), 'utf8')
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return defaultGatewaySettings()

    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model:
        typeof parsed.model === 'string' && parsed.model.trim() !== ''
          ? parsed.model.trim()
          : LYRICS_GATEWAY_DEFAULT_MODEL,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() !== ''
          ? parsed.baseUrl.trim()
          : LYRICS_GATEWAY_DEFAULT_BASE_URL
    }
  } catch {
    return defaultGatewaySettings()
  }
}

async function writeStoredSettings(settings: StoredGatewaySettings): Promise<boolean> {
  try {
    const payload: Record<string, string> = {
      model: settings.model,
      baseUrl: settings.baseUrl
    }
    if (settings.apiKey !== '') payload.apiKey = settings.apiKey

    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(getGatewaySettingsFilePath(), `${JSON.stringify(payload, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600
    })
    return true
  } catch {
    return false
  }
}

function toPublicSettings(settings: StoredGatewaySettings): LyricsGatewaySettings {
  return {
    hasKey: settings.apiKey !== '',
    model: settings.model,
    baseUrl: settings.baseUrl
  }
}

function isValidBaseUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

function getChatCompletionsUrl(baseUrl: string): string | null {
  try {
    const url = new URL(baseUrl)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

    url.pathname = `${url.pathname.replace(/\/+$/u, '')}/chat/completions`
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

function parseSaveInput(value: unknown): SaveInput {
  if (!isRecord(value)) return { ok: false, error: 'Enter a model and Base URL.' }
  if (typeof value.model !== 'string' || typeof value.baseUrl !== 'string') {
    return { ok: false, error: 'Enter a model and Base URL.' }
  }
  if (value.apiKey !== undefined && typeof value.apiKey !== 'string') {
    return { ok: false, error: 'The API key must be text.' }
  }

  const model = value.model.trim()
  const baseUrl = value.baseUrl.trim()
  if (model === '') return { ok: false, error: 'Enter a model name.' }
  if (!isValidBaseUrl(baseUrl)) {
    return { ok: false, error: 'Base URL must be a valid http or https URL.' }
  }

  const apiKey = typeof value.apiKey === 'string' ? value.apiKey.trim() : undefined
  if (apiKey !== undefined && /[\r\n]/u.test(apiKey)) {
    return { ok: false, error: 'The API key contains invalid line breaks.' }
  }

  return {
    ok: true,
    model,
    baseUrl,
    ...(apiKey !== undefined && apiKey !== '' ? { apiKey } : {})
  }
}

async function getGatewaySettingsResult(): Promise<LyricsGatewaySettingsResult> {
  return { ok: true, settings: toPublicSettings(await readStoredSettings()) }
}

async function saveGatewaySettingsResult(value: unknown): Promise<LyricsGatewaySettingsResult> {
  const input = parseSaveInput(value)
  if (!input.ok) return input

  const current = await readStoredSettings()
  const next: StoredGatewaySettings = {
    apiKey: input.apiKey ?? current.apiKey,
    model: input.model,
    baseUrl: input.baseUrl
  }

  if (!(await writeStoredSettings(next))) {
    return { ok: false, error: 'Could not save the AI Gateway settings.' }
  }

  return { ok: true, settings: toPublicSettings(next) }
}

async function removeGatewayKeyResult(): Promise<LyricsGatewaySettingsResult> {
  const current = await readStoredSettings()
  if (current.apiKey === '') {
    return { ok: true, settings: toPublicSettings(current) }
  }

  const next: StoredGatewaySettings = { ...current, apiKey: '' }
  if (!(await writeStoredSettings(next))) {
    return { ok: false, error: 'Could not remove the API key.' }
  }

  return { ok: true, settings: toPublicSettings(next) }
}

function parseTranslateInput(value: unknown): LyricsTranslateInput | null {
  if (!isRecord(value) || typeof value.source !== 'string' || value.source.trim() === '') {
    return null
  }

  const title = value.title
  const artist = value.artist
  const language = value.language
  if (
    (title !== undefined && typeof title !== 'string') ||
    (artist !== undefined && typeof artist !== 'string') ||
    (language !== undefined && typeof language !== 'string')
  ) {
    return null
  }

  return {
    source: value.source,
    title,
    artist,
    language
  }
}

function normalizeContext(value: string | undefined): string {
  return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : ''
}

function buildLyricsUserMessage(input: LyricsTranslateInput): string {
  const title = normalizeContext(input.title)
  const artist = normalizeContext(input.artist)
  const language = normalizeContext(input.language)
  const context: string[] = []

  if (title !== '') context.push(`Title: ${title}`)
  if (artist !== '') context.push(`Artist / source: ${artist}`)
  if (language !== '') context.push(`Detected source language: ${language}`)

  return context.length > 0
    ? `${context.join('\n')}\n\nOriginal lyrics:\n${input.source}`
    : input.source
}

function getGatewayErrorForStatus(status: number): string {
  if (status === 401) return 'Invalid API key. Check the key in Settings → Lyrics.'
  if (status === 429) {
    return 'Token Pass 5-hour window limit reached. Retry after the window resets.'
  }
  if (status === 403) {
    return 'Token Pass monthly allowance used up. This scoped key has no fallback.'
  }
  if (status === 404) return 'Model not found. Check the model name in Settings → Lyrics.'
  return `The AI Gateway request failed (HTTP ${status}).`
}

function extractAssistantText(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.choices) || payload.choices.length === 0) {
    return null
  }

  const firstChoice = payload.choices[0]
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) return null

  const content = firstChoice.message.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    const text: string[] = []

    for (const part of content) {
      if (typeof part === 'string') text.push(part)
      else if (isRecord(part) && typeof part.text === 'string') text.push(part.text)
      else return null
    }

    return text.join('')
  }

  return null
}

function extractGatewayPayloadError(payload: unknown): string | null {
  if (!isRecord(payload) || !('error' in payload)) return null

  const error = payload.error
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

function prepareGatewayRequest(settings: StoredGatewaySettings): GatewaySetup {
  if (settings.apiKey === '') return { ok: false, error: NO_API_KEY_ERROR }

  const endpoint = getChatCompletionsUrl(settings.baseUrl)
  if (endpoint === null) {
    return { ok: false, error: 'The Base URL is invalid. Check Settings → Lyrics.' }
  }

  return { ok: true, endpoint }
}

function isTimeoutError(error: unknown): boolean {
  let current: unknown = error

  for (let depth = 0; depth < 3; depth += 1) {
    if (typeof current !== 'object' || current === null) return false

    const candidate = current as { name?: unknown; code?: unknown; cause?: unknown }
    if (
      candidate.name === 'AbortError' ||
      candidate.name === 'TimeoutError' ||
      candidate.code === 'UND_ERR_HEADERS_TIMEOUT' ||
      candidate.code === 'UND_ERR_BODY_TIMEOUT' ||
      candidate.code === 'UND_ERR_CONNECT_TIMEOUT' ||
      candidate.code === 'UND_ERR_ABORTED'
    ) {
      return true
    }

    current = candidate.cause
  }

  return false
}

function waitForRetry(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, REQUEST_RETRY_DELAY_MS))
}

async function fetchGatewayAttempt(
  endpoint: string,
  messages: GatewayMessage[],
  settings: StoredGatewaySettings
): Promise<CompletionAttempt> {
  const controller = new AbortController()
  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)

  try {
    let response: Awaited<ReturnType<typeof fetch>>

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${settings.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: settings.model,
          messages
        }),
        signal: controller.signal
      })
    } catch (error) {
      if (timedOut || isTimeoutError(error)) {
        return { ok: false, error: TIMEOUT_ERROR, retryable: true }
      }
      return { ok: false, error: NETWORK_ERROR, retryable: false }
    }

    if (response.status === 499) {
      return { ok: false, error: GATEWAY_CLOSED_ERROR, retryable: true }
    }

    if (!response.ok) {
      return { ok: false, error: getGatewayErrorForStatus(response.status), retryable: false }
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch (error) {
      if (timedOut || isTimeoutError(error)) {
        return { ok: false, error: TIMEOUT_ERROR, retryable: true }
      }
      return { ok: false, error: INVALID_RESPONSE_ERROR, retryable: false }
    }

    const text = extractAssistantText(payload)
    if (text === null) {
      const payloadError = extractGatewayPayloadError(payload)
      if (payloadError !== null) {
        return { ok: false, error: payloadError, retryable: false }
      }
      return { ok: false, error: INVALID_RESPONSE_ERROR, retryable: false }
    }

    return { ok: true, text }
  } finally {
    clearTimeout(timeout)
  }
}

async function completeGatewayRequest(
  endpoint: string,
  messages: GatewayMessage[],
  settings: StoredGatewaySettings
): Promise<LyricsTranslateResult> {
  for (let attempt = 0; attempt < MAX_REQUEST_ATTEMPTS; attempt += 1) {
    const result = await fetchGatewayAttempt(endpoint, messages, settings)
    if (result.ok) return result
    if (!result.retryable || attempt === MAX_REQUEST_ATTEMPTS - 1) {
      return { ok: false, error: result.error }
    }
    await waitForRetry()
  }

  return { ok: false, error: TIMEOUT_ERROR }
}

async function withGatewayAccess<T>(
  setup: Extract<GatewaySetup, { ok: true }>,
  busyResult: T,
  operation: (endpoint: string) => Promise<T>
): Promise<T> {
  if (requestInFlight) return busyResult
  requestInFlight = true

  try {
    return await operation(setup.endpoint)
  } finally {
    requestInFlight = false
  }
}

function buildTranslationMessages(input: LyricsTranslateInput): GatewayMessage[] {
  return [
    { role: 'system', content: LYRICS_ENGINE_PROMPT },
    { role: 'user', content: buildLyricsUserMessage(input) }
  ]
}

async function testGatewayConnection(): Promise<LyricsGatewayTestResult> {
  const settings = await readStoredSettings()
  const setup = prepareGatewayRequest(settings)
  if (!setup.ok) return { ok: false, error: setup.error }

  return withGatewayAccess(setup, { ok: false, error: REQUEST_BUSY_ERROR }, async (endpoint) => {
    const result = await completeGatewayRequest(
      endpoint,
      [{ role: 'user', content: 'Reply with OK.' }],
      settings
    )
    return result.ok ? { ok: true } : { ok: false, error: result.error }
  })
}

export function registerLyricsGatewayHandlers(): void {
  ipcMain.handle(LYRICS_GET_GATEWAY_SETTINGS_CHANNEL, async () => getGatewaySettingsResult())
  ipcMain.handle(LYRICS_SAVE_GATEWAY_SETTINGS_CHANNEL, async (_event, input: unknown) =>
    saveGatewaySettingsResult(input)
  )
  ipcMain.handle(LYRICS_REMOVE_GATEWAY_KEY_CHANNEL, async () => removeGatewayKeyResult())
  ipcMain.handle(LYRICS_TEST_GATEWAY_CONNECTION_CHANNEL, async () => testGatewayConnection())
  ipcMain.handle(
    LYRICS_TRANSLATE_CHANNEL,
    async (_event, input: unknown): Promise<LyricsTranslateResult> => {
      const parsed = parseTranslateInput(input)
      if (!parsed) return { ok: false, error: 'Enter some lyrics to translate.' }

      const settings = await readStoredSettings()
      const setup = prepareGatewayRequest(settings)
      if (!setup.ok) return { ok: false, error: setup.error }
      const parts = splitLyricsForGateway(parsed)

      return withGatewayAccess(
        setup,
        { ok: false, error: REQUEST_BUSY_ERROR },
        async (endpoint) => {
          const texts: string[] = []

          for (const part of parts) {
            const result = await completeGatewayRequest(
              endpoint,
              buildTranslationMessages(part),
              settings
            )
            if (!result.ok) return result
            texts.push(result.text)
          }

          const combinedText = texts.join('\n\n')
          if (parseLyricsTranslationOutput(combinedText).length === 0) {
            const prefix = combinedText.slice(0, DIAGNOSTIC_PREFIX_LENGTH)
            const safePrefix =
              settings.apiKey === '' ? prefix : prefix.split(settings.apiKey).join('[redacted]')
            console.warn(
              `[lyrics] Translation response could not be parsed. length=${combinedText.length} prefix=${JSON.stringify(safePrefix)}`
            )
          }

          return { ok: true, text: combinedText }
        }
      )
    }
  )
}
