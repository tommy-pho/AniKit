export const BLOCK_FONT_SIZE_MIN = 12
export const BLOCK_FONT_SIZE_MAX = 48
export const BLOCK_DEFAULT_FONT_SIZE = 14
export const BLOCK_FONT_WEIGHTS = ['normal', 'bold'] as const
export const BLOCK_FONT_STYLES = ['normal', 'italic'] as const
export const BLOCK_LETTER_SPACINGS = ['normal', 'wide', 'narrow'] as const
export const BLOCK_TEXT_ALIGNS = ['left', 'center', 'right'] as const

export type BlockFontWeight = (typeof BLOCK_FONT_WEIGHTS)[number]
export type BlockFontStyle = (typeof BLOCK_FONT_STYLES)[number]
export type BlockLetterSpacing = (typeof BLOCK_LETTER_SPACINGS)[number]
export type BlockTextAlign = (typeof BLOCK_TEXT_ALIGNS)[number]

export interface BlockStyle {
  fontFamily?: string
  fontSize?: number
  fontWeight?: BlockFontWeight
  fontStyle?: BlockFontStyle
  letterSpacing?: BlockLetterSpacing
  textAlign?: BlockTextAlign
}

export interface ResolvedBlockStyle {
  fontFamily: string
  fontSize: number
  fontWeight: BlockFontWeight
  fontStyle: BlockFontStyle
  letterSpacing: BlockLetterSpacing
  textAlign: BlockTextAlign
}

export const DEFAULT_BLOCK_STYLE: ResolvedBlockStyle = {
  fontFamily: '',
  fontSize: BLOCK_DEFAULT_FONT_SIZE,
  fontWeight: 'normal',
  fontStyle: 'normal',
  letterSpacing: 'normal',
  textAlign: 'left'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && values.includes(value as T)
}

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)

    if (code < 0x20 || code === 0x7f) return true
  }

  return false
}

export function isBlockStyle(value: unknown): value is BlockStyle {
  if (!isRecord(value)) return false

  if (value.fontFamily !== undefined) {
    if (typeof value.fontFamily !== 'string') return false
    if (value.fontFamily.length > 200) return false
    if (hasControlCharacters(value.fontFamily)) return false
  }

  if (
    value.fontSize !== undefined &&
    (typeof value.fontSize !== 'number' ||
      !Number.isInteger(value.fontSize) ||
      value.fontSize < BLOCK_FONT_SIZE_MIN ||
      value.fontSize > BLOCK_FONT_SIZE_MAX)
  ) {
    return false
  }

  if (value.fontWeight !== undefined && !isOneOf(BLOCK_FONT_WEIGHTS, value.fontWeight)) {
    return false
  }

  if (value.fontStyle !== undefined && !isOneOf(BLOCK_FONT_STYLES, value.fontStyle)) {
    return false
  }

  if (value.letterSpacing !== undefined && !isOneOf(BLOCK_LETTER_SPACINGS, value.letterSpacing)) {
    return false
  }

  if (value.textAlign !== undefined && !isOneOf(BLOCK_TEXT_ALIGNS, value.textAlign)) {
    return false
  }

  return true
}

export function resolveBlockStyle(style?: BlockStyle): ResolvedBlockStyle {
  return {
    fontFamily: style?.fontFamily?.trim() ?? '',
    fontSize:
      style?.fontSize !== undefined &&
      Number.isInteger(style.fontSize) &&
      style.fontSize >= BLOCK_FONT_SIZE_MIN &&
      style.fontSize <= BLOCK_FONT_SIZE_MAX
        ? style.fontSize
        : BLOCK_DEFAULT_FONT_SIZE,
    fontWeight: isOneOf(BLOCK_FONT_WEIGHTS, style?.fontWeight) ? style.fontWeight : 'normal',
    fontStyle: isOneOf(BLOCK_FONT_STYLES, style?.fontStyle) ? style.fontStyle : 'normal',
    letterSpacing: isOneOf(BLOCK_LETTER_SPACINGS, style?.letterSpacing)
      ? style.letterSpacing
      : 'normal',
    textAlign: isOneOf(BLOCK_TEXT_ALIGNS, style?.textAlign) ? style.textAlign : 'left'
  }
}

export function compactBlockStyle(style: ResolvedBlockStyle): BlockStyle | undefined {
  const compact: BlockStyle = {}
  const fontFamily = style.fontFamily.trim()

  if (fontFamily !== '') compact.fontFamily = fontFamily
  if (style.fontSize !== BLOCK_DEFAULT_FONT_SIZE) compact.fontSize = style.fontSize
  if (style.fontWeight !== 'normal') compact.fontWeight = style.fontWeight
  if (style.fontStyle !== 'normal') compact.fontStyle = style.fontStyle
  if (style.letterSpacing !== 'normal') compact.letterSpacing = style.letterSpacing
  if (style.textAlign !== 'left') compact.textAlign = style.textAlign

  return Object.keys(compact).length > 0 ? compact : undefined
}
