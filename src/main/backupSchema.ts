import type { ContentBlock } from '../renderer/src/types/block'
import { isBlockStyle } from '../renderer/src/types/blockStyle'
import { isHeaderFade } from '../renderer/src/types/headerFade'
import type { BackupData, BackupSummary } from '../renderer/src/types/backup'
import type { Category } from '../renderer/src/types/category'
import type { Link } from '../renderer/src/types/link'

export const MAX_BACKUP_BYTES = 50 * 1024 * 1024

/** The export wrapper: the live store fields verbatim plus document metadata. */
export interface BackupDocument extends BackupData {
  exportedAt: string
  appVersion: string
}

export type BackupParseResult = { ok: true; data: BackupData } | { ok: false; message: string }

function invalid(message: string): { ok: false; message: string } {
  return { ok: false, message }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIsoDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(0)

  date.setHours(0, 0, 0, 0)
  date.setFullYear(year, month - 1, day)

  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

export function isContentBlock(value: unknown): value is ContentBlock {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.category === 'string' &&
    typeof value.body === 'string' &&
    Array.isArray(value.tags) &&
    value.tags.every((tag) => typeof tag === 'string') &&
    (value.description === undefined || typeof value.description === 'string') &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    (value.style === undefined || isBlockStyle(value.style)) &&
    (value.headerImage === undefined || typeof value.headerImage === 'string') &&
    (value.headerFade === undefined || isHeaderFade(value.headerFade)) &&
    (value.createdDate === undefined ||
      (typeof value.createdDate === 'string' && isIsoDateOnly(value.createdDate)))
  )
}

export function isCategory(value: unknown): value is Category {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.key === 'string' &&
    typeof value.label === 'string' &&
    typeof value.description === 'string' &&
    typeof value.accent === 'string'
  )
}

export function isLink(value: unknown): value is Link {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.url === 'string' &&
    (value.displayText === undefined || typeof value.displayText === 'string') &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  )
}

/**
 * Parses and validates a backup without writing anything.
 * The shape rule is an object with blocks, categories, and links arrays whose
 * items match the same field guards used by the existing write handlers.
 */
export function parseBackup(raw: string): BackupParseResult {
  let parsed: unknown

  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    return invalid('This file is not valid JSON.')
  }

  if (!isRecord(parsed)) {
    return invalid('This backup must be an object with blocks, categories, and links arrays.')
  }

  const { blocks, categories, links } = parsed

  if (!Array.isArray(blocks) || !Array.isArray(categories) || !Array.isArray(links)) {
    return invalid('This backup must be an object with blocks, categories, and links arrays.')
  }

  const invalidCategory = categories.findIndex((category) => !isCategory(category))

  if (invalidCategory !== -1) {
    return invalid(`Category ${invalidCategory + 1} is not a valid category.`)
  }

  const invalidBlock = blocks.findIndex((block) => !isContentBlock(block))

  if (invalidBlock !== -1) {
    return invalid(`Block ${invalidBlock + 1} is not a valid block.`)
  }

  const invalidLink = links.findIndex((link) => !isLink(link))

  if (invalidLink !== -1) {
    return invalid(`Link ${invalidLink + 1} is not a valid link.`)
  }

  return {
    ok: true,
    data: {
      blocks: blocks as ContentBlock[],
      categories: categories as Category[],
      links: links as Link[]
    }
  }
}

export function createBackupDocument(
  data: BackupData,
  appVersion: string,
  exportedAt = new Date().toISOString()
): BackupDocument {
  return {
    blocks: data.blocks,
    categories: data.categories,
    links: data.links,
    exportedAt,
    appVersion
  }
}

export function summarizeBackup(data: BackupData): BackupSummary {
  return {
    blocks: data.blocks.length,
    categories: data.categories.length,
    links: data.links.length
  }
}
