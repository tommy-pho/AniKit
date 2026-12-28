import {
  BLOCK_CATEGORIES,
  type BlockCategory,
  type ContentBlock,
  type CreateBlockInput,
  type UpdateBlockInput
} from '../types/block'

export const BLOCK_STORAGE_KEY = 'anikit.blocks'

// TODO: Real migratory-birds markdown is still pending; keep this placeholder until it is supplied.
const MIGRATORY_BIRDS_MARKDOWN = `## Migratory Birds

_Migratory birds markdown placeholder. Replace this body with the supplied copy._
`

const BANGER_PLACEHOLDER = 'A short placeholder for a banger pick.'

function isBlockCategory(value: unknown): value is BlockCategory {
  return typeof value === 'string' && (BLOCK_CATEGORIES as readonly string[]).includes(value)
}

function isContentBlock(value: unknown): value is ContentBlock {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Record<string, unknown>

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    isBlockCategory(candidate.category) &&
    typeof candidate.body === 'string' &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every((tag) => typeof tag === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  )
}

function createSeedBlocks(): ContentBlock[] {
  const timestamp = new Date().toISOString()

  return [
    {
      id: crypto.randomUUID(),
      title: 'Migratory Birds',
      category: 'qotd',
      body: MIGRATORY_BIRDS_MARKDOWN,
      tags: [],
      createdAt: timestamp,
      updatedAt: timestamp
    },
    {
      id: crypto.randomUUID(),
      title: 'Banger placeholder',
      category: 'banger',
      body: BANGER_PLACEHOLDER,
      tags: [],
      createdAt: timestamp,
      updatedAt: timestamp
    }
  ]
}

function readBlocks(): ContentBlock[] {
  const raw = localStorage.getItem(BLOCK_STORAGE_KEY)

  if (raw === null) {
    const seeded = createSeedBlocks()
    writeBlocks(seeded)
    return seeded
  }

  try {
    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      console.warn(`[blockStore] Expected an array under "${BLOCK_STORAGE_KEY}".`)
      return []
    }

    return parsed.filter(isContentBlock)
  } catch {
    console.warn(`[blockStore] Could not parse "${BLOCK_STORAGE_KEY}".`)
    return []
  }
}

function writeBlocks(blocks: ContentBlock[]): void {
  localStorage.setItem(BLOCK_STORAGE_KEY, JSON.stringify(blocks))
}

export function list(): ContentBlock[] {
  return readBlocks()
}

export function get(id: string): ContentBlock | undefined {
  return readBlocks().find((block) => block.id === id)
}

export function create(input: CreateBlockInput): ContentBlock {
  const timestamp = new Date().toISOString()
  const block: ContentBlock = {
    id: crypto.randomUUID(),
    title: input.title,
    category: input.category,
    body: input.body,
    tags: input.tags ? [...input.tags] : [],
    createdAt: timestamp,
    updatedAt: timestamp
  }

  const blocks = readBlocks()
  blocks.push(block)
  writeBlocks(blocks)

  return block
}

export function update(id: string, patch: UpdateBlockInput): ContentBlock | undefined {
  const blocks = readBlocks()
  const index = blocks.findIndex((block) => block.id === id)

  if (index === -1) return undefined

  const existing = blocks[index]
  const updated: ContentBlock = {
    ...existing,
    title: patch.title ?? existing.title,
    category: patch.category ?? existing.category,
    body: patch.body ?? existing.body,
    tags: patch.tags ? [...patch.tags] : [...existing.tags],
    updatedAt: new Date().toISOString()
  }

  blocks[index] = updated
  writeBlocks(blocks)

  return updated
}

export function remove(id: string): boolean {
  const blocks = readBlocks()
  const remaining = blocks.filter((block) => block.id !== id)

  if (remaining.length === blocks.length) return false

  writeBlocks(remaining)
  return true
}

export function listByCategory(category: BlockCategory): ContentBlock[] {
  return readBlocks().filter((block) => block.category === category)
}
