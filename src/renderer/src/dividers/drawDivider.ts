export type DividerLineStyle = 'solid' | 'dashed' | 'dotted' | 'double' | 'gradient'
export type DividerEndCap = 'none' | 'circle' | 'diamond' | 'star'
export type DividerGlyph = 'none' | 'heart' | 'sparkle' | 'star'

export interface DividerConfig {
  width: number
  height: number
  color: string
  decorationColor: string
  label: string
  style: DividerLineStyle
  endCap: DividerEndCap
  glyph: DividerGlyph
}

export interface DividerColorSwatch {
  token: string
  label: string
}

export const DIVIDER_LIMITS = {
  width: { min: 64, max: 4096 },
  height: { min: 24, max: 1024 }
} as const

export const DIVIDER_DEFAULTS = {
  width: 1200,
  height: 120,
  label: 'AniKit',
  style: 'solid' as DividerLineStyle,
  endCap: 'diamond' as DividerEndCap,
  glyph: 'none' as DividerGlyph
}

export const DIVIDER_DEFAULT_COLOR_TOKEN = '--accent'

/** Palette swatches are token names; the canvas resolves them to the chosen color value. */
export const DIVIDER_COLOR_SWATCHES: readonly DividerColorSwatch[] = [
  { token: '--text-strong', label: 'Ink' },
  { token: '--accent', label: 'Blue' },
  { token: '--category-anime-review-accent', label: 'Purple' },
  { token: '--category-manga-review-accent', label: 'Rose' },
  { token: '--category-banger-accent', label: 'Orange' },
  { token: '--category-divider-accent', label: 'Teal' },
  { token: '--text-muted', label: 'Slate' }
]

const FALLBACK_HEX_COLOR = '#000000'

/** Emoji-free SVG glyph paths in a 24×24 viewBox, rasterised with Path2D. */
const GLYPH_PATHS: Record<Exclude<DividerGlyph, 'none'>, string> = {
  heart:
    'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  sparkle: 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2z',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'
}

export function normalizeHexColor(value: string, fallback = FALLBACK_HEX_COLOR): string {
  const trimmed = value.trim()

  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase()

  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const red = trimmed[1]
    const green = trimmed[2]
    const blue = trimmed[3]

    return `#${red}${red}${green}${green}${blue}${blue}`.toLowerCase()
  }

  return fallback
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function resolveDimension(
  value: number,
  minimum: number,
  maximum: number,
  fallback: number
): number {
  if (!Number.isFinite(value)) return fallback

  return clamp(Math.round(value), minimum, maximum)
}

function hexToRgba(color: string, alpha: number): string {
  const hex = normalizeHexColor(color)
  const red = Number.parseInt(hex.slice(1, 3), 16)
  const green = Number.parseInt(hex.slice(3, 5), 16)
  const blue = Number.parseInt(hex.slice(5, 7), 16)

  return `rgba(${red}, ${green}, ${blue}, ${clamp(alpha, 0, 1)})`
}

function drawStar(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerRadius: number,
  innerRadius: number,
  points = 5
): void {
  context.beginPath()

  for (let index = 0; index < points * 2; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius
    const angle = -Math.PI / 2 + (index * Math.PI) / points
    const pointX = x + Math.cos(angle) * radius
    const pointY = y + Math.sin(angle) * radius

    if (index === 0) {
      context.moveTo(pointX, pointY)
    } else {
      context.lineTo(pointX, pointY)
    }
  }

  context.closePath()
  context.fill()
}

function drawEndCap(
  context: CanvasRenderingContext2D,
  shape: DividerEndCap,
  x: number,
  y: number,
  radius: number,
  color: string
): void {
  if (shape === 'none') return

  context.save()
  context.fillStyle = color

  if (shape === 'circle') {
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
  } else if (shape === 'diamond') {
    const extent = radius * 1.3

    context.beginPath()
    context.moveTo(x, y - extent)
    context.lineTo(x + extent, y)
    context.lineTo(x, y + extent)
    context.lineTo(x - extent, y)
    context.closePath()
    context.fill()
  } else {
    drawStar(context, x, y, radius * 1.45, radius * 0.62)
  }

  context.restore()
}

function drawGlyph(
  context: CanvasRenderingContext2D,
  glyph: DividerGlyph,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  if (glyph === 'none') return

  const path = new Path2D(GLYPH_PATHS[glyph])

  context.save()
  context.translate(x - size / 2, y - size / 2)
  context.scale(size / 24, size / 24)
  context.fillStyle = color
  context.fill(path)
  context.restore()
}

function fitLabel(text: string, maxWidth: number, context: CanvasRenderingContext2D): string {
  if (maxWidth <= 0) return ''
  if (context.measureText(text).width <= maxWidth) return text

  let fitted = text

  while (fitted.length > 1 && context.measureText(`${fitted}…`).width > maxWidth) {
    fitted = fitted.slice(0, -1)
  }

  return fitted.length > 0 ? `${fitted}…` : '…'
}

/**
 * Draws a transparent-background divider into the given 2D context at the exact
 * configured dimensions. Decoration color is resolved by the caller so it can
 * either follow the line color or use a separate color.
 */
export function drawDivider(context: CanvasRenderingContext2D, config: DividerConfig): void {
  const width = resolveDimension(
    config.width,
    DIVIDER_LIMITS.width.min,
    DIVIDER_LIMITS.width.max,
    DIVIDER_DEFAULTS.width
  )
  const height = resolveDimension(
    config.height,
    DIVIDER_LIMITS.height.min,
    DIVIDER_LIMITS.height.max,
    DIVIDER_DEFAULTS.height
  )
  const lineColor = normalizeHexColor(config.color)
  const decorationColor = normalizeHexColor(config.decorationColor, lineColor)
  const centerY = height / 2

  context.clearRect(0, 0, width, height)
  context.save()

  const thickness = clamp(height * 0.032, 1, 24)
  const capSize = clamp(height * 0.07, 2, 18)
  const inset = Math.max(capSize * 1.45 + 2, Math.min(height * 0.16, width * 0.08))
  const gap = clamp(height * 0.16, 6, 28)
  const lineStart = inset
  const lineEnd = width - inset

  // 1. The line (no background fill anywhere: the canvas stays transparent).
  context.lineJoin = 'round'

  if (config.style === 'double') {
    const doubleLineWidth = Math.max(1, thickness * 0.62)
    const offset = Math.max(doubleLineWidth * 1.4, thickness * 1.05)

    context.lineCap = 'butt'
    context.lineWidth = doubleLineWidth
    context.strokeStyle = lineColor
    context.setLineDash([])

    for (const direction of [-1, 1]) {
      context.beginPath()
      context.moveTo(lineStart, centerY + direction * offset)
      context.lineTo(lineEnd, centerY + direction * offset)
      context.stroke()
    }
  } else {
    context.lineWidth = config.style === 'gradient' ? thickness * 1.1 : thickness
    context.strokeStyle = lineColor
    context.setLineDash([])
    context.lineCap = 'butt'

    if (config.style === 'dashed') {
      context.setLineDash([thickness * 3.2, thickness * 2.4])
    } else if (config.style === 'dotted') {
      context.lineCap = 'round'
      context.setLineDash([0.01, thickness * 2.5])
    } else if (config.style === 'gradient') {
      const gradient = context.createLinearGradient(lineStart, 0, lineEnd, 0)

      gradient.addColorStop(0, hexToRgba(lineColor, 0))
      gradient.addColorStop(0.14, hexToRgba(lineColor, 1))
      gradient.addColorStop(0.86, hexToRgba(lineColor, 1))
      gradient.addColorStop(1, hexToRgba(lineColor, 0))

      context.strokeStyle = gradient
      context.lineCap = 'round'
    }

    context.beginPath()
    context.moveTo(lineStart, centerY)
    context.lineTo(lineEnd, centerY)
    context.stroke()
  }

  context.setLineDash([])

  // 2. Centered label and/or SVG glyph (the line is cleared behind this group).
  const label = config.label.trim()
  const hasLabel = label !== ''
  const hasGlyph = config.glyph !== 'none'

  if (hasLabel || hasGlyph) {
    const canvasStyle = getComputedStyle(context.canvas)
    const fontFamily = canvasStyle.fontFamily || 'sans-serif'
    let fontSize = clamp(height * 0.3, 10, 72)
    const minFontSize = Math.min(6, fontSize)
    const capRoom = config.endCap === 'none' ? 0 : capSize * 2
    const maxGroupWidth = Math.max(8, width - 2 * lineStart - capRoom - 2 * gap)
    let labelText = label
    let glyphSize = 0
    let spacing = 0
    let labelWidth = 0
    let groupWidth = 0

    for (let attempt = 0; attempt < 80; attempt += 1) {
      glyphSize = hasGlyph
        ? clamp(hasLabel ? fontSize * 1.02 : Math.max(12, height * 0.38), 8, 110)
        : 0
      spacing = hasGlyph && hasLabel ? fontSize * 0.32 : 0
      context.font = `600 ${fontSize}px ${fontFamily}`
      labelWidth = hasLabel ? context.measureText(labelText).width : 0
      groupWidth = glyphSize + spacing + labelWidth

      if (groupWidth <= maxGroupWidth || fontSize <= minFontSize) break

      fontSize = Math.max(minFontSize, fontSize * 0.93)
    }

    if (hasLabel && labelWidth > maxGroupWidth - glyphSize - spacing) {
      labelText = fitLabel(labelText, Math.max(0, maxGroupWidth - glyphSize - spacing), context)
      labelWidth = context.measureText(labelText).width
      groupWidth = glyphSize + spacing + labelWidth
    }

    if (groupWidth > 0) {
      const groupStart = (width - groupWidth) / 2

      context.clearRect(
        Math.max(0, groupStart - gap),
        0,
        Math.min(width, groupWidth + gap * 2),
        height
      )

      if (hasGlyph) {
        drawGlyph(
          context,
          config.glyph,
          groupStart + glyphSize / 2,
          centerY,
          glyphSize,
          decorationColor
        )
      }

      if (hasLabel) {
        context.fillStyle = decorationColor
        context.font = `600 ${fontSize}px ${fontFamily}`
        context.textAlign = 'left'
        context.textBaseline = 'middle'
        context.fillText(labelText, groupStart + glyphSize + spacing, centerY)
      }
    }
  }

  // 3. End caps sit on the ends of the line.
  if (config.endCap !== 'none') {
    drawEndCap(context, config.endCap, inset, centerY, capSize, decorationColor)
    drawEndCap(context, config.endCap, width - inset, centerY, capSize, decorationColor)
  }

  context.restore()
}

/** Sizes the canvas to the exact export dimensions and paints the divider into it. */
export function renderDividerToCanvas(canvas: HTMLCanvasElement, config: DividerConfig): boolean {
  const width = resolveDimension(
    config.width,
    DIVIDER_LIMITS.width.min,
    DIVIDER_LIMITS.width.max,
    DIVIDER_DEFAULTS.width
  )
  const height = resolveDimension(
    config.height,
    DIVIDER_LIMITS.height.min,
    DIVIDER_LIMITS.height.max,
    DIVIDER_DEFAULTS.height
  )

  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height

  const context = canvas.getContext('2d')

  if (!context) return false

  drawDivider(context, config)

  return true
}
