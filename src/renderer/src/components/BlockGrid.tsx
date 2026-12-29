import { Fragment, useEffect, useState, type CSSProperties } from 'react'
import { list, listByCategory } from '../store/blockStore'
import { list as listCategories } from '../store/categoryStore'
import type { ContentBlock } from '../types/block'
import type { Category } from '../types/category'
import { resolveHeaderFade } from '../types/headerFade'
import { formatBlockDisplayDate, groupBlocksByMonth } from '../utils/blockDates'
import Button from './Button'
import type { CategoryFilterValue } from './CategoryFilter'
import { TagPills } from './TagControls'
import './HeaderFade.css'
import './BlockGrid.css'

interface BlockGridProps {
  category: CategoryFilterValue
  searchQuery: string
  onEditBlock: (block: ContentBlock) => void
  onAddBlock: () => void
}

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

function stripMarkdownEmphasis(text: string): string {
  const urls: string[] = []
  const protectedText = text.replace(/\bhttps?:\/\/[^\s<>]+/gi, (url) => {
    urls.push(url)
    return `\uE000${urls.length - 1}\uE000`
  })

  let cleaned = protectedText
  let previous = ''

  while (cleaned !== previous) {
    previous = cleaned
    cleaned = cleaned.replace(/(^|[^\w])([*_~]{1,3})(?=\S)([^\n]*?\S)\2(?=$|[^\w])/g, '$1$3')
  }

  cleaned = cleaned.replace(/[*~]+/g, '')

  return cleaned.replace(/\uE000(\d+)\uE000/g, (match, index: string) => {
    return urls[Number(index)] ?? match
  })
}

function getBodyPreview(body: string): string {
  const plainText = body
    .replace(/<!--[\s\S]*?-->/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*```.*$/gm, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s{0,3}([-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/gm, '')
    .replace(/`([^`]*)`/g, '$1')

  return decodeHtmlEntities(stripMarkdownEmphasis(plainText))
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 3)
    .join('\n')
}

function BlockGrid({
  category,
  searchQuery,
  onEditBlock,
  onAddBlock
}: BlockGridProps): React.JSX.Element {
  const [data, setData] = useState<{
    blocks: ContentBlock[]
    categories: Category[]
  } | null>(null)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [failedHeaderImages, setFailedHeaderImages] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false

    const loadBlocks = async (): Promise<void> => {
      try {
        const [nextBlocks, nextCategories] = await Promise.all([
          category === 'all' ? list() : listByCategory(category),
          listCategories()
        ])
        if (!cancelled) setData({ blocks: nextBlocks, categories: nextCategories })
      } catch (error) {
        console.error('[blockStore] Could not load blocks.', error)
        if (!cancelled) setData({ blocks: [], categories: [] })
      }
    }

    void loadBlocks()

    return () => {
      cancelled = true
    }
  }, [category])

  if (data === null) {
    return <div className="block-grid" aria-busy="true" />
  }

  const { blocks, categories } = data
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const hasSearch = normalizedQuery.length > 0
  const visibleBlocks = hasSearch
    ? blocks.filter(
        (block) =>
          block.title.toLowerCase().includes(normalizedQuery) ||
          block.body.toLowerCase().includes(normalizedQuery) ||
          block.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
      )
    : blocks

  if (hasSearch && visibleBlocks.length === 0) {
    return (
      <div className="block-grid-empty">
        <p className="block-grid-empty__text">No blocks match</p>
      </div>
    )
  }

  if (blocks.length === 0) {
    return (
      <div className="block-grid-empty">
        <p className="block-grid-empty__text">No blocks yet</p>
        <Button variant="secondary" onClick={onAddBlock}>
          Add block
        </Button>
      </div>
    )
  }

  const categoriesByKey = new Map(categories.map((item) => [item.key, item]))
  const monthGroups = groupBlocksByMonth(visibleBlocks)

  return (
    <div className="block-grid">
      {monthGroups.map((group) => (
        <Fragment key={group.key}>
          <h3 className="block-grid__month-header">{group.heading}</h3>
          {group.blocks.map((block) => {
            const categoryMeta = categoriesByKey.get(block.category)
            const categoryLabel = categoryMeta?.label ?? block.category
            const categoryAccent = categoryMeta?.accent ?? 'var(--text-muted)'
            const isSelected = selectedBlockId === block.id
            const preview = getBodyPreview(block.body)
            const description =
              typeof block.description === 'string' ? block.description.trim() : ''
            const headerImage =
              typeof block.headerImage === 'string' && block.headerImage.trim() !== ''
                ? block.headerImage
                : null
            const showHeaderImage =
              headerImage !== null && failedHeaderImages[block.id] !== headerImage
            const headerFade = resolveHeaderFade(block.headerFade)
            const showHeaderFade = showHeaderImage && headerFade.enabled
            const headerFadeStyle = showHeaderFade
              ? ({
                  '--anikit-header-fade-from': headerFade.from,
                  '--anikit-header-fade-to': headerFade.to,
                  '--anikit-header-fade-start': `${headerFade.start}%`,
                  '--anikit-header-fade-end': `${headerFade.end}%`
                } as CSSProperties)
              : undefined

            return (
              <button
                key={block.id}
                type="button"
                className={`block-card${isSelected ? ' block-card--selected' : ''}${
                  showHeaderImage ? ' block-card--with-header' : ''
                }`}
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedBlockId(block.id)
                  onEditBlock(block)
                }}
              >
                {showHeaderImage && headerImage !== null && (
                  <span
                    className={`block-card__header${
                      showHeaderFade ? ' block-card__header--fading' : ''
                    }`}
                    style={headerFadeStyle}
                    aria-hidden="true"
                  >
                    <img
                      className="block-card__header-image"
                      src={headerImage}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        setFailedHeaderImages((current) => ({
                          ...current,
                          [block.id]: headerImage
                        }))
                      }}
                    />
                  </span>
                )}

                <span className="block-card__meta">
                  <span className="block-card__category" style={{ color: categoryAccent }}>
                    <span className="block-card__category-dot" aria-hidden="true" />
                    {categoryLabel}
                  </span>
                  <time
                    className="block-card__date"
                    dateTime={block.createdDate ?? block.createdAt}
                  >
                    {formatBlockDisplayDate(block)}
                  </time>
                </span>

                <TagPills tags={block.tags} />
                <span className="block-card__title">{block.title}</span>
                <span className="block-card__preview">
                  {description || preview || 'No preview available.'}
                </span>
              </button>
            )
          })}
        </Fragment>
      ))}
    </div>
  )
}

export default BlockGrid
