import type { Link } from '../types/link'

export type LinkUsageKind = 'image-link' | 'text-link' | 'bare-placeholder'

export interface BlockLinkUsage {
  usesLink: boolean
  usesPlaceholder: boolean
  kinds: LinkUsageKind[]
}

type LinkRecord = Pick<Link, 'name' | 'url' | 'displayText'>

function getPlaceholder(name: string): string {
  return `{{link:${name}}}`
}

function countOccurrences(value: string, search: string): number {
  return search === '' ? 0 : value.split(search).length - 1
}

function readHrefAttribute(tag: string): string | null {
  const quoted = /\bhref\s*=\s*(["'])(.*?)\1/i.exec(tag)

  if (quoted) return quoted[2]

  const unquoted = /\bhref\s*=\s*([^\s>]+)/i.exec(tag)
  return unquoted?.[1] ?? null
}

function resolveUrlPlaceholders(value: string, linksByName: Map<string, LinkRecord>): string {
  return value.replace(/\{\{link:([^}]+)\}\}/g, (match, name: string) => {
    const link = linksByName.get(name)
    return link ? link.url.trim() : match
  })
}

function resolveAnchorHrefs(body: string, linksByName: Map<string, LinkRecord>): string {
  return body.replace(/<a\b[^>]*>/gi, (tag) => {
    const withQuotedHrefs = tag.replace(
      /(\bhref\s*=\s*)(["'])(.*?)\2/gi,
      (match, prefix: string, quote: string, value: string) => {
        return value.includes('{{link:')
          ? `${prefix}${quote}${resolveUrlPlaceholders(value, linksByName)}${quote}`
          : match
      }
    )

    return withQuotedHrefs.replace(
      /(\bhref\s*=\s*)([^\s"'<>]+)/gi,
      (match, prefix: string, value: string) => {
        return value.includes('{{link:')
          ? `${prefix}${resolveUrlPlaceholders(value, linksByName)}`
          : match
      }
    )
  })
}

function resolveMarkdownDestinations(body: string, linksByName: Map<string, LinkRecord>): string {
  return body.replace(
    /(\]\(\s*)(<[^>\n]*>|[^\s)]+)(\s*(?:(?:"[^"\n]*"|'[^'\n]*')\s*)?\))/g,
    (match, prefix: string, destination: string, suffix: string) => {
      if (!destination.includes('{{link:')) return match

      const angleWrapped = destination.startsWith('<') && destination.endsWith('>')
      const value = angleWrapped ? destination.slice(1, -1) : destination
      const resolved = resolveUrlPlaceholders(value, linksByName)

      return `${prefix}${angleWrapped ? `<${resolved}>` : resolved}${suffix}`
    }
  )
}

function formatDisplayTextLink(displayText: string, url: string): string {
  const label = displayText
    .replace(/\\/g, '\\\\')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\r?\n/g, ' ')

  return `[${label}](${url})`
}

export function resolveLinkPlaceholders(body: string, links: readonly LinkRecord[]): string {
  const linksByName = new Map(links.map((link) => [link.name, link]))
  let resolved = resolveAnchorHrefs(body, linksByName)

  resolved = resolveMarkdownDestinations(resolved, linksByName)

  return resolved.replace(/\{\{link:([^}]+)\}\}/g, (match, name: string) => {
    const link = linksByName.get(name)

    if (!link) return match

    const url = link.url.trim()
    const displayText = link.displayText?.trim()

    return displayText ? formatDisplayTextLink(displayText, url) : url
  })
}

export function getLinkUsage(body: string, link: Pick<Link, 'name' | 'url'>): BlockLinkUsage {
  const kindSet = new Set<LinkUsageKind>()
  const placeholder = getPlaceholder(link.name)
  const url = link.url.trim()
  let contextualPlaceholderCount = 0

  if (/<a\b/i.test(body)) {
    const parsed = new DOMParser().parseFromString(body, 'text/html')

    for (const anchor of parsed.querySelectorAll('a[href]')) {
      const href = anchor.getAttribute('href')?.trim() ?? ''

      if (href !== url && !href.includes(placeholder)) continue

      const hasImage =
        anchor.querySelector('img') !== null ||
        /\bimg(?:\d{1,3})?%\(/i.test(anchor.textContent ?? '')

      kindSet.add(hasImage ? 'image-link' : 'text-link')
    }

    for (const match of body.matchAll(/<a\b[^>]*>/gi)) {
      const href = readHrefAttribute(match[0])

      if (href !== null) contextualPlaceholderCount += countOccurrences(href, placeholder)
    }
  }

  for (const match of body.matchAll(
    /(?<!!)\[[^\]\n]*\]\(\s*(<[^>\n]*>|[^\s)]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/g
  )) {
    const rawDestination = match[1]
    const destination =
      rawDestination.startsWith('<') && rawDestination.endsWith('>')
        ? rawDestination.slice(1, -1).trim()
        : rawDestination.trim()

    if (destination === url || rawDestination.includes(placeholder)) {
      kindSet.add('text-link')
    }

    contextualPlaceholderCount += countOccurrences(rawDestination, placeholder)
  }

  const totalPlaceholderCount = countOccurrences(body, placeholder)

  if (totalPlaceholderCount > contextualPlaceholderCount) {
    kindSet.add('bare-placeholder')
  }

  return {
    usesLink: totalPlaceholderCount > 0 || kindSet.size > 0,
    usesPlaceholder: totalPlaceholderCount > 0,
    kinds: Array.from(kindSet)
  }
}
