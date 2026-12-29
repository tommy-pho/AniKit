import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DIVIDER_COLOR_SWATCHES,
  DIVIDER_DEFAULT_COLOR,
  DIVIDER_DEFAULTS,
  DIVIDER_LIMITS,
  normalizeHexColor,
  renderDividerToCanvas,
  type DividerConfig,
  type DividerEndCap,
  type DividerGlyph,
  type DividerLineStyle
} from '../dividers/drawDivider'
import Button from './Button'
import ColorPicker from './ColorPicker'
import './DividersView.css'

const LINE_STYLES: Array<{ value: DividerLineStyle; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'double', label: 'Double' },
  { value: 'gradient', label: 'Gradient' }
]

const END_CAP_OPTIONS: Array<{ value: DividerEndCap; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'circle', label: 'Circle' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'star', label: 'Star' }
]

const GLYPH_OPTIONS: Array<{ value: DividerGlyph; label: string }> = [
  { value: 'none', label: 'No icon' },
  { value: 'heart', label: 'Heart' },
  { value: 'sparkle', label: 'Sparkle' },
  { value: 'star', label: 'Star' }
]

interface Notice {
  kind: 'success' | 'error'
  text: string
}

function parseDimension(
  value: string,
  limits: { min: number; max: number },
  fallback: number
): number {
  const parsed = Number.parseInt(value, 10)

  if (!Number.isFinite(parsed)) return fallback

  return Math.min(limits.max, Math.max(limits.min, parsed))
}

function DividersView(): React.JSX.Element {
  const [widthInput, setWidthInput] = useState(String(DIVIDER_DEFAULTS.width))
  const [heightInput, setHeightInput] = useState(String(DIVIDER_DEFAULTS.height))
  const [color, setColor] = useState(DIVIDER_DEFAULT_COLOR)
  const [lineStyle, setLineStyle] = useState<DividerLineStyle>(DIVIDER_DEFAULTS.style)
  const [label, setLabel] = useState(DIVIDER_DEFAULTS.label)
  const [endCap, setEndCap] = useState<DividerEndCap>(DIVIDER_DEFAULTS.endCap)
  const [glyph, setGlyph] = useState<DividerGlyph>(DIVIDER_DEFAULTS.glyph)
  const [matchDecorationColor, setMatchDecorationColor] = useState(true)
  const [decorationColor, setDecorationColor] = useState(DIVIDER_DEFAULT_COLOR)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const width = parseDimension(widthInput, DIVIDER_LIMITS.width, DIVIDER_DEFAULTS.width)
  const height = parseDimension(heightInput, DIVIDER_LIMITS.height, DIVIDER_DEFAULTS.height)
  const effectiveDecorationColor = matchDecorationColor ? color : decorationColor

  const dividerConfig = useMemo<DividerConfig>(
    () => ({
      width,
      height,
      color,
      decorationColor: effectiveDecorationColor,
      label,
      style: lineStyle,
      endCap,
      glyph
    }),
    [width, height, color, effectiveDecorationColor, label, lineStyle, endCap, glyph]
  )

  useEffect(() => {
    const canvas = canvasRef.current

    if (canvas) renderDividerToCanvas(canvas, dividerConfig)
  }, [dividerConfig])

  const handleExport = async (): Promise<void> => {
    if (exporting) return

    const canvas = canvasRef.current

    if (!canvas || !renderDividerToCanvas(canvas, dividerConfig)) {
      setNotice({ kind: 'error', text: 'Export failed: The divider preview is not available.' })
      return
    }

    setNotice(null)
    setExporting(true)

    try {
      const dataUrl = canvas.toDataURL('image/png')
      const result = await window.api.exportDividerPng(dataUrl)

      if (result.status === 'exported') {
        setNotice({ kind: 'success', text: 'Divider exported' })
      } else if (result.status === 'error') {
        setNotice({ kind: 'error', text: `Export failed: ${result.message}` })
      }
    } catch (error) {
      console.error('[dividers] Could not export divider PNG.', error)
      setNotice({ kind: 'error', text: 'Export failed: The divider could not be exported.' })
    } finally {
      setExporting(false)
    }
  }

  const handleMatchColorChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const matches = event.target.checked

    if (!matches) setDecorationColor(color)

    setMatchDecorationColor(matches)
  }

  return (
    <section className="dividers-view" aria-labelledby="dividers-title">
      <header className="dividers-view__header">
        <div className="dividers-view__heading-row">
          <div className="dividers-view__heading">
            <h2 id="dividers-title" className="dividers-view__title">
              Dividers
            </h2>
            <p className="dividers-view__subtitle">
              Design a transparent line divider and export it as a PNG.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => void handleExport()}
            loading={exporting}
            disabled={exporting}
          >
            Export PNG
          </Button>
        </div>

        {notice && (
          <p
            className={`dividers-view__notice dividers-view__notice--${notice.kind}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        )}
      </header>

      <section className="dividers-view__preview-card" aria-labelledby="divider-preview-title">
        <div className="dividers-view__preview-header">
          <h3 id="divider-preview-title" className="dividers-view__section-title">
            Live preview
          </h3>
          <span className="dividers-view__preview-meta">
            Transparent PNG · {width} × {height} px
          </span>
        </div>
        <div className="dividers-view__checkerboard">
          <canvas
            ref={canvasRef}
            className="dividers-view__canvas"
            width={width}
            height={height}
            role="img"
            aria-label="Divider preview on a transparency checkerboard"
          />
        </div>
      </section>

      <section className="dividers-view__controls" aria-label="Divider settings">
        <div className="dividers-view__control-grid">
          <div className="dividers-view__control-group">
            <h3 className="dividers-view__group-title">Size</h3>
            <div className="dividers-view__dimension-grid">
              <div className="dividers-view__field">
                <label htmlFor="divider-width" className="dividers-view__field-label">
                  Width (px)
                </label>
                <input
                  id="divider-width"
                  className="dividers-view__input"
                  type="number"
                  min={DIVIDER_LIMITS.width.min}
                  max={DIVIDER_LIMITS.width.max}
                  step={1}
                  inputMode="numeric"
                  value={widthInput}
                  onChange={(event) => setWidthInput(event.target.value)}
                  onBlur={() => setWidthInput(String(width))}
                />
              </div>
              <div className="dividers-view__field">
                <label htmlFor="divider-height" className="dividers-view__field-label">
                  Height (px)
                </label>
                <input
                  id="divider-height"
                  className="dividers-view__input"
                  type="number"
                  min={DIVIDER_LIMITS.height.min}
                  max={DIVIDER_LIMITS.height.max}
                  step={1}
                  inputMode="numeric"
                  value={heightInput}
                  onChange={(event) => setHeightInput(event.target.value)}
                  onBlur={() => setHeightInput(String(height))}
                />
              </div>
            </div>
            <p className="dividers-view__hint">
              {DIVIDER_LIMITS.width.min}–{DIVIDER_LIMITS.width.max} × {DIVIDER_LIMITS.height.min}–
              {DIVIDER_LIMITS.height.max} px. The preview scales to fit; export uses the exact pixel
              size.
            </p>
          </div>

          <div className="dividers-view__control-group">
            <h3 className="dividers-view__group-title">Line color</h3>
            <div className="dividers-view__color-controls">
              <div className="dividers-view__swatches" role="group" aria-label="Line color palette">
                {DIVIDER_COLOR_SWATCHES.map((swatch) => {
                  const isActive = color === swatch.hex

                  return (
                    <Button
                      key={swatch.id}
                      variant="ghost"
                      size="sm"
                      className={`dividers-view__swatch${
                        isActive ? ' dividers-view__swatch--active' : ''
                      }`}
                      style={{ backgroundColor: swatch.value }}
                      aria-label={`Use ${swatch.label} line color`}
                      aria-pressed={isActive}
                      title={`${swatch.label} · ${swatch.value}`}
                      onClick={() => setColor(swatch.hex)}
                    >
                      <span className="dividers-view__swatch-label" aria-hidden="true" />
                    </Button>
                  )
                })}
              </div>
              <ColorPicker
                triggerId="divider-custom-color"
                label="Custom line color"
                value={color}
                onChange={(value) => {
                  const hex = normalizeHexColor(value, '')

                  if (hex !== '') setColor(hex)
                }}
              />
            </div>
          </div>

          <div className="dividers-view__control-group">
            <h3 className="dividers-view__group-title">Style</h3>
            <div className="dividers-view__options" role="group" aria-label="Line style">
              {LINE_STYLES.map((option) => {
                const isActive = lineStyle === option.value

                return (
                  <Button
                    key={option.value}
                    variant={isActive ? 'primary' : 'ghost'}
                    size="sm"
                    aria-pressed={isActive}
                    onClick={() => setLineStyle(option.value)}
                  >
                    {option.label}
                  </Button>
                )
              })}
            </div>
          </div>

          <div className="dividers-view__control-group">
            <h3 className="dividers-view__group-title">Label</h3>
            <div className="dividers-view__field">
              <label htmlFor="divider-label" className="dividers-view__field-label">
                Centered text (optional)
              </label>
              <input
                id="divider-label"
                className="dividers-view__input"
                type="text"
                value={label}
                maxLength={100}
                placeholder="e.g. Episode Review"
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
          </div>

          <div className="dividers-view__control-group">
            <h3 className="dividers-view__group-title">End caps</h3>
            <div className="dividers-view__options" role="group" aria-label="End-cap shape">
              {END_CAP_OPTIONS.map((option) => {
                const isActive = endCap === option.value

                return (
                  <Button
                    key={option.value}
                    variant={isActive ? 'primary' : 'ghost'}
                    size="sm"
                    aria-pressed={isActive}
                    onClick={() => setEndCap(option.value)}
                  >
                    {option.label}
                  </Button>
                )
              })}
            </div>
          </div>

          <div className="dividers-view__control-group">
            <h3 className="dividers-view__group-title">Center icon</h3>
            <div className="dividers-view__options" role="group" aria-label="Center icon">
              {GLYPH_OPTIONS.map((option) => {
                const isActive = glyph === option.value

                return (
                  <Button
                    key={option.value}
                    variant={isActive ? 'primary' : 'ghost'}
                    size="sm"
                    aria-pressed={isActive}
                    onClick={() => setGlyph(option.value)}
                  >
                    {option.label}
                  </Button>
                )
              })}
            </div>
          </div>

          <div className="dividers-view__control-group dividers-view__control-group--wide">
            <h3 className="dividers-view__group-title">Decoration color</h3>
            <div className="dividers-view__decoration-row">
              <label className="dividers-view__checkbox-label" htmlFor="divider-match-color">
                <input
                  id="divider-match-color"
                  type="checkbox"
                  checked={matchDecorationColor}
                  onChange={handleMatchColorChange}
                />
                <span>Match line color</span>
              </label>

              {!matchDecorationColor && (
                <ColorPicker
                  triggerId="divider-decoration-color"
                  label="Custom decoration color"
                  value={decorationColor}
                  onChange={(value) => {
                    const hex = normalizeHexColor(value, '')

                    if (hex !== '') setDecorationColor(hex)
                  }}
                />
              )}

              <p className="dividers-view__hint">
                Applies to the label, end caps and center icon. Uncheck to set a separate color.
              </p>
            </div>
          </div>
        </div>
      </section>
    </section>
  )
}

export default DividersView
