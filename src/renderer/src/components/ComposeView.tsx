import { useEffect, useMemo, useState } from 'react'
import { list as listBlocks } from '../store/blockStore'
import { list as listCategories } from '../store/categoryStore'
import { resolve } from '../store/linkStore'
import type { ContentBlock } from '../types/block'
import type { Category } from '../types/category'
import { copyTextToClipboard } from '../utils/clipboard'
import Button from './Button'
import './ComposeView.css'

interface ComposeViewProps {
  onBack: () => void
}

interface ComposeNotice {
  kind: 'success' | 'error'
  text: string
}

interface PostResolution {
  rawText: string
  text: string
  failed: boolean
}

const BLOCK_PREVIEW_LENGTH = 96

function getBodyPreview(body: string): string {
  const compact = body.replace(/\s+/g, ' ').trim()

  if (compact === '') return 'Empty body'

  return compact.length > BLOCK_PREVIEW_LENGTH
    ? `${compact.slice(0, BLOCK_PREVIEW_LENGTH - 1)}…`
    : compact
}

function formatBlockCount(count: number): string {
  return `${count} ${count === 1 ? 'block' : 'blocks'}`
}

function formatCharacterCount(count: number): string {
  return `${count} ${count === 1 ? 'character' : 'characters'}`
}

function ComposeView({ onBack }: ComposeViewProps): React.JSX.Element {
  const [blocks, setBlocks] = useState<ContentBlock[] | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [resolution, setResolution] = useState<PostResolution | null>(null)
  const [copying, setCopying] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState<ComposeNotice | null>(null)

  useEffect(() => {
    let cancelled = false

    void Promise.all([listBlocks(), listCategories()])
      .then(([nextBlocks, nextCategories]) => {
        if (cancelled) return

        setBlocks(nextBlocks)
        setCategories(nextCategories)
      })
      .catch((error) => {
        if (cancelled) return

        console.error('[compose] Could not load blocks or categories.', error)
        setBlocks([])
        setNotice({ kind: 'error', text: 'Could not load blocks for composition.' })
      })

    return () => {
      cancelled = true
    }
  }, [])

  const categoryLabels = useMemo(
    () => new Map(categories.map((category) => [category.key, category.label])),
    [categories]
  )
  const selectedBlocks = useMemo(
    () =>
      selectedIds
        .map((id) => (blocks ?? []).find((block) => block.id === id))
        .filter((block): block is ContentBlock => block !== undefined),
    [blocks, selectedIds]
  )
  const rawText = useMemo(
    () =>
      selectedBlocks
        .map((block) => block.body)
        .filter((body) => body.trim() !== '')
        .join('\n\n'),
    [selectedBlocks]
  )

  useEffect(() => {
    let cancelled = false

    if (rawText === '') return

    void resolve(rawText)
      .then((nextText) => {
        if (cancelled) return

        setResolution({ rawText, text: nextText, failed: false })
      })
      .catch((error) => {
        if (cancelled) return

        console.error('[compose] Could not resolve post links.', error)
        setResolution({ rawText, text: '', failed: true })
        setNotice({ kind: 'error', text: 'Could not build post text.' })
      })

    return () => {
      cancelled = true
    }
  }, [rawText])

  const currentResolution =
    resolution !== null && resolution.rawText === rawText ? resolution : null
  const resolving = rawText !== '' && currentResolution === null
  const resolvedText =
    currentResolution !== null && !currentResolution.failed ? currentResolution.text : ''
  const selectedCount = selectedBlocks.length
  const busy = copying || exporting
  const hasOutput =
    selectedCount > 0 &&
    rawText !== '' &&
    !resolving &&
    currentResolution !== null &&
    !currentResolution.failed &&
    resolvedText !== ''
  const copyDisabled = !hasOutput || exporting
  const exportDisabled = !hasOutput || copying

  const toggleBlock = (blockId: string, checked: boolean): void => {
    setNotice(null)
    setSelectedIds((current) => {
      if (checked) return current.includes(blockId) ? current : [...current, blockId]

      return current.filter((id) => id !== blockId)
    })
  }

  const removeBlock = (blockId: string): void => {
    setNotice(null)
    setSelectedIds((current) => current.filter((id) => id !== blockId))
  }

  const moveBlock = (blockId: string, offset: -1 | 1): void => {
    setNotice(null)
    setSelectedIds((current) => {
      const index = current.indexOf(blockId)
      const target = index + offset

      if (index === -1 || target < 0 || target >= current.length) return current

      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const handleCopy = async (): Promise<void> => {
    if (!hasOutput || busy) return

    setNotice(null)
    setCopying(true)

    try {
      await copyTextToClipboard(resolvedText)
      setNotice({ kind: 'success', text: 'Post copied' })
    } catch (error) {
      console.error('[compose] Could not copy post.', error)
      setNotice({ kind: 'error', text: 'Copy failed: Could not copy the post to the clipboard.' })
    } finally {
      setCopying(false)
    }
  }

  const handleExport = async (): Promise<void> => {
    if (!hasOutput || busy) return

    setNotice(null)
    setExporting(true)

    try {
      const result = await window.api.exportPost(resolvedText)

      if (result.status === 'exported') {
        setNotice({ kind: 'success', text: 'Post exported' })
      } else if (result.status === 'error') {
        setNotice({ kind: 'error', text: `Export failed: ${result.message}` })
      }
    } catch (error) {
      console.error('[compose] Could not export post.', error)
      setNotice({ kind: 'error', text: 'Export failed: Please try again.' })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="compose-view" aria-labelledby="compose-title">
      <header className="compose-view__header">
        <div className="compose-view__heading-row">
          <div className="compose-view__heading">
            <h2 id="compose-title" className="compose-view__title">
              Compose
            </h2>
            <p className="compose-view__subtitle">
              Assemble blocks into one post and copy or export the combined text.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onBack} disabled={busy}>
            Back to Library
          </Button>
        </div>

        {notice && (
          <p
            className={`compose-view__notice compose-view__notice--${notice.kind}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        )}
      </header>

      <div className="compose-view__layout">
        <div className="compose-view__column">
          <section className="compose-view__panel" aria-labelledby="compose-blocks-title">
            <div className="compose-view__panel-header">
              <h3 id="compose-blocks-title" className="compose-view__panel-title">
                Blocks
              </h3>
              <span className="compose-view__meta">
                {blocks === null ? 'Loading…' : `${formatBlockCount(blocks.length)} available`}
              </span>
            </div>

            {blocks === null ? (
              <p className="compose-view__muted">Loading blocks…</p>
            ) : blocks.length === 0 ? (
              <p className="compose-view__muted">
                No blocks yet. Create blocks in the Library first.
              </p>
            ) : (
              <div className="compose-view__block-list">
                {blocks.map((block) => {
                  const isSelected = selectedIds.includes(block.id)

                  return (
                    <label
                      key={block.id}
                      className={`compose-view__block-choice${
                        isSelected ? ' compose-view__block-choice--selected' : ''
                      }`}
                    >
                      <input
                        className="compose-view__checkbox"
                        type="checkbox"
                        checked={isSelected}
                        onChange={(event) => toggleBlock(block.id, event.target.checked)}
                        disabled={busy}
                      />
                      <span className="compose-view__block-copy">
                        <span className="compose-view__block-title">{block.title}</span>
                        <span className="compose-view__block-meta">
                          <span className="compose-view__category">
                            {categoryLabels.get(block.category) ?? block.category}
                          </span>
                          <span className="compose-view__preview">
                            {getBodyPreview(block.body)}
                          </span>
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </section>

          <section className="compose-view__panel" aria-labelledby="compose-selected-title">
            <div className="compose-view__panel-header">
              <h3 id="compose-selected-title" className="compose-view__panel-title">
                Selected blocks
              </h3>
              <span className="compose-view__meta">{formatBlockCount(selectedCount)} selected</span>
            </div>

            {selectedCount === 0 ? (
              <p className="compose-view__muted">No blocks selected yet.</p>
            ) : (
              <ol className="compose-view__selected-list">
                {selectedBlocks.map((block, index) => (
                  <li key={block.id} className="compose-view__selected-item">
                    <span className="compose-view__order" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="compose-view__selected-copy">
                      <span className="compose-view__block-title">{block.title}</span>
                      <span className="compose-view__block-meta">
                        <span className="compose-view__category">
                          {categoryLabels.get(block.category) ?? block.category}
                        </span>
                        <span className="compose-view__preview">{getBodyPreview(block.body)}</span>
                      </span>
                      <div className="compose-view__selected-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Move ${block.title} up`}
                          onClick={() => moveBlock(block.id, -1)}
                          disabled={busy || index === 0}
                        >
                          Up
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Move ${block.title} down`}
                          onClick={() => moveBlock(block.id, 1)}
                          disabled={busy || index === selectedBlocks.length - 1}
                        >
                          Down
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${block.title} from post`}
                          onClick={() => removeBlock(block.id)}
                          disabled={busy}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <section
          className="compose-view__panel compose-view__panel--output"
          aria-labelledby="compose-combined-title"
        >
          <div className="compose-view__panel-header">
            <h3 id="compose-combined-title" className="compose-view__panel-title">
              Combined post
            </h3>
            <span className="compose-view__meta">
              {formatBlockCount(selectedCount)} · {formatCharacterCount(resolvedText.length)}
            </span>
          </div>
          <p className="compose-view__hint">
            Non-empty bodies are joined with one blank line; empty bodies are skipped. Link
            placeholders are resolved, and unknown placeholders stay as written.
          </p>

          {selectedCount === 0 ? (
            <div className="compose-view__empty" role="status">
              <p className="compose-view__empty-title">No blocks selected</p>
              <p className="compose-view__empty-text">
                Choose blocks from the list to assemble a post.
              </p>
            </div>
          ) : resolving ? (
            <div className="compose-view__empty" role="status">
              <p className="compose-view__empty-text">Resolving links…</p>
            </div>
          ) : resolvedText === '' ? (
            <div className="compose-view__empty" role="status">
              <p className="compose-view__empty-title">Nothing to assemble</p>
              <p className="compose-view__empty-text">
                The selected blocks have no body text to combine.
              </p>
            </div>
          ) : (
            <pre className="compose-view__combined" aria-label="Combined post preview">
              {resolvedText}
            </pre>
          )}

          <div className="compose-view__actions">
            <Button
              variant="secondary"
              onClick={() => void handleCopy()}
              loading={copying}
              disabled={copyDisabled || busy}
            >
              Copy post
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleExport()}
              loading={exporting}
              disabled={exportDisabled || busy}
            >
              Export post
            </Button>
          </div>
        </section>
      </div>
    </section>
  )
}

export default ComposeView
