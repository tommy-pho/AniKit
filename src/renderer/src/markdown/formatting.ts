export type MarkdownFormatAction =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'spoiler'
  | 'center'
  | 'header'
  | 'quote'
  | 'link'
  | 'image'
  | 'image-percent'
  | 'youtube'
  | 'webm'
  | 'ordered-list'
  | 'unordered-list'
  | 'code'

export interface MarkdownFormatEdit {
  value: string
  selectionStart: number
  selectionEnd: number
}

export interface MarkdownFormatOptions {
  /** Raw percentage input for the "Image %" action. null means canceled. */
  imagePercent?: string | null
}

export interface MarkdownFormatResult {
  edit?: MarkdownFormatEdit
  error?: string
}

const WRAPPED_FORMATS: Partial<
  Record<MarkdownFormatAction, { before: string; after: string; placeholder: string }>
> = {
  bold: { before: '__', after: '__', placeholder: 'text' },
  italic: { before: '_', after: '_', placeholder: 'text' },
  underline: { before: '<u>', after: '</u>', placeholder: 'text' },
  strikethrough: { before: '~~', after: '~~', placeholder: 'text' },
  spoiler: { before: '~!', after: '!~', placeholder: 'text' },
  center: { before: '~~~', after: '~~~', placeholder: 'text' }
}

const IMAGE_PERCENT_ERROR = 'Image percentage must be a whole number between 1 and 100.'
const HTML_ATTRIBUTE_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

export function escapeHtmlAttribute(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ATTRIBUTE_ESCAPES[character] ?? character)
}

function readParenthesizedContent(
  value: string,
  openIndex: number
): { url: string; end: number } | null {
  if (value[openIndex] !== '(') return null

  let depth = 0

  for (let index = openIndex; index < value.length; index += 1) {
    const character = value[index]

    if (character === '\n' || character === '\r') return null

    if (character === '(') {
      depth += 1
    } else if (character === ')') {
      depth -= 1

      if (depth === 0) {
        return { url: value.slice(openIndex + 1, index), end: index + 1 }
      }
    }
  }

  return null
}

export function getSelectedImageHtml(selected: string): string | null {
  const trimmed = selected.trim()

  if (trimmed === '') return null

  if (/^<img\b[^>]*\/?>$/i.test(trimmed)) return trimmed

  const match = /^img(\d{1,3})?%\(/i.exec(trimmed)

  if (!match) return null

  const parsed = readParenthesizedContent(trimmed, match[0].length - 1)

  if (!parsed || trimmed.slice(parsed.end).trim() !== '') return null

  const url = parsed.url.trim()

  if (url === '') return null

  const percent = match[1] === undefined ? 100 : Number(match[1])

  if (!Number.isInteger(percent) || percent < 1 || percent > 100) return null

  return `<img src="${escapeHtmlAttribute(url)}" width="${percent}%">`
}

function clampSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number
): { start: number; end: number } {
  const start = Math.max(0, Math.min(value.length, Math.min(selectionStart, selectionEnd)))
  const end = Math.max(0, Math.min(value.length, Math.max(selectionStart, selectionEnd)))

  return { start, end }
}

function wrapSelection(
  value: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string
): MarkdownFormatEdit {
  const selected = value.slice(start, end)
  const content = selected || placeholder
  const contentStart = start + before.length

  return {
    value: `${value.slice(0, start)}${before}${content}${after}${value.slice(end)}`,
    selectionStart: contentStart,
    selectionEnd: contentStart + content.length
  }
}

function insertWrappedUrl(
  value: string,
  start: number,
  end: number,
  prefix: string,
  suffix: string,
  content: string
): MarkdownFormatEdit {
  const contentStart = start + prefix.length

  return {
    value: `${value.slice(0, start)}${prefix}${content}${suffix}${value.slice(end)}`,
    selectionStart: contentStart,
    selectionEnd: contentStart + content.length
  }
}

function wrapFencedCode(value: string, start: number, end: number): MarkdownFormatEdit {
  const selected = value.slice(start, end)
  const content = selected || 'text'
  const contentStart = start + 4
  const block = `\`\`\`\n${content}\n\`\`\``

  return {
    value: `${value.slice(0, start)}${block}${value.slice(end)}`,
    selectionStart: contentStart,
    selectionEnd: contentStart + content.length
  }
}

function prefixLines(
  value: string,
  start: number,
  end: number,
  prefix: string
): MarkdownFormatEdit {
  const hasSelection = end > start
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const effectiveEnd = hasSelection && value[end - 1] === '\n' ? end - 1 : end
  const newlineIndex = value.indexOf('\n', effectiveEnd)
  const lineEnd = newlineIndex === -1 ? value.length : newlineIndex
  const block = value.slice(lineStart, lineEnd)

  if (!hasSelection && block === '') {
    const placeholder = 'text'
    const contentStart = lineStart + prefix.length

    return {
      value: `${value.slice(0, lineStart)}${prefix}${placeholder}${value.slice(lineEnd)}`,
      selectionStart: contentStart,
      selectionEnd: contentStart + placeholder.length
    }
  }

  const lines = block.split('\n')
  const prefixedBlock = lines.map((line) => `${prefix}${line}`).join('\n')

  if (hasSelection) {
    return {
      value: value.slice(0, lineStart) + prefixedBlock + value.slice(lineEnd),
      selectionStart: start + prefix.length,
      selectionEnd: end + lines.length * prefix.length
    }
  }

  const caret = start + prefix.length

  return {
    value: value.slice(0, lineStart) + prefixedBlock + value.slice(lineEnd),
    selectionStart: caret,
    selectionEnd: caret
  }
}

export function formatMarkdown(
  action: MarkdownFormatAction,
  value: string,
  selectionStart: number,
  selectionEnd: number,
  options: MarkdownFormatOptions = {}
): MarkdownFormatResult {
  const { start, end } = clampSelection(value, selectionStart, selectionEnd)
  const selected = value.slice(start, end)
  const wrapped = WRAPPED_FORMATS[action]

  if (wrapped) {
    return {
      edit: wrapSelection(value, start, end, wrapped.before, wrapped.after, wrapped.placeholder)
    }
  }

  switch (action) {
    case 'header':
      return { edit: prefixLines(value, start, end, '# ') }
    case 'quote':
      return { edit: prefixLines(value, start, end, '> ') }
    case 'ordered-list':
      return { edit: prefixLines(value, start, end, '1. ') }
    case 'unordered-list':
      return { edit: prefixLines(value, start, end, '- ') }
    case 'code':
      return { edit: wrapFencedCode(value, start, end) }
    case 'link': {
      const imageHtml = getSelectedImageHtml(selected)

      if (imageHtml !== null) {
        return {
          edit: insertWrappedUrl(value, start, end, '<a href="', `">${imageHtml}</a>`, 'url')
        }
      }

      return {
        edit: insertWrappedUrl(value, start, end, `[${selected || 'text'}](`, ')', 'url')
      }
    }
    case 'image':
      return {
        edit: insertWrappedUrl(value, start, end, 'img%(', ')', selected || 'url')
      }
    case 'image-percent': {
      if (options.imagePercent === null) return {}

      const rawPercent = (options.imagePercent ?? '').trim()
      const percentText = rawPercent === '' ? '100' : rawPercent

      if (!/^\d{1,3}$/.test(percentText)) return { error: IMAGE_PERCENT_ERROR }

      const percent = Number(percentText)

      if (percent < 1 || percent > 100) return { error: IMAGE_PERCENT_ERROR }

      return {
        edit: insertWrappedUrl(value, start, end, `img${percent}%(`, ')', selected || 'url')
      }
    }
    case 'youtube':
      return {
        edit: insertWrappedUrl(value, start, end, 'youtube(', ')', selected || 'url')
      }
    case 'webm':
      return {
        edit: insertWrappedUrl(value, start, end, 'webm(', ')', selected || 'url')
      }
    default:
      return {}
  }
}
