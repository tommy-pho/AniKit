import { BLOCK_STORAGE_KEY, create, get, list, listByCategory, remove, update } from './blockStore'

export function verifyBlockStore(): void {
  const previous = localStorage.getItem(BLOCK_STORAGE_KEY)

  try {
    localStorage.removeItem(BLOCK_STORAGE_KEY)

    const seeded = list()
    const rawBody =
      '## Smoke test\n\n![Logo](https://example.com/logo.png)\n\n<a href="https://example.com">Example link</a>'
    const created = create({
      title: 'Verification block',
      category: 'other',
      body: rawBody,
      tags: ['verification']
    })
    const fetched = get(created.id)
    const updated = update(created.id, {
      title: 'Updated verification block',
      tags: ['verification', 'updated']
    })
    const otherBlocks = listByCategory('other')
    const removed = remove(created.id)
    const afterRemove = get(created.id)
    const finalBlocks = list()

    const checks = {
      seededTwo:
        seeded.length === 2 &&
        seeded.some((block) => block.category === 'qotd') &&
        seeded.some((block) => block.category === 'banger'),
      created: fetched?.id === created.id,
      updated:
        updated?.title === 'Updated verification block' && updated.updatedAt >= created.updatedAt,
      rawBodyPreserved: fetched?.body === rawBody && updated?.body === rawBody,
      categoryFilter: otherBlocks.length === 1 && otherBlocks[0].id === created.id,
      removed:
        removed &&
        afterRemove === undefined &&
        finalBlocks.length === 2 &&
        !finalBlocks.some((block) => block.id === created.id)
    }

    console.log('[blockStore verification]', {
      seeded,
      created,
      fetched,
      updated,
      otherBlocks,
      removed,
      finalBlocks,
      checks
    })

    if (Object.values(checks).some((passed) => !passed)) {
      throw new Error('[blockStore verification] One or more checks failed.')
    }
  } finally {
    if (previous === null) {
      localStorage.removeItem(BLOCK_STORAGE_KEY)
    } else {
      localStorage.setItem(BLOCK_STORAGE_KEY, previous)
    }
  }
}
