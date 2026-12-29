export interface HeaderFade {
  enabled?: boolean
  from?: string
  to?: string
  start?: number
  end?: number
}

export interface ResolvedHeaderFade {
  enabled: boolean
  from: string
  to: string
  start: number
  end: number
}

export const HEADER_FADE_DEFAULTS: ResolvedHeaderFade = {
  enabled: true,
  from: 'transparent',
  to: 'var(--surface-raised)',
  start: 40,
  end: 100
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i
const TOKEN_COLOR = /^var\(--[a-z0-9-]+\)$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isHeaderFadePercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

export function isHeaderFadeColor(value: unknown): value is string {
  if (typeof value !== 'string') return false

  const trimmed = value.trim()

  return (
    trimmed.toLowerCase() === 'transparent' || HEX_COLOR.test(trimmed) || TOKEN_COLOR.test(trimmed)
  )
}

export function isHeaderFade(value: unknown): value is HeaderFade {
  if (!isRecord(value)) return false

  return (
    (value.enabled === undefined || typeof value.enabled === 'boolean') &&
    (value.from === undefined || isHeaderFadeColor(value.from)) &&
    (value.to === undefined || isHeaderFadeColor(value.to)) &&
    (value.start === undefined || isHeaderFadePercent(value.start)) &&
    (value.end === undefined || isHeaderFadePercent(value.end))
  )
}

function resolveColor(value: unknown, fallback: string): string {
  if (!isHeaderFadeColor(value)) return fallback

  const trimmed = value.trim()
  return trimmed.toLowerCase() === 'transparent' ? 'transparent' : trimmed
}

export function resolveHeaderFade(value: HeaderFade | undefined): ResolvedHeaderFade {
  return {
    enabled: typeof value?.enabled === 'boolean' ? value.enabled : HEADER_FADE_DEFAULTS.enabled,
    from: resolveColor(value?.from, HEADER_FADE_DEFAULTS.from),
    to: resolveColor(value?.to, HEADER_FADE_DEFAULTS.to),
    start: isHeaderFadePercent(value?.start) ? value.start : HEADER_FADE_DEFAULTS.start,
    end: isHeaderFadePercent(value?.end) ? value.end : HEADER_FADE_DEFAULTS.end
  }
}

export function compactHeaderFade(value: ResolvedHeaderFade): HeaderFade | undefined {
  const compact: HeaderFade = {}

  if (value.enabled !== HEADER_FADE_DEFAULTS.enabled) compact.enabled = value.enabled
  if (value.from !== HEADER_FADE_DEFAULTS.from) compact.from = value.from
  if (value.to !== HEADER_FADE_DEFAULTS.to) compact.to = value.to
  if (value.start !== HEADER_FADE_DEFAULTS.start) compact.start = value.start
  if (value.end !== HEADER_FADE_DEFAULTS.end) compact.end = value.end

  return Object.keys(compact).length === 0 ? undefined : compact
}

export function getHeaderFadeHexValue(value: string, fallback = '#ffffff'): string {
  const trimmed = value.trim()
  return HEX_COLOR.test(trimmed) ? trimmed.toLowerCase() : fallback
}
