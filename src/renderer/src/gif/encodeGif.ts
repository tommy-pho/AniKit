import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import {
  GIF_FRAME_COUNT,
  drawAnimationFrame,
  getFrameDelayMs,
  getLoopDurationMs,
  type GifAnimation,
  type GifIntensity
} from './animations'
import type { ShinyEffect } from './effects'

export interface EncodeGifOptions {
  image: CanvasImageSource
  imageWidth: number
  imageHeight: number
  width: number
  height: number
  animation: GifAnimation
  speed: number
  intensity: GifIntensity
  shiny?: ShinyEffect | null
}

const SAMPLE_PHASES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]
const MAX_SAMPLE_PIXELS = 120_000

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  let binary = ''

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }

  return btoa(binary)
}

/**
 * Renders a looping, transparent animated GIF at the exact requested dimensions.
 * A single global palette is sampled across several frames; each frame is a full
 * canvas with a 1-bit transparent background and is disposed before the next one.
 */
export async function encodeAnimatedGif(options: EncodeGifOptions): Promise<string> {
  const {
    image,
    imageWidth,
    imageHeight,
    width,
    height,
    animation,
    speed,
    intensity,
    shiny = null
  } = options
  const canvas = document.createElement('canvas')

  canvas.width = width
  canvas.height = height

  const context = canvas.getContext('2d', { willReadFrequently: true })

  if (!context) throw new Error('Canvas 2D is not available.')

  const loopDurationMs = getLoopDurationMs(animation, speed)
  const pixelCount = width * height
  const stride = Math.max(1, Math.ceil((pixelCount * SAMPLE_PHASES.length) / MAX_SAMPLE_PIXELS))
  const pixelsPerSample = Math.ceil(pixelCount / stride)
  const sampleBuffer = new Uint8Array(pixelsPerSample * SAMPLE_PHASES.length * 4)
  let cursor = 0

  // Sample several phases so the shared palette covers the image at every position/angle.
  for (const phase of SAMPLE_PHASES) {
    drawAnimationFrame({
      context,
      image,
      imageWidth,
      imageHeight,
      frameWidth: width,
      frameHeight: height,
      animation,
      phase,
      intensity,
      shiny,
      shinyLoopDurationMs: loopDurationMs
    })
    const data = context.getImageData(0, 0, width, height).data

    for (let pixel = 0; pixel < pixelCount; pixel += stride) {
      const offset = pixel * 4

      sampleBuffer[cursor] = data[offset]
      sampleBuffer[cursor + 1] = data[offset + 1]
      sampleBuffer[cursor + 2] = data[offset + 2]
      sampleBuffer[cursor + 3] = data[offset + 3]
      cursor += 4
    }
  }

  await yieldToMainThread()

  const palette = quantize(sampleBuffer.subarray(0, cursor), 256, {
    format: 'rgba4444',
    oneBitAlpha: true
  })
  const transparentIndex = palette.findIndex((color) => color[3] === 0)

  if (transparentIndex < 0) {
    throw new Error('The GIF palette could not reserve a transparent color.')
  }

  const gif = GIFEncoder()
  const delayMs = getFrameDelayMs(animation, speed)

  for (let frameIndex = 0; frameIndex < GIF_FRAME_COUNT; frameIndex += 1) {
    drawAnimationFrame({
      context,
      image,
      imageWidth,
      imageHeight,
      frameWidth: width,
      frameHeight: height,
      animation,
      phase: frameIndex / GIF_FRAME_COUNT,
      intensity,
      shiny,
      shinyLoopDurationMs: loopDurationMs
    })

    const rgba = context.getImageData(0, 0, width, height).data
    const indexed = applyPalette(rgba, palette, 'rgba4444')

    gif.writeFrame(indexed, width, height, {
      ...(frameIndex === 0 ? { palette, repeat: 0 } : {}),
      delay: delayMs,
      transparent: true,
      transparentIndex,
      dispose: 2
    })

    if (frameIndex % 4 === 3) await yieldToMainThread()
  }

  gif.finish()

  return `data:image/gif;base64,${bytesToBase64(gif.bytes())}`
}
