import { drawShinyEffect, type ShinyEffect } from './effects'

export type GifAnimation = 'float' | 'bounce' | 'spin' | 'pulse' | 'shake'
export type GifIntensity = 'small' | 'medium' | 'large'
export type GifMaxDimension = 256 | 512 | 1024 | null

export interface GifAnimationOption {
  value: GifAnimation
  label: string
}

export interface GifIntensityOption {
  value: GifIntensity
  label: string
  factor: number
}

export interface GifSizeOption {
  value: GifMaxDimension
  label: string
}

export const GIF_ANIMATIONS: readonly GifAnimationOption[] = [
  { value: 'float', label: 'Float' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'spin', label: 'Spin' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'shake', label: 'Shake' }
]

export const GIF_INTENSITIES: readonly GifIntensityOption[] = [
  { value: 'small', label: 'Small', factor: 0.6 },
  { value: 'medium', label: 'Medium', factor: 1 },
  { value: 'large', label: 'Large', factor: 1.4 }
]

export const GIF_SIZE_OPTIONS: readonly GifSizeOption[] = [
  { value: null, label: 'Match source' },
  { value: 256, label: 'Max 256' },
  { value: 512, label: 'Max 512' },
  { value: 1024, label: 'Max 1024' }
]

export const GIF_DEFAULT_ANIMATION: GifAnimation = 'float'
export const GIF_DEFAULT_INTENSITY: GifIntensity = 'medium'
export const GIF_DEFAULT_SPEED = 1
export const GIF_DEFAULT_MAX_DIMENSION: GifMaxDimension = null

export const GIF_FRAME_COUNT = 24
export const GIF_SPEED_MIN = 0.25
export const GIF_SPEED_MAX = 2
export const GIF_SPEED_STEP = 0.25
export const GIF_MAX_OUTPUT_SIDE = 2048
export const GIF_MAX_OUTPUT_PIXELS = 1_600_000

/** One full animation cycle at speed 1×, in milliseconds. */
const BASE_PERIOD_MS: Record<GifAnimation, number> = {
  float: 2200,
  bounce: 1300,
  spin: 1600,
  pulse: 1200,
  shake: 800
}

export interface GifMotion {
  /** Base fraction of the frame the fitted image occupies (leaves room for motion). */
  baseScale: number
  /** Additional scale factor (pulse only; 1 otherwise). */
  scale: number
  /** Horizontal offset as a fraction of frame width. */
  offsetX: number
  /** Vertical offset as a fraction of frame height. */
  offsetY: number
  /** Rotation in radians. */
  rotation: number
}

export function getIntensityFactor(intensity: GifIntensity): number {
  return GIF_INTENSITIES.find((option) => option.value === intensity)?.factor ?? 1
}

export function clampGifSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return GIF_DEFAULT_SPEED

  return Math.min(GIF_SPEED_MAX, Math.max(GIF_SPEED_MIN, speed))
}

/** Frame delay in milliseconds (always a multiple of 10, as GIF stores 1/100 s). */
export function getFrameDelayMs(animation: GifAnimation, speed: number): number {
  const periodMs = BASE_PERIOD_MS[animation] / clampGifSpeed(speed)
  const delayCentiseconds = Math.max(2, Math.round(periodMs / GIF_FRAME_COUNT / 10))

  return delayCentiseconds * 10
}

export function getLoopDurationMs(animation: GifAnimation, speed: number): number {
  return getFrameDelayMs(animation, speed) * GIF_FRAME_COUNT
}

export function getOutputDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxDimension: GifMaxDimension
): { width: number; height: number } {
  const safeWidth = Number.isFinite(sourceWidth) ? Math.max(1, Math.round(sourceWidth)) : 1
  const safeHeight = Number.isFinite(sourceHeight) ? Math.max(1, Math.round(sourceHeight)) : 1
  const longestSide = Math.max(safeWidth, safeHeight)
  const limit =
    maxDimension === null ? GIF_MAX_OUTPUT_SIDE : Math.min(maxDimension, GIF_MAX_OUTPUT_SIDE)
  const scale = Math.min(1, limit / longestSide)

  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale))
  }
}

export function getAnimationMotion(
  animation: GifAnimation,
  phase: number,
  intensity: GifIntensity,
  frameWidth: number,
  frameHeight: number
): GifMotion {
  const factor = getIntensityFactor(intensity)
  const normalizedPhase = ((phase % 1) + 1) % 1
  const turn = Math.PI * 2
  const safeWidth = Math.max(1, frameWidth)
  const safeHeight = Math.max(1, frameHeight)

  switch (animation) {
    case 'bounce':
      return {
        baseScale: 0.76,
        scale: 1,
        offsetX: 0,
        offsetY: -Math.abs(Math.sin(Math.PI * normalizedPhase)) * 0.07 * factor,
        rotation: 0
      }
    case 'spin':
      return {
        // Shrink enough that the image's corners stay inside the frame through a full turn.
        baseScale: (0.94 * Math.min(safeWidth, safeHeight)) / Math.hypot(safeWidth, safeHeight),
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: turn * normalizedPhase
      }
    case 'pulse':
      return {
        baseScale: 0.84,
        scale: 1 + 0.1 * factor * Math.sin(turn * normalizedPhase),
        offsetX: 0,
        offsetY: 0,
        rotation: 0
      }
    case 'shake':
      return {
        baseScale: 0.82,
        scale: 1,
        offsetX: Math.sin(turn * 3 * normalizedPhase) * 0.04 * factor,
        offsetY: 0,
        rotation: 0
      }
    case 'float':
    default:
      return {
        baseScale: 0.8,
        scale: 1,
        offsetX: 0,
        offsetY: -Math.sin(turn * normalizedPhase) * 0.06 * factor,
        rotation: 0
      }
  }
}

export interface DrawAnimationFrameOptions {
  context: CanvasRenderingContext2D
  image: CanvasImageSource
  imageWidth: number
  imageHeight: number
  frameWidth: number
  frameHeight: number
  animation: GifAnimation
  phase: number
  intensity: GifIntensity
  shiny?: ShinyEffect | null
  shinyLoopDurationMs?: number
}

/**
 * Draws one animation frame onto a transparent canvas at its exact output size.
 * There is no background fill, so source transparency (and the margins around
 * the fitted image) stays transparent. An optional shiny overlay is applied to
 * the drawn image layer before the frame is used for preview or encoding.
 */
export function drawAnimationFrame(options: DrawAnimationFrameOptions): void {
  const {
    context,
    image,
    imageWidth,
    imageHeight,
    frameWidth,
    frameHeight,
    animation,
    phase,
    intensity,
    shiny = null,
    shinyLoopDurationMs
  } = options
  const motion = getAnimationMotion(animation, phase, intensity, frameWidth, frameHeight)
  const fit =
    Math.min(frameWidth / Math.max(1, imageWidth), frameHeight / Math.max(1, imageHeight)) *
    motion.baseScale *
    motion.scale
  const drawWidth = Math.max(1, imageWidth * fit)
  const drawHeight = Math.max(1, imageHeight * fit)
  const centerX = frameWidth / 2 + motion.offsetX * frameWidth
  const centerY = frameHeight / 2 + motion.offsetY * frameHeight

  context.save()
  context.clearRect(0, 0, frameWidth, frameHeight)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.translate(centerX, centerY)
  context.rotate(motion.rotation)
  context.drawImage(image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight)
  context.restore()

  if (shiny !== null && shinyLoopDurationMs !== undefined && shinyLoopDurationMs > 0) {
    drawShinyEffect({
      context,
      frameWidth,
      frameHeight,
      effect: shiny,
      progress: phase,
      loopDurationMs: shinyLoopDurationMs
    })
  }
}
