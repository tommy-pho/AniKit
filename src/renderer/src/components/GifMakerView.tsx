import { useEffect, useMemo, useRef, useState } from 'react'
import {
  GIF_ANIMATIONS,
  GIF_DEFAULT_ANIMATION,
  GIF_DEFAULT_INTENSITY,
  GIF_DEFAULT_MAX_DIMENSION,
  GIF_DEFAULT_SPEED,
  GIF_FRAME_COUNT,
  GIF_INTENSITIES,
  GIF_MAX_OUTPUT_PIXELS,
  GIF_SIZE_OPTIONS,
  GIF_SPEED_MAX,
  GIF_SPEED_MIN,
  GIF_SPEED_STEP,
  drawAnimationFrame,
  getLoopDurationMs,
  getOutputDimensions,
  type GifAnimation,
  type GifIntensity,
  type GifMaxDimension
} from '../gif/animations'
import { encodeAnimatedGif } from '../gif/encodeGif'
import Button from './Button'
import './GifMakerView.css'

interface Notice {
  kind: 'success' | 'error'
  text: string
}

interface GifSource {
  fileName: string
  width: number
  height: number
  /** First-frame snapshot drawn once on upload; used for preview and every exported frame. */
  canvas: HTMLCanvasElement
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()

    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Image could not be decoded.'))
    image.src = dataUrl
  })
}

function snapshotImage(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')

  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight

  const context = canvas.getContext('2d')

  if (!context) throw new Error('Canvas 2D is not available.')

  context.drawImage(image, 0, 0)

  return canvas
}

function GifMakerView(): React.JSX.Element {
  const [source, setSource] = useState<GifSource | null>(null)
  const [animation, setAnimation] = useState<GifAnimation>(GIF_DEFAULT_ANIMATION)
  const [speed, setSpeed] = useState(GIF_DEFAULT_SPEED)
  const [intensity, setIntensity] = useState<GifIntensity>(GIF_DEFAULT_INTENSITY)
  const [maxDimension, setMaxDimension] = useState<GifMaxDimension>(GIF_DEFAULT_MAX_DIMENSION)
  const [uploading, setUploading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)

  const output = useMemo(
    () => (source ? getOutputDimensions(source.width, source.height, maxDimension) : null),
    [source, maxDimension]
  )
  const outputWidth = output?.width ?? 0
  const outputHeight = output?.height ?? 0
  const outputTooLarge = output !== null && outputWidth * outputHeight > GIF_MAX_OUTPUT_PIXELS

  useEffect(() => {
    const canvas = previewCanvasRef.current
    const context = canvas?.getContext('2d')

    if (!source || !output || !canvas || !context) return

    canvas.width = output.width
    canvas.height = output.height

    const loopMs = getLoopDurationMs(animation, speed)
    let frameId = 0
    let startTime: number | null = null

    const renderPreview = (timestamp: number): void => {
      if (startTime === null) startTime = timestamp

      const elapsed = (timestamp - startTime) % loopMs
      const phase = elapsed / loopMs

      drawAnimationFrame({
        context,
        image: source.canvas,
        imageWidth: source.width,
        imageHeight: source.height,
        frameWidth: output.width,
        frameHeight: output.height,
        animation,
        phase,
        intensity
      })

      frameId = window.requestAnimationFrame(renderPreview)
    }

    frameId = window.requestAnimationFrame(renderPreview)

    return () => window.cancelAnimationFrame(frameId)
  }, [source, output, animation, speed, intensity])

  const handleUpload = async (): Promise<void> => {
    if (uploading || exporting) return

    setNotice(null)
    setUploading(true)

    try {
      const result = await window.api.pickGifSource()

      if (result.status === 'canceled') return

      if (result.status === 'error') {
        setNotice({ kind: 'error', text: `Upload failed: ${result.message}` })
        return
      }

      const image = await loadImage(result.dataUrl)

      if (image.naturalWidth < 1 || image.naturalHeight < 1) {
        throw new Error('Image has no dimensions.')
      }

      const snapshot = snapshotImage(image)

      setSource({
        fileName: result.fileName,
        width: snapshot.width,
        height: snapshot.height,
        canvas: snapshot
      })
    } catch (error) {
      console.error('[gif-maker] Could not load the source image.', error)
      setNotice({ kind: 'error', text: 'Upload failed: The selected image could not be decoded.' })
    } finally {
      setUploading(false)
    }
  }

  const handleExport = async (): Promise<void> => {
    if (exporting || uploading || !source || !output) return

    if (outputTooLarge) {
      setNotice({
        kind: 'error',
        text: 'Export failed: The output is too large to encode. Choose a smaller maximum dimension.'
      })
      return
    }

    setNotice(null)
    setExporting(true)

    try {
      // Let the loading state paint before the CPU-heavy frame rendering starts.
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve())
      })

      const dataUrl = await encodeAnimatedGif({
        image: source.canvas,
        imageWidth: source.width,
        imageHeight: source.height,
        width: output.width,
        height: output.height,
        animation,
        speed,
        intensity
      })
      const result = await window.api.exportGif(dataUrl)

      if (result.status === 'exported') {
        setNotice({ kind: 'success', text: 'GIF exported' })
      } else if (result.status === 'error') {
        setNotice({ kind: 'error', text: `Export failed: ${result.message}` })
      }
    } catch (error) {
      console.error('[gif-maker] Could not export GIF.', error)
      setNotice({ kind: 'error', text: 'Export failed: The GIF could not be encoded.' })
    } finally {
      setExporting(false)
    }
  }

  const previewMeta = output
    ? `Transparent GIF · ${output.width} × ${output.height} px · ${GIF_FRAME_COUNT} frames · loops forever`
    : 'Transparent GIF · waiting for an image'

  return (
    <section className="gif-maker" aria-labelledby="gif-maker-title">
      <header className="gif-maker__header">
        <div className="gif-maker__heading-row">
          <div className="gif-maker__heading">
            <h2 id="gif-maker-title" className="gif-maker__title">
              GIF Maker
            </h2>
            <p className="gif-maker__subtitle">
              Animate one image and export a looping transparent GIF.
            </p>
          </div>
          <div className="gif-maker__actions">
            <Button
              variant="secondary"
              onClick={() => void handleUpload()}
              loading={uploading}
              disabled={uploading || exporting}
            >
              Upload image
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleExport()}
              loading={exporting}
              disabled={!source || exporting || uploading}
            >
              Export GIF
            </Button>
          </div>
        </div>

        {notice && (
          <p
            className={`gif-maker__notice gif-maker__notice--${notice.kind}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        )}
      </header>

      <section className="gif-maker__preview-card" aria-labelledby="gif-preview-title">
        <div className="gif-maker__preview-header">
          <h3 id="gif-preview-title" className="gif-maker__section-title">
            Live preview
          </h3>
          <span className="gif-maker__preview-meta">{previewMeta}</span>
        </div>
        <div className="gif-maker__checkerboard">
          {source && output ? (
            <canvas
              ref={previewCanvasRef}
              className="gif-maker__canvas"
              width={output.width}
              height={output.height}
              role="img"
              aria-label="Animated GIF preview on a transparency checkerboard"
            />
          ) : (
            <div className="gif-maker__empty">
              <p className="gif-maker__empty-title">No image yet</p>
              <p className="gif-maker__empty-text">
                Upload a PNG, JPG, WebP, or GIF to see its animation.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="gif-maker__controls" aria-label="Animation settings">
        <div className="gif-maker__control-grid">
          <div className="gif-maker__control-group">
            <h3 className="gif-maker__group-title">Animation</h3>
            <div className="gif-maker__options" role="group" aria-label="Animation">
              {GIF_ANIMATIONS.map((option) => {
                const isActive = animation === option.value

                return (
                  <Button
                    key={option.value}
                    variant={isActive ? 'primary' : 'ghost'}
                    size="sm"
                    aria-pressed={isActive}
                    disabled={exporting}
                    onClick={() => setAnimation(option.value)}
                  >
                    {option.label}
                  </Button>
                )
              })}
            </div>
            <p className="gif-maker__hint">The motion applied to your image.</p>
          </div>

          <div className="gif-maker__control-group">
            <h3 className="gif-maker__group-title">Speed</h3>
            <div className="gif-maker__speed-row">
              <input
                id="gif-speed"
                className="gif-maker__speed-input"
                type="range"
                min={GIF_SPEED_MIN}
                max={GIF_SPEED_MAX}
                step={GIF_SPEED_STEP}
                value={speed}
                disabled={exporting}
                aria-label="Animation speed"
                onChange={(event) => setSpeed(Number(event.target.value))}
              />
              <output htmlFor="gif-speed" className="gif-maker__speed-value">
                {speed}×
              </output>
            </div>
            <p className="gif-maker__hint">0.25× (slow) to 2× (fast). Default is 1×.</p>
          </div>

          <div className="gif-maker__control-group">
            <h3 className="gif-maker__group-title">Intensity</h3>
            <div className="gif-maker__options" role="group" aria-label="Intensity">
              {GIF_INTENSITIES.map((option) => {
                const isActive = intensity === option.value

                return (
                  <Button
                    key={option.value}
                    variant={isActive ? 'primary' : 'ghost'}
                    size="sm"
                    aria-pressed={isActive}
                    disabled={exporting}
                    onClick={() => setIntensity(option.value)}
                  >
                    {option.label}
                  </Button>
                )
              })}
            </div>
            <p className="gif-maker__hint">How far the image moves, scales, or shakes.</p>
          </div>

          <div className="gif-maker__control-group">
            <h3 className="gif-maker__group-title">Output size</h3>
            <div className="gif-maker__options" role="group" aria-label="Output size">
              {GIF_SIZE_OPTIONS.map((option) => {
                const isActive = maxDimension === option.value

                return (
                  <Button
                    key={option.value ?? 'source'}
                    variant={isActive ? 'primary' : 'ghost'}
                    size="sm"
                    aria-pressed={isActive}
                    disabled={exporting}
                    onClick={() => setMaxDimension(option.value)}
                  >
                    {option.label}
                  </Button>
                )
              })}
            </div>
            <p className="gif-maker__hint">
              Match source uses its own dimensions (up to 2048 px). Max options only shrink; smaller
              images are never upscaled.
            </p>
          </div>

          {source && output && (
            <div className="gif-maker__source-info">
              <span>
                Source: {source.fileName} · {source.width} × {source.height} px
              </span>
              <span>
                Output: {output.width} × {output.height} px · {GIF_FRAME_COUNT} frames
              </span>
              {outputTooLarge && (
                <span className="gif-maker__warning">
                  Output is too large to encode — choose a smaller maximum dimension.
                </span>
              )}
            </div>
          )}
        </div>
      </section>
    </section>
  )
}

export default GifMakerView
