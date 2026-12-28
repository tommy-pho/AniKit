import { useEffect, useRef, useState } from 'react'
import { create, remove, update } from '../store/blockStore'
import { list as listCategories } from '../store/categoryStore'
import { resolve } from '../store/linkStore'
import type { ContentBlock } from '../types/block'
import type { Category } from '../types/category'
import Button from './Button'
import './BlockEditor.css'

interface BlockEditorProps {
  block: ContentBlock | null
  defaultCategory: string
  onClose: () => void
  onChanged: () => void
}

interface BlockDraft {
  title: string
  category: string
  body: string
  tagsText: string
}

type BusyAction = 'save' | 'duplicate' | 'delete' | null

function parseTags(tagsText: string): string[] {
  return tagsText
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

function BlockEditor({
  block,
  defaultCategory,
  onClose,
  onChanged
}: BlockEditorProps): React.JSX.Element {
  const [draft, setDraft] = useState<BlockDraft>(() => ({
    title: block?.title ?? '',
    category: block?.category ?? defaultCategory,
    body: block?.body ?? '',
    tagsText: block?.tags.join(', ') ?? ''
  }))
  const [categories, setCategories] = useState<Category[]>([])
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadCategories = async (): Promise<void> => {
      try {
        const nextCategories = await listCategories()
        if (!cancelled) setCategories(nextCategories)
      } catch (loadError) {
        console.error('[categoryStore] Could not load categories.', loadError)
        if (!cancelled) setError('Could not load categories.')
      }
    }

    void loadCategories()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const updateField = (field: keyof BlockDraft, value: string): void => {
    setDraft((current) => ({ ...current, [field]: value }))
    if (field === 'body') setCopied(false)
  }

  const handleSave = async (): Promise<void> => {
    if (busyAction !== null) return

    setError(null)
    setBusyAction('save')

    try {
      const input = {
        title: draft.title,
        category: draft.category,
        body: draft.body,
        tags: parseTags(draft.tagsText)
      }

      if (block) {
        const saved = await update(block.id, input)

        if (!saved) {
          setError('This block no longer exists.')
          setBusyAction(null)
          return
        }
      } else {
        await create(input)
      }

      onChanged()
      onClose()
    } catch (saveError) {
      console.error('[blockStore] Could not save block.', saveError)
      setError('Could not save block.')
      setBusyAction(null)
    }
  }

  const handleDuplicate = async (): Promise<void> => {
    if (!block || busyAction !== null) return

    setError(null)
    setBusyAction('duplicate')

    try {
      await create({
        title: `${draft.title} (copy)`,
        category: draft.category,
        body: draft.body,
        tags: parseTags(draft.tagsText)
      })
      onChanged()
      onClose()
    } catch (duplicateError) {
      console.error('[blockStore] Could not duplicate block.', duplicateError)
      setError('Could not duplicate block.')
      setBusyAction(null)
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!block || busyAction !== null) return

    setError(null)
    setBusyAction('delete')

    try {
      await remove(block.id)
      onChanged()
      onClose()
    } catch (deleteError) {
      console.error('[blockStore] Could not delete block.', deleteError)
      setError('Could not delete block.')
      setBusyAction(null)
    }
  }

  const handleCopy = async (): Promise<void> => {
    if (busyAction !== null) return

    setError(null)

    try {
      const resolvedBody = await resolve(draft.body)
      await navigator.clipboard.writeText(resolvedBody)
      setCopied(true)

      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch (copyError) {
      console.error('[blockEditor] Could not copy block body.', copyError)
      setError('Could not copy to clipboard.')
    }
  }

  const hasDraftCategory = categories.some((category) => category.key === draft.category)

  return (
    <div className="block-editor-overlay">
      <section
        className="block-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-editor-title"
      >
        <h2 id="block-editor-title" className="block-editor__title">
          {block ? 'Edit block' : 'New block'}
        </h2>

        <form
          className="block-editor__form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSave()
          }}
        >
          <div className="block-editor__field">
            <label htmlFor="block-editor-title-input" className="block-editor__label">
              Title
            </label>
            <input
              id="block-editor-title-input"
              className="block-editor__control"
              type="text"
              value={draft.title}
              onChange={(event) => updateField('title', event.target.value)}
              placeholder="Short label"
              autoFocus
            />
          </div>

          <div className="block-editor__field">
            <label htmlFor="block-editor-category" className="block-editor__label">
              Category
            </label>
            <select
              id="block-editor-category"
              className="block-editor__control"
              value={draft.category}
              onChange={(event) => updateField('category', event.target.value)}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.key}>
                  {category.label}
                </option>
              ))}
              {!hasDraftCategory && draft.category && (
                <option value={draft.category}>{draft.category}</option>
              )}
            </select>
          </div>

          <div className="block-editor__field">
            <label htmlFor="block-editor-body" className="block-editor__label">
              Body
            </label>
            <textarea
              id="block-editor-body"
              className="block-editor__control block-editor__body"
              value={draft.body}
              onChange={(event) => updateField('body', event.target.value)}
              placeholder="Raw text or markup"
              spellCheck={false}
            />
          </div>

          <div className="block-editor__field">
            <label htmlFor="block-editor-tags" className="block-editor__label">
              Tags
            </label>
            <input
              id="block-editor-tags"
              className="block-editor__control"
              type="text"
              value={draft.tagsText}
              onChange={(event) => updateField('tagsText', event.target.value)}
              placeholder="Comma-separated, e.g. anime, review"
            />
          </div>

          <div className="block-editor__toolbar">
            <div className="block-editor__toolbar-group">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopy()}
                disabled={busyAction !== null}
              >
                Copy
              </Button>
              {block && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleDuplicate()}
                  loading={busyAction === 'duplicate'}
                  disabled={busyAction !== null && busyAction !== 'duplicate'}
                >
                  Duplicate
                </Button>
              )}
              {block && !confirmingDelete && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={busyAction !== null}
                >
                  Delete
                </Button>
              )}
            </div>
            {copied && (
              <span className="block-editor__status" role="status">
                Copied
              </span>
            )}
          </div>

          {block && confirmingDelete && (
            <div className="block-editor__confirm" role="group" aria-label="Confirm delete">
              <p className="block-editor__confirm-text">Delete this block?</p>
              <div className="block-editor__confirm-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={busyAction !== null}
                >
                  Keep
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleDelete()}
                  loading={busyAction === 'delete'}
                  disabled={busyAction !== null && busyAction !== 'delete'}
                >
                  Delete
                </Button>
              </div>
            </div>
          )}

          {error && (
            <p className="block-editor__error" role="alert">
              {error}
            </p>
          )}

          <div className="block-editor__footer">
            <Button variant="ghost" onClick={onClose} disabled={busyAction !== null}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleSave()}
              loading={busyAction === 'save'}
              disabled={busyAction !== null && busyAction !== 'save'}
            >
              Save
            </Button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default BlockEditor
