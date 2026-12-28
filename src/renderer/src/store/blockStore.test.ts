import { create, get, list, listByCategory, remove, update } from './blockStore'

export async function verifyBlockStore(): Promise<void> {
  const previous = await list()

  try {
    const rawBody =
      '## Smoke test\n\n![Logo](https://example.com/logo.png)\n\n<a href="https://example.com">Example link</a>'
    const created = await create({
      title: 'Verification block',
      category: 'other',
      body: rawBody,
      tags: ['verification']
    })
    const persistedAfterCreate = await window.api.readBlocks()
    const fetched = await get(created.id)
    const updated = await update(created.id, {
      title: 'Updated verification block',
      tags: ['verification', 'updated']
    })
    const persistedAfterUpdate = await window.api.readBlocks()
    const otherBlocks = await listByCategory('other')
    const removed = await remove(created.id)
    const afterRemove = await get(created.id)
    const finalBlocks = await list()

    const checks = {
      created: fetched?.id === created.id,
      fileBacked:
        persistedAfterCreate.some((block) => block.id === created.id) &&
        persistedAfterUpdate.some(
          (block) => block.id === created.id && block.title === 'Updated verification block'
        ),
      updated:
        updated?.title === 'Updated verification block' && updated.updatedAt >= created.updatedAt,
      rawBodyPreserved: fetched?.body === rawBody && updated?.body === rawBody,
      categoryFilter:
        otherBlocks.some((block) => block.id === created.id) &&
        otherBlocks.every((block) => block.category === 'other'),
      removed:
        removed &&
        afterRemove === undefined &&
        finalBlocks.length === previous.length &&
        !finalBlocks.some((block) => block.id === created.id)
    }

    console.log('[blockStore verification]', {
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
    await window.api.writeBlocks(previous)
  }
}
