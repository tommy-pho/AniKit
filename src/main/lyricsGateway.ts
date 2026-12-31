import { app, ipcMain } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { LYRICS_ENGINE_PROMPT } from './lyricsEnginePrompt'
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
const REQUEST_TIMEOUT_MS = 60_000
const REQUEST_BUSY_ERROR =
  'A request to the AI Gateway is already in progress. Please wait for it to finish.'
const NO_API_KEY_ERROR = 'No API key is configured. Add one in Settings → Lyrics.'
const TIMEOUT_ERROR = 'The AI Gateway request timed out after 60 seconds.'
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

async function requestGatewayCompletion(
  messages: GatewayMessage[],
  settings: StoredGatewaySettings
): Promise<LyricsTranslateResult> {
  if (requestInFlight) return { ok: false, error: REQUEST_BUSY_ERROR }
  if (settings.apiKey === '') return { ok: false, error: NO_API_KEY_ERROR }

  const endpoint = getChatCompletionsUrl(settings.baseUrl)
  if (endpoint === null) {
    return { ok: false, error: 'The Base URL is invalid. Check Settings → Lyrics.' }
  }

  requestInFlight = true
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
    } catch {
      return { ok: false, error: timedOut ? TIMEOUT_ERROR : NETWORK_ERROR }
    }

    if (!response.ok) return { ok: false, error: getGatewayErrorForStatus(response.status) }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      return { ok: false, error: timedOut ? TIMEOUT_ERROR : INVALID_RESPONSE_ERROR }
    }

    const text = extractAssistantText(payload)
    if (text === null) return { ok: false, error: INVALID_RESPONSE_ERROR }

    return { ok: true, text }
  } finally {
    clearTimeout(timeout)
    requestInFlight = false
  }
}

async function testGatewayConnection(): Promise<LyricsGatewayTestResult> {
  const settings = await readStoredSettings()
  const result = await requestGatewayCompletion(
    [{ role: 'user', content: 'Reply with OK.' }],
    settings
  )

  return result.ok ? { ok: true } : { ok: false, error: result.error }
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
      return requestGatewayCompletion(
        [
          { role: 'system', content: LYRICS_ENGINE_PROMPT },
          { role: 'user', content: buildLyricsUserMessage(parsed) }
        ],
        settings
      )
    }
  )
}
