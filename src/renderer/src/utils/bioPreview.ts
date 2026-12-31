const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (match, entity: string) => {
    const key = entity.toLowerCase()

    if (key === '#39') return "'"

    return HTML_ENTITIES[key] ?? match
  })
}

function stripEmphasisMarkers(text: string): string {
  let cleaned = text
  let previous = ''

  while (cleaned !== previous) {
    previous = cleaned
    cleaned = cleaned.replace(/(^|[^\w])([*_~]{1,3})(?=\S)([^\n]*?\S)\2(?=$|[^\w])/g, '$1$3')
  }

  return cleaned.replace(/(\*{2,}|~{2,}|_{2,})/g, '')
}

function cleanBioPreview(source: string): string {
  let cleaned = source
    .replace(/<!--[\s\S]*?-->/g, '\n')
    .replace(/\b(?:youtube|webm)\(\s*[^)\n]*\)/gi, ' ')
    .replace(/!?img\d*\s*%\([^)\n]*\)/gi, ' ')
    .replace(/~!([\s\S]*?)!~/g, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)\n]*\)/g, '$1')
    .replace(/^\s*```.*$/gm, '')
    .replace(/^\s*~~~+\s*$/gm, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s{0,3}([-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/gm, '')
    .replace(/`([^`]*)`/g, '$1')

  cleaned = stripEmphasisMarkers(cleaned)
  cleaned = cleaned
    .replace(/\bhttps?:\/\/[^\s<>]+/gi, ' ')
    .replace(/\bwww\.[^\s<>]+/gi, ' ')
    .replace(/\(\s*\)/g, '')

  return decodeHtmlEntities(cleaned)
}

/**
 * Produces the compact, plain-text bio preview used by Highlights cards.
 * The stored bio body is never modified. Markdown/HTML wrappers, AniList media
 * syntax, and URLs are removed for display; plain bios with no cleanup targets
 * are returned verbatim so they can be clamped by CSS without other rewriting.
 */
export function getBioPreviewText(value: string): string {
  if (value.trim() === '') return ''

  const cleaned = cleanBioPreview(value)

  if (cleaned === value) return value

  return cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line !== '')
    .join('\n')
    .trim()
}
