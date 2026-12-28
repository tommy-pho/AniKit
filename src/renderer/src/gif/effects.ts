export type ShinyMode = 'sheen' | 'rainbow' | 'both'
export type ShinyModeSelection = 'off' | ShinyMode
export type ShinyDirection = 'diagonal' | 'horizontal'
export type ShinyColorPresetId = 'pink' | 'magenta' | 'orange' | 'teal' | 'blue' | 'full-rainbow'

export interface ShinyEffect {
  mode: ShinyMode
  speed: number
  intensity: number
  hueCycle: number
  direction: ShinyDirection
  /** Base hue in degrees (0-360); defaults to the pink/magenta range. */
  baseHue?: number
  /** Hue spread in degrees; 360 gives a full rainbow. */
  hueSpread?: number
}

export interface ResolvedShinyEffect extends ShinyEffect {
  baseHue: number
  hueSpread: number
}

export interface ShinyModeOption {
  value: ShinyModeSelection
  label: string
}

export interface ShinyDirectionOption {
  value: ShinyDirection
  label: string
}

export interface ShinyColorPreset {
  id: ShinyColorPresetId
  label: string
  baseHue: number
  hueSpread: number
}

export interface ShinyFrameState {
  /** Fraction through the current sheen sweep, always wrapped to [0, 1). */
  sheenProgress: number
  /** Degrees added to the rainbow hues; a loop-periodic oscillation. */
  hueOffsetDegrees: number
  sheenCycles: number
  hueCycles: number
  rainbowAlpha: number
  sheenAlpha: number
}

export const SHINY_MODE_OPTIONS: readonly ShinyModeOption[] = [
  { value: 'off', label: 'Off' },
  { value: 'sheen', label: 'Sheen' },
  { value: 'rainbow', label: 'Rainbow' },
  { value: 'both', label: 'Both' }
]

export const SHINY_DIRECTION_OPTIONS: readonly ShinyDirectionOption[] = [
  { value: 'diagonal', label: 'Diagonal' },
  { value: 'horizontal', label: 'Horizontal' }
]

export const SHINY_COLOR_PRESETS: readonly ShinyColorPreset[] = [
  { id: 'pink', label: 'Pink', baseHue: 320, hueSpread: 40 },
  { id: 'magenta', label: 'Magenta', baseHue: 300, hueSpread: 40 },
  { id: 'orange', label: 'Orange', baseHue: 24, hueSpread: 40 },
  { id: 'teal', label: 'Teal', baseHue: 174, hueSpread: 40 },
  { id: 'blue', label: 'Blue', baseHue: 210, hueSpread: 40 },
  { id: 'full-rainbow', label: 'Full rainbow', baseHue: 0, hueSpread: 360 }
]

export const SHINY_SPEED_MIN = 0.25
export const SHINY_SPEED_MAX = 2
export const SHINY_SPEED_STEP = 0.25
export const SHINY_INTENSITY_MIN = 0
export const SHINY_INTENSITY_MAX = 1
export const SHINY_INTENSITY_STEP = 0.05
export const SHINY_HUE_CYCLE_MIN = 1
export const SHINY_HUE_CYCLE_MAX = 10
export const SHINY_HUE_CYCLE_STEP = 1
export const SHINY_DEFAULT_BASE_HUE = 320
export const SHINY_DEFAULT_HUE_SPREAD = 40
export const SHINY_DEFAULT_INTENSITY = 0.6
export const SHINY_DEFAULT_SPEED = 1
export const SHINY_DEFAULT_HUE_CYCLE = 3

export const SHINY_EFFECT_DEFAULTS: ResolvedShinyEffect = {
  mode: 'both',
  speed: SHINY_DEFAULT_SPEED,
  intensity: SHINY_DEFAULT_INTENSITY,
  hueCycle: SHINY_DEFAULT_HUE_CYCLE,
  direction: 'diagonal',
  baseHue: SHINY_DEFAULT_BASE_HUE,
  hueSpread: SHINY_DEFAULT_HUE_SPREAD
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback

  return Math.min(max, Math.max(min, value))
}

function normalizeHue(value: number): number {
  if (!Number.isFinite(value)) return 0

  return ((value % 360) + 360) % 360
}

function wrapUnit(value: number): number {
  if (!Number.isFinite(value)) return 0

  return ((value % 1) + 1) % 1
}

export function resolveShinyEffect(effect: ShinyEffect): ResolvedShinyEffect {
  return {
    mode:
      effect.mode === 'sheen' || effect.mode === 'rainbow' || effect.mode === 'both'
        ? effect.mode
        : SHINY_EFFECT_DEFAULTS.mode,
    speed: clampNumber(effect.speed, SHINY_SPEED_MIN, SHINY_SPEED_MAX, SHINY_EFFECT_DEFAULTS.speed),
    intensity: clampNumber(
      effect.intensity,
      SHINY_INTENSITY_MIN,
      SHINY_INTENSITY_MAX,
      SHINY_EFFECT_DEFAULTS.intensity
    ),
    hueCycle: clampNumber(
      effect.hueCycle,
      SHINY_HUE_CYCLE_MIN,
      SHINY_HUE_CYCLE_MAX,
      SHINY_EFFECT_DEFAULTS.hueCycle
    ),
    direction: effect.direction === 'horizontal' ? 'horizontal' : 'diagonal',
    baseHue: normalizeHue(effect.baseHue ?? SHINY_EFFECT_DEFAULTS.baseHue),
    hueSpread: clampNumber(
      effect.hueSpread ?? SHINY_EFFECT_DEFAULTS.hueSpread,
      0,
      360,
      SHINY_EFFECT_DEFAULTS.hueSpread
    )
  }
}

/**
 * Derives loop-periodic effect timing from the same normalized animation phase used
 * for preview and GIF encoding. Sweeps and hue oscillations are whole cycles per loop so
 * phase 0 and phase 1 are identical and the 24-frame GIF is seamless.
 */
export function getShinyFrameState(
  effect: ShinyEffect,
  progress: number,
  loopDurationMs: number
): ShinyFrameState {
  const resolved = resolveShinyEffect(effect)
  const normalizedPhase = wrapUnit(progress)
  const loopSeconds = Math.max(1, loopDurationMs) / 1000
  const sheenCycles = Math.max(1, Math.round(loopSeconds * resolved.speed))
  const targetHueCycles = loopSeconds / resolved.hueCycle
  const hueCycles = Math.max(1, Math.round(targetHueCycles))
  // Keep the fractional target as a phase offset so distinct slider values stay distinct
  // while the hue motion remains periodic over the fixed GIF loop.
  const huePhaseOffset = wrapUnit(targetHueCycles) * Math.PI * 2
  const hueAmplitude = Math.min(60, resolved.hueSpread / 2)

  return {
    sheenProgress: wrapUnit(normalizedPhase * sheenCycles),
    hueOffsetDegrees:
      Math.sin(2 * Math.PI * normalizedPhase * hueCycles + huePhaseOffset) * hueAmplitude,
    sheenCycles,
    hueCycles,
    rainbowAlpha: 0.38 * resolved.intensity,
    sheenAlpha: 0.6 * resolved.intensity
  }
}

function buildRainbowGradientStops(
  effect: ResolvedShinyEffect,
  state: ShinyFrameState,
  steps = 12
): Array<{ offset: number; color: string }> {
  const startHue = effect.baseHue - effect.hueSpread / 2
  const stops: Array<{ offset: number; color: string }> = []

  for (let index = 0; index <= steps; index += 1) {
    const offset = index / steps
    const hue = normalizeHue(startHue + offset * effect.hueSpread + state.hueOffsetDegrees)

    stops.push({
      offset,
      color: `hsla(${hue.toFixed(3)}, 90%, 62%, ${state.rainbowAlpha.toFixed(3)})`
    })
  }

  return stops
}

export function getRainbowGradientStops(
  effect: ShinyEffect,
  progress: number,
  loopDurationMs: number
): Array<{ offset: number; color: string }> {
  const resolved = resolveShinyEffect(effect)
  const state = getShinyFrameState(resolved, progress, loopDurationMs)

  return buildRainbowGradientStops(resolved, state)
}

function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const segment = hue / 60
  const secondary = chroma * (1 - Math.abs((segment % 2) - 1))
  const match = lightness - chroma / 2
  let red = 0
  let green = 0
  let blue = 0

  if (segment < 1) {
    red = chroma
    green = secondary
  } else if (segment < 2) {
    red = secondary
    green = chroma
  } else if (segment < 3) {
    green = chroma
    blue = secondary
  } else if (segment < 4) {
    green = secondary
    blue = chroma
  } else if (segment < 5) {
    red = secondary
    blue = chroma
  } else {
    red = chroma
    blue = secondary
  }

  return [red + match, green + match, blue + match]
}

export function hueToHex(hue: number, saturation = 0.85, lightness = 0.6): string {
  const channels = hslToRgb(normalizeHue(hue), saturation, lightness)

  return `#${channels
    .map((channel) =>
      Math.max(0, Math.min(255, Math.round(channel * 255)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

export function hexToHue(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim())

  if (!match) return SHINY_DEFAULT_BASE_HUE

  const value = Number.parseInt(match[1], 16)
  const red = ((value >> 16) & 0xff) / 255
  const green = ((value >> 8) & 0xff) / 255
  const blue = (value & 0xff) / 255
  const maximum = Math.max(red, green, blue)
  const minimum = Math.min(red, green, blue)
  const delta = maximum - minimum

  if (delta === 0) return 0

  let hue: number

  if (maximum === red) hue = ((green - blue) / delta) % 6
  else if (maximum === green) hue = (blue - red) / delta + 2
  else hue = (red - green) / delta + 4

  return Math.round(normalizeHue(hue * 60)) % 360
}

function getDirectionGeometry(
  direction: ShinyDirection,
  frameWidth: number,
  frameHeight: number
): { ux: number; uy: number; extent: number } {
  const ux = direction === 'horizontal' ? 1 : Math.SQRT1_2
  const uy = direction === 'horizontal' ? 0 : Math.SQRT1_2

  return { ux, uy, extent: frameWidth * ux + frameHeight * uy }
}

function setShinyBlendMode(
  context: CanvasRenderingContext2D,
  mode: GlobalCompositeOperation
): void {
  context.globalCompositeOperation = 'source-over'
  context.globalCompositeOperation = mode

  if (context.globalCompositeOperation !== mode) {
    context.globalCompositeOperation = 'source-atop'
  }
}

function drawRainbowOverlay(
  context: CanvasRenderingContext2D,
  effect: ResolvedShinyEffect,
  state: ShinyFrameState,
  frameWidth: number,
  frameHeight: number
): void {
  const { ux, uy, extent } = getDirectionGeometry(effect.direction, frameWidth, frameHeight)
  const gradient = context.createLinearGradient(0, 0, extent * ux, extent * uy)

  for (const stop of buildRainbowGradientStops(effect, state)) {
    gradient.addColorStop(stop.offset, stop.color)
  }

  setShinyBlendMode(context, 'screen')
  context.fillStyle = gradient
  context.fillRect(0, 0, frameWidth, frameHeight)
}

function drawSheenOverlay(
  context: CanvasRenderingContext2D,
  effect: ResolvedShinyEffect,
  state: ShinyFrameState,
  frameWidth: number,
  frameHeight: number
): void {
  const { ux, uy, extent } = getDirectionGeometry(effect.direction, frameWidth, frameHeight)
  const halfWidth = Math.max(1, extent * 0.28)
  const center = -halfWidth + state.sheenProgress * (extent + halfWidth * 2)
  const gradient = context.createLinearGradient(
    (center - halfWidth) * ux,
    (center - halfWidth) * uy,
    (center + halfWidth) * ux,
    (center + halfWidth) * uy
  )

  gradient.addColorStop(0, 'rgba(255, 255, 255, 0)')
  gradient.addColorStop(0.5, `rgba(255, 255, 255, ${state.sheenAlpha.toFixed(3)})`)
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')

  setShinyBlendMode(context, 'screen')
  context.fillStyle = gradient
  context.fillRect(0, 0, frameWidth, frameHeight)
}

let shinyScratchCanvas: HTMLCanvasElement | null = null
let shinyScratchContext: CanvasRenderingContext2D | null = null

function getShinyScratchContext(
  frameWidth: number,
  frameHeight: number
): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null

  if (shinyScratchCanvas === null) {
    shinyScratchCanvas = document.createElement('canvas')
    shinyScratchContext = shinyScratchCanvas.getContext('2d')
  }

  if (shinyScratchContext === null) return null
  if (shinyScratchCanvas.width !== frameWidth || shinyScratchCanvas.height !== frameHeight) {
    shinyScratchCanvas.width = frameWidth
    shinyScratchCanvas.height = frameHeight
  }

  return shinyScratchContext
}

export interface DrawShinyEffectOptions {
  context: CanvasRenderingContext2D
  frameWidth: number
  frameHeight: number
  effect: ShinyEffect
  /** Normalized phase of the existing GIF loop, 0 to 1. */
  progress: number
  loopDurationMs: number
}

/**
 * Composites a sheen and/or rainbow overlay over the already-drawn image layer.
 * The image is copied into a scratch canvas, blended there with `screen`, then
 * composited back with `source-atop` so the output's original pixel alpha (and
 * therefore transparent margins and 1-bit GIF alpha) is preserved.
 */
export function drawShinyEffect(options: DrawShinyEffectOptions): void {
  const { context, frameWidth, frameHeight, effect, progress, loopDurationMs } = options
  const resolved = resolveShinyEffect(effect)
  const scratch = getShinyScratchContext(frameWidth, frameHeight)

  if (scratch === null) return

  const state = getShinyFrameState(resolved, progress, loopDurationMs)
  const scratchCanvas = scratch.canvas

  scratch.setTransform(1, 0, 0, 1, 0, 0)
  scratch.globalCompositeOperation = 'source-over'
  scratch.clearRect(0, 0, frameWidth, frameHeight)
  scratch.drawImage(context.canvas, 0, 0)

  if (resolved.mode !== 'sheen') {
    drawRainbowOverlay(scratch, resolved, state, frameWidth, frameHeight)
  }
  if (resolved.mode !== 'rainbow') {
    drawSheenOverlay(scratch, resolved, state, frameWidth, frameHeight)
  }

  scratch.globalCompositeOperation = 'source-over'

  context.save()
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalCompositeOperation = 'source-atop'
  context.drawImage(scratchCanvas, 0, 0)
  context.restore()
}
