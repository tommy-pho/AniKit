import type { Link } from '../types/link'
import { resolveLinkPlaceholders } from '../utils/linkMarkup'

async function readLinks(): Promise<Link[]> {
  return window.api.readLinks()
}

async function writeLinks(links: Link[]): Promise<void> {
  await window.api.writeLinks(links)
}

function normalizeLinkName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function requireLinkName(name: string): string {
  const normalized = normalizeLinkName(name)

  if (!normalized) throw new Error('Link name is required.')

  return normalized
}

function normalizeDisplayText(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

export async function list(): Promise<Link[]> {
  return readLinks()
}

export async function get(name: string): Promise<Link | undefined> {
  const normalized = normalizeLinkName(name)
  return (await readLinks()).find((link) => link.name === normalized)
}

export async function create(input: {
  name: string
  url: string
  displayText?: string
}): Promise<Link> {
  const links = await readLinks()
  const name = requireLinkName(input.name)

  if (links.some((link) => link.name === name)) {
    throw new Error(`A link named "${name}" already exists.`)
  }

  const timestamp = new Date().toISOString()
  const displayText = normalizeDisplayText(input.displayText)
  const link: Link = {
    id: crypto.randomUUID(),
    name,
    url: input.url,
    createdAt: timestamp,
    updatedAt: timestamp
  }

  if (displayText !== undefined) link.displayText = displayText

  links.push(link)
  await writeLinks(links)

  return link
}

export async function update(
  name: string,
  patch: { name?: string; url?: string; displayText?: string }
): Promise<Link | undefined> {
  const links = await readLinks()
  const lookup = normalizeLinkName(name)
  const index = links.findIndex((link) => link.name === lookup)

  if (index === -1) return undefined

  const current = links[index]
  const nextName = patch.name === undefined ? current.name : requireLinkName(patch.name)

  if (
    nextName !== current.name &&
    links.some((link, linkIndex) => linkIndex !== index && link.name === nextName)
  ) {
    throw new Error(`A link named "${nextName}" already exists.`)
  }

  const updated: Link = {
    ...current,
    name: nextName,
    url: patch.url ?? current.url,
    updatedAt: new Date().toISOString()
  }

  if ('displayText' in patch) {
    const displayText = normalizeDisplayText(patch.displayText)

    if (displayText === undefined) {
      delete updated.displayText
    } else {
      updated.displayText = displayText
    }
  }

  links[index] = updated
  await writeLinks(links)

  return updated
}

export async function remove(name: string): Promise<boolean> {
  const normalized = normalizeLinkName(name)
  const links = await readLinks()
  const remaining = links.filter((link) => link.name !== normalized)

  if (remaining.length === links.length) return false

  await writeLinks(remaining)
  return true
}

export async function resolve(body: string): Promise<string> {
  const links = await readLinks()
  return resolveLinkPlaceholders(body, links)
}
