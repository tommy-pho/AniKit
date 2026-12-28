import {
  BLOCK_FONT_SIZE_MAX,
  BLOCK_FONT_SIZE_MIN,
  BLOCK_FONT_STYLES,
  BLOCK_FONT_WEIGHTS,
  BLOCK_LETTER_SPACINGS,
  BLOCK_TEXT_ALIGNS,
  type BlockFontStyle,
  type BlockFontWeight,
  type BlockLetterSpacing,
  type BlockTextAlign,
  type ResolvedBlockStyle
} from '../types/blockStyle'
import './FontControls.css'

interface FontControlsProps {
  value: ResolvedBlockStyle
  fonts: string[]
  loading: boolean
  disabled?: boolean
  onChange: (patch: Partial<ResolvedBlockStyle>) => void
}

const FONT_WEIGHT_LABELS: Record<BlockFontWeight, string> = {
  normal: 'Normal',
  bold: 'Bold'
}

const FONT_STYLE_LABELS: Record<BlockFontStyle, string> = {
  normal: 'Normal',
  italic: 'Italic'
}

const LETTER_SPACING_LABELS: Record<BlockLetterSpacing, string> = {
  normal: 'Normal',
  wide: 'Wide',
  narrow: 'Narrow'
}

const TEXT_ALIGN_LABELS: Record<BlockTextAlign, string> = {
  left: 'Left',
  center: 'Center',
  right: 'Right'
}

function FontControls({
  value,
  fonts,
  loading,
  disabled = false,
  onChange
}: FontControlsProps): React.JSX.Element {
  const selectedFont =
    value.fontFamily !== '' && fonts.includes(value.fontFamily) ? value.fontFamily : ''

  return (
    <div className="font-controls" role="group" aria-label="Text appearance">
      <div className="font-controls__field font-controls__field--font">
        <label htmlFor="block-editor-font" className="font-controls__label">
          Font
        </label>
        <select
          id="block-editor-font"
          className="font-controls__select"
          value={selectedFont}
          disabled={disabled || loading}
          aria-busy={loading || undefined}
          onChange={(event) => onChange({ fontFamily: event.target.value })}
        >
          <option value="">Default</option>
          {fonts.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
      </div>

      <div className="font-controls__field font-controls__field--size">
        <label htmlFor="block-editor-font-size" className="font-controls__label">
          Size
        </label>
        <div className="font-controls__size">
          <input
            id="block-editor-font-size"
            className="font-controls__range"
            type="range"
            min={BLOCK_FONT_SIZE_MIN}
            max={BLOCK_FONT_SIZE_MAX}
            step={1}
            value={value.fontSize}
            disabled={disabled}
            onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
          />
          <output htmlFor="block-editor-font-size" className="font-controls__output">
            {value.fontSize}px
          </output>
        </div>
      </div>

      <div className="font-controls__field">
        <label htmlFor="block-editor-font-weight" className="font-controls__label">
          Weight
        </label>
        <select
          id="block-editor-font-weight"
          className="font-controls__select"
          value={value.fontWeight}
          disabled={disabled}
          onChange={(event) => onChange({ fontWeight: event.target.value as BlockFontWeight })}
        >
          {BLOCK_FONT_WEIGHTS.map((weight) => (
            <option key={weight} value={weight}>
              {FONT_WEIGHT_LABELS[weight]}
            </option>
          ))}
        </select>
      </div>

      <div className="font-controls__field">
        <label htmlFor="block-editor-font-style" className="font-controls__label">
          Style
        </label>
        <select
          id="block-editor-font-style"
          className="font-controls__select"
          value={value.fontStyle}
          disabled={disabled}
          onChange={(event) => onChange({ fontStyle: event.target.value as BlockFontStyle })}
        >
          {BLOCK_FONT_STYLES.map((fontStyle) => (
            <option key={fontStyle} value={fontStyle}>
              {FONT_STYLE_LABELS[fontStyle]}
            </option>
          ))}
        </select>
      </div>

      <div className="font-controls__field">
        <label htmlFor="block-editor-letter-spacing" className="font-controls__label">
          Letter spacing
        </label>
        <select
          id="block-editor-letter-spacing"
          className="font-controls__select"
          value={value.letterSpacing}
          disabled={disabled}
          onChange={(event) =>
            onChange({ letterSpacing: event.target.value as BlockLetterSpacing })
          }
        >
          {BLOCK_LETTER_SPACINGS.map((letterSpacing) => (
            <option key={letterSpacing} value={letterSpacing}>
              {LETTER_SPACING_LABELS[letterSpacing]}
            </option>
          ))}
        </select>
      </div>

      <div className="font-controls__field">
        <label htmlFor="block-editor-text-align" className="font-controls__label">
          Alignment
        </label>
        <select
          id="block-editor-text-align"
          className="font-controls__select"
          value={value.textAlign}
          disabled={disabled}
          onChange={(event) => onChange({ textAlign: event.target.value as BlockTextAlign })}
        >
          {BLOCK_TEXT_ALIGNS.map((textAlign) => (
            <option key={textAlign} value={textAlign}>
              {TEXT_ALIGN_LABELS[textAlign]}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

export default FontControls
