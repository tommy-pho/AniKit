import type { CSSProperties } from 'react'
import type { BlockLetterSpacing, ResolvedBlockStyle } from '../types/blockStyle'

const LETTER_SPACING_CSS: Record<BlockLetterSpacing, string> = {
  normal: 'normal',
  wide: '0.05em',
  narrow: '-0.02em'
}

export function getBlockTextStyle(style: ResolvedBlockStyle): CSSProperties {
  return {
    fontFamily:
      style.fontFamily === ''
        ? 'var(--font-sans)'
        : `${JSON.stringify(style.fontFamily)}, var(--font-sans)`,
    fontSize: `${style.fontSize}px`,
    fontWeight: style.fontWeight,
    fontStyle: style.fontStyle,
    letterSpacing: LETTER_SPACING_CSS[style.letterSpacing],
    textAlign: style.textAlign
  }
}
