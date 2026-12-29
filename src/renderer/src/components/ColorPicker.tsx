import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties
} from 'react'
import {
  COLOR_PICKER_PRESETS,
  COLOR_PICKER_TOKEN_PRESETS,
  type ColorPreset
} from '../utils/colorPickerPresets'
import { normalizeHexColor, resolveCssColorToHex } from '../utils/editorToolbarPreferences'
import { computePopoverLayout, type PopoverLayout, type PopoverRect } from '../utils/popoverLayout'
import Button from './Button'
import './ColorPicker.css'

const MAX_POPOVER_WIDTH = 304
const MAX_POPOVER_HEIGHT = 460
const POPOVER_EDGE_GAP = 12
const POPOVER_TRIGGER_GAP = 8
const FALLBACK_LAYOUT: PopoverLayout = {
  horizontalAlign: 'left',
  verticalAlign: 'below',
  left: 0,
  top: 0,
  bottom: null,
  width: MAX_POPOVER_WIDTH,
  maxHeight: MAX_POPOVER_HEIGHT
}
const HEX_ERROR = 'Enter a hex color like #2563eb.'

interface ColorPickerProps {
  label: string
  value: string
  onChange: (value: string) => void
  triggerId?: string
  describedBy?: string
  displayValue?: string
  presets?: readonly ColorPreset[]
  presetsLabel?: string
  presetsOnly?: boolean
  allowTokens?: boolean
  allowTransparent?: boolean
  onReset?: () => void
  resetLabel?: string
  disabled?: boolean
}

function getInputHex(value: string): string {
  const hex = normalizeHexColor(value)

  if (hex !== null) return hex
  if (value.trim().toLowerCase() === 'transparent') return ''

  return resolveCssColorToHex(value) ?? ''
}

function getDisplayValue(value: string): string {
  if (value.trim().toLowerCase() === 'transparent') return 'Transparent'

  return normalizeHexColor(value) ?? value.trim() ?? ''
}

function colorsEqual(left: string, right: string): boolean {
  const leftValue = left.trim().toLowerCase()
  const rightValue = right.trim().toLowerCase()

  if (leftValue === rightValue) return true

  const leftHex = normalizeHexColor(left) ?? resolveCssColorToHex(left)
  const rightHex = normalizeHexColor(right) ?? resolveCssColorToHex(right)

  return leftHex !== null && leftHex === rightHex
}

function getNativeInputValue(value: string, hexInput: string): string {
  return normalizeHexColor(hexInput) ?? getInputHex(value) ?? '#000000'
}

function hostRect(root: HTMLElement): PopoverRect {
  const host = root.closest<HTMLElement>('.block-editor') ?? root.closest<HTMLElement>('.main')

  if (host) return host.getBoundingClientRect()

  return {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
    width: window.innerWidth,
    height: window.innerHeight
  }
}

function ColorPicker({
  label,
  value,
  onChange,
  triggerId,
  describedBy,
  displayValue,
  presets,
  presetsLabel,
  presetsOnly = false,
  allowTokens = false,
  allowTransparent = false,
  onReset,
  resetLabel = 'Reset to default',
  disabled = false
}: ColorPickerProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const [hexInput, setHexInput] = useState(() => getInputHex(value))
  const [hexError, setHexError] = useState<string | null>(null)
  const [layout, setLayout] = useState<PopoverLayout>(FALLBACK_LAYOUT)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const hexInputRef = useRef<HTMLInputElement>(null)
  const popoverId = useId()
  const hexInputId = useId()
  const hexErrorId = useId()
  const describedById = describedBy

  const closePopover = useCallback((): void => {
    setIsOpen(false)
    triggerRef.current?.focus()
  }, [])

  const regularPresets = useMemo(() => {
    if (presets !== undefined) return [...presets]

    if (allowTokens) return [...COLOR_PICKER_PRESETS]

    const resolvedTokens: ColorPreset[] = COLOR_PICKER_TOKEN_PRESETS.flatMap((preset) => {
      const hex = resolveCssColorToHex(preset.value)

      return hex === null ? [] : [{ label: preset.label, value: hex }]
    })

    return [...COLOR_PICKER_PRESETS, ...resolvedTokens]
  }, [allowTokens, presets])

  useEffect(() => {
    if (!isOpen) return

    if (presetsOnly) {
      popoverRef.current?.focus({ preventScroll: true })
    } else {
      hexInputRef.current?.focus({ preventScroll: true })
    }

    const handleOutsideMouseDown = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return

      closePopover()
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return

      event.preventDefault()
      event.stopPropagation()
      closePopover()
    }

    document.addEventListener('mousedown', handleOutsideMouseDown, true)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [closePopover, isOpen, presetsOnly])

  useLayoutEffect(() => {
    if (!isOpen) return

    const root = rootRef.current
    const trigger = triggerRef.current

    if (!root || !trigger) return

    const updateLayout = (): void => {
      setLayout(
        computePopoverLayout({
          trigger: trigger.getBoundingClientRect(),
          editor: hostRect(root),
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          maxWidth: MAX_POPOVER_WIDTH,
          maxHeight: MAX_POPOVER_HEIGHT,
          edgeGap: POPOVER_EDGE_GAP,
          triggerGap: POPOVER_TRIGGER_GAP
        })
      )
    }

    const host = root.closest<HTMLElement>('.block-editor') ?? root.closest<HTMLElement>('.main')
    const resizeObserver = new ResizeObserver(updateLayout)

    updateLayout()
    resizeObserver.observe(host ?? root)
    window.addEventListener('resize', updateLayout)
    window.addEventListener('scroll', updateLayout, { passive: true })

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateLayout)
      window.removeEventListener('scroll', updateLayout)
    }
  }, [isOpen])

  const previewValue = normalizeHexColor(hexInput) ?? value
  const previewStyle = {
    '--color-picker-preview': previewValue
  } as CSSProperties
  const triggerStyle = {
    '--color-picker-preview': value
  } as CSSProperties
  const nativeValue = getNativeInputValue(value, hexInput)
  const isTransparent = value.trim().toLowerCase() === 'transparent'

  const applyColor = (next: string): void => {
    const normalized = normalizeHexColor(next) ?? next.trim()

    setHexError(null)
    setHexInput(getInputHex(normalized))
    onChange(normalized)
  }

  const chooseColor = (next: string): void => {
    applyColor(next)
    closePopover()
  }

  const handleOpen = (): void => {
    if (isOpen) {
      closePopover()
      return
    }

    setHexInput(getInputHex(value))
    setHexError(null)
    setIsOpen(true)
  }

  const handleHexChange = (nextInput: string): void => {
    setHexInput(nextInput)

    if (nextInput.trim() === '') {
      setHexError(null)
      return
    }

    const normalized = normalizeHexColor(nextInput)

    if (normalized === null) {
      setHexError(HEX_ERROR)
      return
    }

    setHexError(null)
    onChange(normalized)
  }

  const handleReset = (): void => {
    if (onReset === undefined) return

    onReset()
    closePopover()
  }

  return (
    <div ref={rootRef} className="color-picker">
      <Button
        ref={triggerRef}
        id={triggerId}
        variant="secondary"
        size="sm"
        type="button"
        className="color-picker__trigger"
        style={triggerStyle}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        aria-describedby={describedById}
        title={displayValue ?? getDisplayValue(value)}
        disabled={disabled}
        onClick={handleOpen}
      >
        <span className="color-picker__swatch" aria-hidden="true">
          <span className="color-picker__swatch-fill" />
        </span>
        <code className="color-picker__current">{displayValue ?? getDisplayValue(value)}</code>
      </Button>

      {isOpen && (
        <div
          ref={popoverRef}
          id={popoverId}
          className="color-picker__popover"
          role="dialog"
          aria-label={`${label} picker`}
          tabIndex={-1}
          style={{
            left: `${layout.left}px`,
            top: layout.top === null ? 'auto' : `${layout.top}px`,
            bottom: layout.bottom === null ? 'auto' : `${layout.bottom}px`,
            width: `${layout.width}px`,
            maxHeight: `${layout.maxHeight}px`
          }}
        >
          {!presetsOnly && (
            <div className="color-picker__preview-row">
              <span className="color-picker__preview" style={previewStyle} aria-hidden="true">
                <span className="color-picker__preview-fill" />
              </span>
              <div className="color-picker__hex-field">
                <label htmlFor={hexInputId} className="color-picker__field-label">
                  Hex color
                </label>
                <input
                  ref={hexInputRef}
                  id={hexInputId}
                  className="color-picker__hex-input"
                  type="text"
                  value={hexInput}
                  placeholder="#rrggbb"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={hexError !== null}
                  aria-describedby={hexError !== null ? hexErrorId : undefined}
                  onChange={(event) => handleHexChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return

                    event.preventDefault()
                    event.stopPropagation()
                  }}
                />
              </div>
            </div>
          )}
          {!presetsOnly && hexError !== null && (
            <p id={hexErrorId} className="color-picker__error" role="alert">
              {hexError}
            </p>
          )}

          <div className="color-picker__section">
            <span className="color-picker__section-label">{presetsLabel ?? 'Presets'}</span>
            <div
              className="color-picker__preset-grid"
              role="group"
              aria-label={presetsLabel ?? 'Color presets'}
            >
              {regularPresets.map((preset) => (
                <button
                  key={`${preset.label}:${preset.value}`}
                  type="button"
                  className="color-picker__preset"
                  style={{ '--color-picker-preview': preset.value } as CSSProperties}
                  aria-label={preset.label}
                  aria-pressed={colorsEqual(value, preset.value)}
                  title={`${preset.label} · ${preset.value}`}
                  onClick={() => chooseColor(preset.value)}
                >
                  <span className="color-picker__preset-fill" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {allowTokens && !presetsOnly && (
            <div className="color-picker__section">
              <span className="color-picker__section-label">Theme tokens</span>
              <div
                className="color-picker__token-grid"
                role="group"
                aria-label="Theme color tokens"
              >
                {COLOR_PICKER_TOKEN_PRESETS.map((preset) => (
                  <Button
                    key={preset.value}
                    variant={value.trim() === preset.value ? 'primary' : 'secondary'}
                    size="sm"
                    className="color-picker__token"
                    style={{ '--color-picker-preview': preset.value } as CSSProperties}
                    aria-pressed={value.trim() === preset.value}
                    title={preset.value}
                    onClick={() => chooseColor(preset.value)}
                  >
                    <span className="color-picker__token-swatch" aria-hidden="true" />
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {!presetsOnly && (
            <div className="color-picker__footer">
              <label className="color-picker__native-field">
                <span>Custom</span>
                <input
                  className="color-picker__native"
                  type="color"
                  value={nativeValue}
                  aria-label={`${label} custom color`}
                  onChange={(event) => applyColor(event.target.value)}
                />
              </label>
              {allowTransparent && (
                <Button
                  variant={isTransparent ? 'primary' : 'secondary'}
                  size="sm"
                  aria-pressed={isTransparent}
                  onClick={() => chooseColor('transparent')}
                >
                  Transparent
                </Button>
              )}
              {onReset !== undefined && (
                <Button variant="secondary" size="sm" onClick={handleReset}>
                  {resetLabel}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ColorPicker
