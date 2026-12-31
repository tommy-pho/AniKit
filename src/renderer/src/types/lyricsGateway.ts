export const LYRICS_GATEWAY_DEFAULT_MODEL = 'deepseek/deepseek-v4.1-flash'
export const LYRICS_GATEWAY_DEFAULT_BASE_URL = 'https://ai-gateway.vercel.sh/v1'

export const LYRICS_GET_GATEWAY_SETTINGS_CHANNEL = 'lyrics:get-gateway-settings'
export const LYRICS_SAVE_GATEWAY_SETTINGS_CHANNEL = 'lyrics:save-gateway-settings'
export const LYRICS_REMOVE_GATEWAY_KEY_CHANNEL = 'lyrics:remove-gateway-key'
export const LYRICS_TEST_GATEWAY_CONNECTION_CHANNEL = 'lyrics:test-connection'
export const LYRICS_TRANSLATE_CHANNEL = 'lyrics:translate'

export interface LyricsGatewaySettings {
  hasKey: boolean
  model: string
  baseUrl: string
}

export interface LyricsGatewaySaveInput {
  apiKey?: string
  model: string
  baseUrl: string
}

export type LyricsGatewaySettingsResult =
  { ok: true; settings: LyricsGatewaySettings } | { ok: false; error: string }

export type LyricsGatewayTestResult = { ok: true } | { ok: false; error: string }

export interface LyricsTranslateInput {
  source: string
  title?: string
  artist?: string
  language?: string
}

export type LyricsTranslateResult = { ok: true; text: string } | { ok: false; error: string }
