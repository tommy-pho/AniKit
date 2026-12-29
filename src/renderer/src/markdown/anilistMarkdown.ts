import DOMPurify from 'dompurify'
import { Marked, type Token, type TokenizerAndRendererExtension, type Tokens } from 'marked'
import {
  getWebmEmbedUrl,
  getYouTubeEmbedUrl,
  isAllowedWebmEmbedUrl,
  isAllowedYouTubeEmbedUrl
} from './embeds'

interface AniListToken extends Tokens.Generic {
  raw: string
  text?: string
  tokens?: Token[]
  url?: string
  percent?: number
  literal?: boolean
}

let activeSpoilerCollector: string[] | null = null

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character)
}

function hasUnsafeUrlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)

    if (code <= 0x20 || code === 0x7f) return true
  }

  return false
}

function getUrlScheme(url: string): string | null {
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(url)
  return match ? match[1].toLowerCase() : null
}

function sanitizeImageUrl(raw: string): string | null {
  const url = raw.trim()

  if (url === '' || hasUnsafeUrlCharacters(url)) return null

  const scheme = getUrlScheme(url)

  if (scheme === 'http' || scheme === 'https') return url
  if (scheme === 'data' && /^data:image\//i.test(url)) return url

  return null
}

/** Reads a parenthesised URL, allowing balanced parentheses inside it. */
function readParenthesizedUrl(
  source: string,
  openIndex: number
): { url: string; end: number } | null {
  if (source[openIndex] !== '(') return null

  let depth = 0

  for (let index = openIndex; index < source.length; index += 1) {
    const character = source[index]

    if (character === '\n' || character === '\r') return null

    if (character === '(') {
      depth += 1
    } else if (character === ')') {
      depth -= 1

      if (depth === 0) {
        return { url: source.slice(openIndex + 1, index), end: index + 1 }
      }
    }
  }

  return null
}

const imageExtension: TokenizerAndRendererExtension = {
  name: 'anilistImage',
  level: 'inline',
  start(source) {
    return /img(?:\d{1,3})?%\(/i.exec(source)?.index
  },
  tokenizer(source) {
    const match = /^img(\d{1,3})?%\(/i.exec(source)

    if (!match) return undefined

    const parsed = readParenthesizedUrl(source, match[0].length - 1)

    if (!parsed) return undefined

    const url = parsed.url.trim()

    if (url === '') return undefined

    const percent = match[1] === undefined ? 100 : Number(match[1])

    if (!Number.isInteger(percent) || percent < 1 || percent > 100) return undefined

    const token: AniListToken = {
      type: 'anilistImage',
      raw: source.slice(0, parsed.end),
      url,
      percent,
      tokens: []
    }

    return token
  },
  renderer(token) {
    const data = token as AniListToken
    const url = sanitizeImageUrl(data.url ?? '')

    if (url === null) return escapeHtml(data.raw)

    const percent = Math.min(100, Math.max(0, data.percent ?? 100))

    return `<img class="anikit-image" src="${escapeHtml(url)}" alt="" style="width: ${percent}%">`
  }
}

function createEmbedExtension(
  name: 'youtube' | 'webm',
  label: string
): TokenizerAndRendererExtension {
  const startPattern = new RegExp(`${name}\\(`, 'i')
  const anchoredPattern = new RegExp(`^${name}\\(`, 'i')

  return {
    name: `anilist-${name}`,
    level: 'inline',
    start(source) {
      return startPattern.exec(source)?.index
    },
    tokenizer(source) {
      const match = anchoredPattern.exec(source)

      if (!match) return undefined

      const parsed = readParenthesizedUrl(source, match[0].length - 1)

      if (!parsed) return undefined

      const url = parsed.url.trim()

      if (url === '') return undefined

      const token: AniListToken = {
        type: `anilist-${name}`,
        raw: source.slice(0, parsed.end),
        url,
        tokens: []
      }

      return token
    },
    renderer(token) {
      const data = token as AniListToken
      const rawUrl = data.url ?? ''
      const embedUrl = name === 'youtube' ? getYouTubeEmbedUrl(rawUrl) : getWebmEmbedUrl(rawUrl)

      if (embedUrl === null) return escapeHtml(data.raw)

      const source = escapeHtml(embedUrl)
      const poster = `<span class="anikit-video-embed__poster" role="button" tabindex="0" aria-label="Play ${label} video"><span class="anikit-video-embed__kind">${label}</span><span class="anikit-video-embed__action">Click to play</span></span>`

      if (name === 'youtube') {
        return `<span class="anikit-video-embed anikit-video-embed--youtube"><iframe class="anikit-video-embed__player" title="YouTube video player" allow="encrypted-media; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" data-anikit-src="${source}"></iframe>${poster}</span>`
      }

      return `<span class="anikit-video-embed anikit-video-embed--webm"><video class="anikit-video-embed__player" controls preload="none" playsinline data-anikit-src="${source}"></video>${poster}</span>`
    }
  }
}

const spoilerExtension: TokenizerAndRendererExtension = {
  name: 'anilistSpoiler',
  level: 'inline',
  start(source) {
    return /~!/.exec(source)?.index
  },
  tokenizer(source) {
    const match = /^~!([\s\S]+?)!~/.exec(source)

    if (!match) return undefined

    const token: AniListToken = {
      type: 'anilistSpoiler',
      raw: match[0],
      text: match[1],
      tokens: []
    }

    this.lexer.inlineTokens(token.text ?? '', token.tokens)

    return token
  },
  renderer(token) {
    const data = token as AniListToken
    const collector = activeSpoilerCollector
    const index = collector?.length ?? 0

    if (collector !== null) collector.push('')

    const innerHtml = this.parser.parseInline(data.tokens ?? [])

    if (collector !== null) collector[index] = innerHtml

    return `<span class="anikit-spoiler" id="anikit-spoiler-${index}" role="button" tabindex="0" aria-label="Spoiler (click to view)"><span class="anikit-spoiler__label">Spoiler (click to view)</span></span>`
  }
}

const centerBlockExtension: TokenizerAndRendererExtension = {
  name: 'anilistCenterBlock',
  level: 'block',
  start(source) {
    const match = /(?:^|\n)[ \t]{0,3}~~~/.exec(source)

    if (!match) return undefined

    return match.index + (match[0][0] === '\n' ? 1 : 0)
  },
  tokenizer(source) {
    const opener = /^ {0,3}~~~[ \t]*/.exec(source)

    if (!opener) return undefined

    const contentStart = opener[0].length
    const closingPattern = /(?<!~)~~~[ \t]*(?=\r?\n|$)/g
    closingPattern.lastIndex = contentStart
    const closing = closingPattern.exec(source)

    if (!closing) {
      const lineEnd = source.indexOf('\n')
      const literalEnd = lineEnd === -1 ? source.length : lineEnd

      return {
        type: 'anilistCenterBlock',
        raw: lineEnd === -1 ? source : source.slice(0, lineEnd + 1),
        text: source.slice(0, literalEnd).replace(/\r$/, ''),
        tokens: [],
        literal: true
      }
    }

    const text = source.slice(contentStart, closing.index).trim()

    if (text === '') return undefined

    const token: AniListToken = {
      type: 'anilistCenterBlock',
      raw: source.slice(0, closing.index + closing[0].length),
      text,
      tokens: []
    }

    this.lexer.blockTokens(token.text ?? '', token.tokens)

    return token
  },
  renderer(token) {
    const data = token as AniListToken

    if (data.literal) return `<p>${escapeHtml(data.text ?? '')}</p>`

    return `<div class="anikit-center anikit-center--block">${this.parser.parse(data.tokens ?? [])}</div>`
  }
}

const centerInlineExtension: TokenizerAndRendererExtension = {
  name: 'anilistCenterInline',
  level: 'inline',
  start(source) {
    return /~~~/.exec(source)?.index
  },
  tokenizer(source) {
    const match = /^~~~([\s\S]+?)~~~/.exec(source)

    if (!match) return undefined

    const text = match[1].trim()

    if (text === '') return undefined

    const token: AniListToken = {
      type: 'anilistCenterInline',
      raw: match[0],
      text,
      tokens: []
    }

    this.lexer.inlineTokens(token.text ?? '', token.tokens)

    return token
  },
  renderer(token) {
    const data = token as AniListToken

    return `<span class="anikit-center">${this.parser.parseInline(data.tokens ?? [])}</span>`
  }
}

const markdown = new Marked({ gfm: true, breaks: true })

markdown.use({
  extensions: [
    imageExtension,
    createEmbedExtension('youtube', 'YouTube'),
    createEmbedExtension('webm', 'WebM'),
    spoilerExtension,
    centerBlockExtension,
    centerInlineExtension
  ]
})

let purifierConfigured = false

function configurePurifier(): void {
  if (purifierConfigured) return

  purifierConfigured = true

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return

    const tagName = node.tagName.toLowerCase()
    const style = node.getAttribute('style')
    let imageWidth: number | null = null

    if (tagName === 'img') {
      if (style !== null) {
        const widthMatch = /^width:\s*(\d{1,3})%\s*;?$/i.exec(style.trim())

        if (widthMatch) {
          imageWidth = Math.min(100, Math.max(0, Number(widthMatch[1])))
        } else {
          node.removeAttribute('style')
        }
      }

      if (imageWidth === null) {
        const widthAttribute = node.getAttribute('width')
        const widthMatch =
          widthAttribute === null ? null : /^\s*(\d{1,3})%\s*$/.exec(widthAttribute)

        if (widthMatch) {
          imageWidth = Math.min(100, Math.max(0, Number(widthMatch[1])))
        }
      }

      if (imageWidth !== null) {
        node.setAttribute('style', `width: ${imageWidth}%`)
      } else {
        node.removeAttribute('style')
      }
    } else {
      node.removeAttribute('style')
    }

    if (tagName === 'a') {
      if (node.hasAttribute('href')) {
        node.setAttribute('target', '_blank')
        node.setAttribute('rel', 'noopener noreferrer')
      } else {
        node.removeAttribute('target')
        node.removeAttribute('rel')
      }
    }

    if (tagName === 'img') {
      node.setAttribute('loading', 'lazy')
      node.setAttribute('referrerpolicy', 'no-referrer')
    }

    if (tagName === 'iframe') {
      const source = node.getAttribute('data-anikit-src')

      if (
        !node.classList.contains('anikit-video-embed__player') ||
        source === null ||
        !isAllowedYouTubeEmbedUrl(source)
      ) {
        node.remove()
        return
      }

      node.removeAttribute('src')
      node.removeAttribute('srcdoc')
      node.setAttribute('allowfullscreen', '')
      node.setAttribute('allow', 'encrypted-media; picture-in-picture; web-share')
      node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
    }

    if (tagName === 'video') {
      const source = node.getAttribute('data-anikit-src')

      if (
        !node.classList.contains('anikit-video-embed__player') ||
        source === null ||
        !isAllowedWebmEmbedUrl(source)
      ) {
        node.remove()
        return
      }

      node.removeAttribute('src')
      node.setAttribute('controls', '')
      node.setAttribute('preload', 'none')
      node.setAttribute('playsinline', '')
    }

    if (node.classList.contains('anikit-spoiler')) {
      node.setAttribute('tabindex', '0')
      node.setAttribute('role', 'button')

      if (!node.hasAttribute('aria-label')) {
        node.setAttribute('aria-label', 'Spoiler (click to view)')
      }
    }
  })
}

const BLOCK_LEVEL_SELECTOR =
  'p, div, section, article, aside, header, footer, main, nav, h1, h2, h3, h4, h5, h6, blockquote, pre, ul, ol, li, dl, dt, dd, table, thead, tbody, tfoot, tr, th, td, figure, figcaption, hr, form, fieldset, details, summary, iframe, video'

/**
 * AniList's bare <a>…</a> markup is a highlight, not a link. Anchors with a
 * non-empty href stay clickable; href-less anchors become clean highlight spans.
 * Using the browser's HTML parser here also repairs unclosed or misnested tags.
 * A reconstructed anchor that wraps block content (for example, an unclosed
 * tag carried into the next paragraph) is unwrapped instead of turning into a
 * span that would incorrectly highlight or nest block elements.
 */
function convertHrefLessAnchorsToHighlights(html: string): string {
  if (!/<a(?:\s|>)/i.test(html)) return html

  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const unwrap = (element: Element): void => {
    const parent = element.parentNode

    if (parent === null) return

    while (element.firstChild !== null) {
      parent.insertBefore(element.firstChild, element)
    }

    element.remove()
  }

  for (const anchor of [...parsed.body.querySelectorAll('a')]) {
    const href = anchor.getAttribute('href')

    if (href !== null && href.trim() !== '') {
      if (anchor.querySelector('img') !== null) anchor.classList.add('anikit-image-link')
      continue
    }
    if (
      (anchor.textContent ?? '').trim() === '' ||
      anchor.querySelector(BLOCK_LEVEL_SELECTOR) !== null
    ) {
      unwrap(anchor)
      continue
    }

    const highlight = parsed.createElement('span')
    highlight.className = 'anikit-highlight'

    while (anchor.firstChild !== null) {
      highlight.appendChild(anchor.firstChild)
    }

    anchor.replaceWith(highlight)
  }

  return parsed.body.innerHTML
}

function sanitizePreviewHtml(rawHtml: string): string {
  const sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe', 'video'],
    ADD_ATTR: [
      'style',
      'target',
      'loading',
      'tabindex',
      'allowfullscreen',
      'allow',
      'referrerpolicy',
      'controls',
      'preload',
      'playsinline',
      'data-anikit-src'
    ],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: [
      'script',
      'style',
      'frame',
      'frameset',
      'object',
      'embed',
      'form',
      'input',
      'button',
      'textarea',
      'select',
      'option',
      'optgroup',
      'link',
      'meta',
      'base',
      'template',
      'audio',
      'source',
      'track',
      'canvas'
    ],
    FORBID_ATTR: ['srcdoc', 'srcset', 'formaction', 'action', 'ping']
  }) as string

  return convertHrefLessAnchorsToHighlights(sanitized)
}

export interface RenderedAniListMarkdown {
  html: string
  /** Unsanitized inline HTML for each spoiler; sanitize only when revealing it. */
  spoilerHtml: string[]
}

function renderPreview(source: string): RenderedAniListMarkdown {
  const spoilerHtml: string[] = []
  const previousCollector = activeSpoilerCollector
  activeSpoilerCollector = spoilerHtml

  let rawHtml: string

  try {
    rawHtml = markdown.parse(source) as string
  } finally {
    activeSpoilerCollector = previousCollector
  }

  return {
    html: sanitizePreviewHtml(rawHtml),
    spoilerHtml
  }
}

/**
 * Renders AniList-flavoured markdown to sanitized HTML for the live preview.
 * The stored body is never modified by this function.
 */
export function renderAniListMarkdown(source: string): string {
  if (source.trim() === '') return ''

  configurePurifier()
  return renderPreview(source).html
}

export function renderAniListMarkdownWithSpoilers(source: string): RenderedAniListMarkdown {
  if (source.trim() === '') return { html: '', spoilerHtml: [] }

  configurePurifier()
  return renderPreview(source)
}

export function sanitizeSpoilerHtml(rawHtml: string): string {
  configurePurifier()
  return sanitizePreviewHtml(rawHtml)
}
