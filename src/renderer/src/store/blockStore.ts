import type { ContentBlock, CreateBlockInput, UpdateBlockInput } from '../types/block'

async function readBlocks(): Promise<ContentBlock[]> {
  return window.api.readBlocks()
}

async function writeBlocks(blocks: ContentBlock[]): Promise<void> {
  await window.api.writeBlocks(blocks)
}

export async function list(): Promise<ContentBlock[]> {
  return readBlocks()
}

export async function get(id: string): Promise<ContentBlock | undefined> {
  return (await readBlocks()).find((block) => block.id === id)
}

export async function create(input: CreateBlockInput): Promise<ContentBlock> {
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
  if (input.style !== undefined) {
    block.style = { ...input.style }
  }
  if (input.headerImage !== undefined) {
    block.headerImage = input.headerImage
  }
  if (input.headerFade !== undefined) {
    block.headerFade = { ...input.headerFade }
  }
  if (input.createdDate !== undefined) {
    block.createdDate = input.createdDate
  }
  if (input.description !== undefined) {
    block.description = input.description
  }

  const blocks = await readBlocks()
  blocks.push(block)
  await writeBlocks(blocks)

  return block
}

export async function update(
  id: string,
  patch: UpdateBlockInput
): Promise<ContentBlock | undefined> {
  const blocks = await readBlocks()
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
  if ('style' in patch) {
    if (patch.style === undefined) {
      delete updated.style
    } else {
      updated.style = { ...patch.style }
    }
  }
  if ('headerImage' in patch) {
    if (patch.headerImage === undefined || patch.headerImage === '') {
      delete updated.headerImage
    } else {
      updated.headerImage = patch.headerImage
    }
  }
  if ('headerFade' in patch) {
    if (patch.headerFade === undefined) {
      delete updated.headerFade
    } else {
      updated.headerFade = { ...patch.headerFade }
    }
  }
  if ('createdDate' in patch) {
    if (patch.createdDate === undefined) {
      delete updated.createdDate
    } else {
      updated.createdDate = patch.createdDate
    }
  }
  if ('description' in patch) {
    if (patch.description === undefined) {
      delete updated.description
    } else {
      updated.description = patch.description
    }
  }

  blocks[index] = updated
  await writeBlocks(blocks)

  return updated
}

export async function remove(id: string): Promise<boolean> {
  const blocks = await readBlocks()
  const remaining = blocks.filter((block) => block.id !== id)

  if (remaining.length === blocks.length) return false

  await writeBlocks(remaining)
  return true
}

export async function listByCategory(category: string): Promise<ContentBlock[]> {
  return (await readBlocks()).filter((block) => block.category === category)
}
