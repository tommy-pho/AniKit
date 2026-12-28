import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  EMOJI_CATEGORIES,
  EMOJI_ENTRIES,
  type EmojiCategory,
  type EmojiEntry
} from '../emoji/emojiData'
import { loadRecentEmojis, rememberRecentEmoji } from '../emoji/recentEmojis'
import Button from './Button'
import './EmojiPicker.css'

interface EmojiPickerProps {
  disabled?: boolean
  onInsert: (emoji: string) => void
}

interface EmojiGridProps {
  entries: EmojiEntry[]
  label: string
  section: 'recent' | 'results'
  onSelect: (emoji: string) => void
}

const EMOJI_BY_CHARACTER = new Map(EMOJI_ENTRIES.map((entry) => [entry.emoji, entry]))
const DEFAULT_CATEGORY = EMOJI_CATEGORIES[0]
const MAX_POPOVER_HEIGHT = 416
const POPOVER_EDGE_GAP = 12
const POPOVER_TRIGGER_GAP = 8

interface PickerLayout {
  horizontalAlign: 'left' | 'right'
  verticalAlign: 'above' | 'below'
  maxHeight: number
}

function EmojiGrid({ entries, label, section, onSelect }: EmojiGridProps): React.JSX.Element {
  return (
    <div
      className="emoji-picker__grid"
      data-emoji-section={section}
      role="group"
      aria-label={label}
    >
      {entries.map((entry) => (
        <Button
          key={entry.emoji}
          variant="ghost"
          size="sm"
          className="emoji-picker__item"
          aria-label={`Insert ${entry.name} ${entry.emoji}`}
          title={`${entry.name} ${entry.emoji}`}
          onClick={() => onSelect(entry.emoji)}
        >
          <span aria-hidden="true">{entry.emoji}</span>
        </Button>
      ))}
    </div>
  )
}

function EmojiPicker({ disabled = false, onInsert }: EmojiPickerProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<EmojiCategory>(DEFAULT_CATEGORY)
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis())
  const [layout, setLayout] = useState<PickerLayout>({
    horizontalAlign: 'right',
    verticalAlign: 'below',
    maxHeight: MAX_POPOVER_HEIGHT
  })
  const rootRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const popoverId = useId()
  const searchId = useId()
  const categoryHeadingId = useId()
  const recentHeadingId = useId()

  useEffect(() => {
    if (!isOpen) return

    const handleOutsideMouseDown = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return

      setIsOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return

      event.preventDefault()
      setIsOpen(false)
      rootRef.current?.querySelector<HTMLButtonElement>('.emoji-picker__trigger')?.focus()
    }

    document.addEventListener('mousedown', handleOutsideMouseDown, true)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return

    searchInputRef.current?.focus({ preventScroll: true })
  }, [isOpen])

  useLayoutEffect(() => {
    if (!isOpen) return

    const root = rootRef.current
    const popover = popoverRef.current
    const editor = root?.closest('.block-editor')

    if (!root || !popover || !editor) return

    const updateAlignment = (): void => {
      const triggerRect = root.getBoundingClientRect()
      const editorRect = editor.getBoundingClientRect()
      const popoverWidth = popover.getBoundingClientRect().width
      const leftBoundary = Math.max(editorRect.left, 0) + POPOVER_EDGE_GAP
      const rightBoundary = Math.min(editorRect.right, window.innerWidth) - POPOVER_EDGE_GAP
      const topBoundary = Math.max(editorRect.top, 0) + POPOVER_EDGE_GAP
      const bottomBoundary = Math.min(editorRect.bottom, window.innerHeight) - POPOVER_EDGE_GAP
      const fitsOnLeft = triggerRect.left + popoverWidth <= rightBoundary
      const fitsOnRight = triggerRect.right - popoverWidth >= leftBoundary
      const triggerCenter = triggerRect.left + triggerRect.width / 2
      const editorCenter = editorRect.left + editorRect.width / 2
      const spaceBelow = bottomBoundary - triggerRect.bottom - POPOVER_TRIGGER_GAP
      const spaceAbove = triggerRect.top - topBoundary - POPOVER_TRIGGER_GAP
      const verticalAlign = spaceBelow >= spaceAbove ? 'below' : 'above'
      const availableSpace = verticalAlign === 'below' ? spaceBelow : spaceAbove
      const maxHeight = Math.max(120, Math.min(MAX_POPOVER_HEIGHT, Math.floor(availableSpace)))
      let horizontalAlign: 'left' | 'right'

      if (fitsOnLeft && fitsOnRight) {
        horizontalAlign = triggerCenter > editorCenter ? 'right' : 'left'
      } else if (fitsOnRight) {
        horizontalAlign = 'right'
      } else {
        horizontalAlign = 'left'
      }

      setLayout({ horizontalAlign, verticalAlign, maxHeight })

      if (editor.scrollLeft !== 0) editor.scrollLeft = 0
    }

    updateAlignment()
    const resizeObserver = new ResizeObserver(updateAlignment)
    resizeObserver.observe(editor)
    window.addEventListener('resize', updateAlignment)
    editor.addEventListener('scroll', updateAlignment, { passive: true })

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateAlignment)
      editor.removeEventListener('scroll', updateAlignment)
    }
  }, [isOpen])

  const normalizedQuery = query.trim().toLowerCase()
  const isSearching = normalizedQuery !== ''

  const recentEntries = useMemo(
    () =>
      recentEmojis
        .map((emoji) => EMOJI_BY_CHARACTER.get(emoji))
        .filter((entry): entry is EmojiEntry => entry !== undefined),
    [recentEmojis]
  )

  const searchEntries = useMemo(() => {
    if (!isSearching) return []

    const queryTerms = normalizedQuery.split(/\s+/)

    return EMOJI_ENTRIES.filter((entry) => {
      const tokens = `${entry.name} ${entry.keywords.join(' ')}`
        .toLowerCase()
        .split(/[\s-]+/)
        .filter(Boolean)

      return queryTerms.every((term) => tokens.some((token) => token.startsWith(term)))
    })
  }, [isSearching, normalizedQuery])

  const categoryEntries = useMemo(
    () => EMOJI_ENTRIES.filter((entry) => entry.category === activeCategory),
    [activeCategory]
  )

  const visibleEntries = isSearching ? searchEntries : categoryEntries
  const heading = isSearching ? 'Search results' : activeCategory

  const handleToggle = (): void => {
    if (isOpen) {
      setIsOpen(false)
      return
    }

    setRecentEmojis(loadRecentEmojis())
    setQuery('')
    setIsOpen(true)
  }

  const handleCategoryClick = (category: EmojiCategory): void => {
    setActiveCategory(category)
    setQuery('')
  }

  const handleSelect = (emoji: string): void => {
    setRecentEmojis(rememberRecentEmoji(emoji))
    setIsOpen(false)
    onInsert(emoji)
  }

  return (
    <div
      ref={rootRef}
      className="emoji-picker"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen) return

        event.preventDefault()
        event.stopPropagation()
        setIsOpen(false)
        rootRef.current?.querySelector<HTMLButtonElement>('.emoji-picker__trigger')?.focus()
      }}
    >
      <Button
        variant="secondary"
        size="sm"
        className="emoji-picker__trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        disabled={disabled}
        onClick={handleToggle}
      >
        Emoji
      </Button>

      {isOpen && (
        <div
          ref={popoverRef}
          id={popoverId}
          className="emoji-picker__popover"
          data-align={layout.horizontalAlign}
          data-vertical={layout.verticalAlign}
          style={{ maxHeight: `${layout.maxHeight}px` }}
          role="dialog"
          aria-label="Emoji picker"
        >
          <label className="emoji-picker__search-label" htmlFor={searchId}>
            Search emojis
          </label>
          <input
            ref={searchInputRef}
            id={searchId}
            className="emoji-picker__search"
            type="search"
            value={query}
            placeholder="Search name or keyword"
            onChange={(event) => setQuery(event.target.value)}
          />

          <div className="emoji-picker__categories" role="group" aria-label="Emoji categories">
            {EMOJI_CATEGORIES.map((category) => {
              const isActive = !isSearching && activeCategory === category

              return (
                <Button
                  key={category}
                  variant={isActive ? 'primary' : 'ghost'}
                  size="sm"
                  className="emoji-picker__category"
                  aria-pressed={isActive}
                  onClick={() => handleCategoryClick(category)}
                >
                  {category}
                </Button>
              )
            })}
          </div>

          <div className="emoji-picker__content">
            {recentEntries.length > 0 && (
              <section className="emoji-picker__section" aria-labelledby={recentHeadingId}>
                <h3 id={recentHeadingId} className="emoji-picker__section-title">
                  Recently used
                </h3>
                <EmojiGrid
                  entries={recentEntries}
                  label="Recently used emojis"
                  section="recent"
                  onSelect={handleSelect}
                />
              </section>
            )}

            <section className="emoji-picker__section" aria-labelledby={categoryHeadingId}>
              <h3 id={categoryHeadingId} className="emoji-picker__section-title">
                {heading}
              </h3>
              {visibleEntries.length > 0 ? (
                <EmojiGrid
                  entries={visibleEntries}
                  label={isSearching ? 'Emoji search results' : `${activeCategory} emojis`}
                  section="results"
                  onSelect={handleSelect}
                />
              ) : (
                <p className="emoji-picker__empty" role="status">
                  No emojis found.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

export default EmojiPicker
