import { useEffect, useState } from 'react'
import * as blockStore from '../store/blockStore'
import * as categoryStore from '../store/categoryStore'
import type { Category } from '../types/category'
import Button from './Button'
import './CategoriesView.css'

interface CategoriesViewProps {
  onCategoriesChanged: (removedKey?: string) => void
}

interface Notice {
  kind: 'success' | 'error'
  text: string
}

interface AccentOption {
  token: string
  label: string
}

type BusyAction = 'add' | 'rename' | 'delete' | 'accent' | null

const OTHER_CATEGORY_KEY = 'other'
const DEFAULT_ACCENT_TOKEN = '--category-other-accent'

const ACCENT_OPTIONS: readonly AccentOption[] = [
  { token: '--category-qotd-accent', label: 'QOTD' },
  { token: '--category-banger-accent', label: 'Banger' },
  { token: '--category-anime-review-accent', label: 'Anime Review' },
  { token: '--category-manga-review-accent', label: 'Manga Review' },
  { token: '--category-divider-accent', label: 'Divider' },
  { token: '--category-other-accent', label: 'Neutral' }
]

function accentValue(token: string): string {
  return `var(${token})`
}

function formatBlockCount(count: number): string {
  return `${count} ${count === 1 ? 'block' : 'blocks'}`
}

function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim()

  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase()

  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed)

  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase()
  }

  return null
}

function rgbChannelsToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((channel) => Math.min(255, Math.max(0, channel)).toString(16).padStart(2, '0'))
    .join('')}`
}

/** Resolves a CSS token reference / hex / named color to #rrggbb for <input type="color">. */
function resolveAccentHex(accent: string): string | null {
  const direct = normalizeHexColor(accent)

  if (direct !== null) return direct

  const trimmed = accent.trim()

  if (!trimmed) return null

  const probe = document.createElement('span')

  probe.style.display = 'none'
  probe.style.color = trimmed
  document.body.appendChild(probe)

  const computed = getComputedStyle(probe).color

  probe.remove()

  const match = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(computed)

  if (!match) return null

  return rgbChannelsToHex(Number(match[1]), Number(match[2]), Number(match[3]))
}

function getAccentInputValue(accent: string): string {
  return (
    resolveAccentHex(accent) ?? resolveAccentHex('var(--text-muted)') ?? rgbChannelsToHex(0, 0, 0)
  )
}

/** Accepts only the supported accent tokens or a normalized #rrggbb user color. */
function normalizeAccentInput(value: string): string | null {
  const trimmed = value.trim()
  const hex = normalizeHexColor(trimmed)

  if (hex !== null) return hex

  const match = /^var\(\s*(--[a-z0-9-]+)\s*\)$/i.exec(trimmed)

  if (!match) return null

  const tokenValue = accentValue(match[1].toLowerCase())

  return ACCENT_OPTIONS.some((option) => accentValue(option.token) === tokenValue)
    ? tokenValue
    : null
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : fallback
}

function hasDuplicateLabel(
  categories: Category[] | null,
  label: string,
  exceptKey?: string
): boolean {
  const normalized = label.trim().toLowerCase()

  return (categories ?? []).some(
    (category) => category.key !== exceptKey && category.label.trim().toLowerCase() === normalized
  )
}

async function loadCategoriesWithCounts(): Promise<{
  categories: Category[]
  counts: Record<string, number>
}> {
  const categories = await categoryStore.list()
  const entries = await Promise.all(
    categories.map(async (category) => {
      const blocks = await blockStore.listByCategory(category.key)

      return [category.key, blocks.length] as const
    })
  )

  return { categories, counts: Object.fromEntries(entries) }
}

function CategoriesView({ onCategoriesChanged }: CategoriesViewProps): React.JSX.Element {
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [blockCounts, setBlockCounts] = useState<Record<string, number>>({})
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [adding, setAdding] = useState(false)
  const [addLabel, setAddLabel] = useState('')
  const [addDescription, setAddDescription] = useState('')
  const [addAccent, setAddAccent] = useState(accentValue(DEFAULT_ACCENT_TOKEN))
  const [renamingKey, setRenamingKey] = useState<string | null>(null)
  const [renameLabel, setRenameLabel] = useState('')
  const [confirmingDeleteKey, setConfirmingDeleteKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async (): Promise<void> => {
      try {
        const next = await loadCategoriesWithCounts()

        if (cancelled) return

        setCategories(next.categories)
        setBlockCounts(next.counts)
      } catch (error) {
        console.error('[categories] Could not load categories.', error)

        if (cancelled) return

        setCategories([])
        setNotice({ kind: 'error', text: 'Could not load categories.' })
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [])

  const refreshFromStore = async (): Promise<void> => {
    const next = await loadCategoriesWithCounts()

    setCategories(next.categories)
    setBlockCounts(next.counts)
  }

  const handleOpenAdd = (): void => {
    if (busyAction !== null) return

    setNotice(null)
    setConfirmingDeleteKey(null)
    setRenamingKey(null)
    setAdding(true)
  }

  const handleCancelAdd = (): void => {
    if (busyAction !== null) return

    setAdding(false)
    setAddLabel('')
    setAddDescription('')
    setAddAccent(accentValue(DEFAULT_ACCENT_TOKEN))
    setNotice(null)
  }

  const handleAdd = async (): Promise<void> => {
    if (busyAction !== null) return

    const label = addLabel.trim()

    if (!label) {
      setNotice({ kind: 'error', text: 'Category label is required.' })
      return
    }

    if (hasDuplicateLabel(categories, label)) {
      setNotice({ kind: 'error', text: `A category named "${label}" already exists.` })
      return
    }

    const accent = normalizeAccentInput(addAccent)

    if (accent === null) {
      setNotice({ kind: 'error', text: 'The selected accent color is not valid.' })
      return
    }

    setNotice(null)
    setBusyAction('add')

    try {
      const created = await categoryStore.add({
        label,
        description: addDescription.trim(),
        accent
      })

      await refreshFromStore()
      onCategoriesChanged()
      setAdding(false)
      setAddLabel('')
      setAddDescription('')
      setAddAccent(accentValue(DEFAULT_ACCENT_TOKEN))
      setNotice({
        kind: 'success',
        text: `Added category "${created.label}" with key "${created.key}".`
      })
    } catch (error) {
      console.error('[categories] Could not add category.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not add category.') })
    } finally {
      setBusyAction(null)
    }
  }

  const startRename = (category: Category): void => {
    if (category.key === OTHER_CATEGORY_KEY || busyAction !== null) return

    setNotice(null)
    setAdding(false)
    setConfirmingDeleteKey(null)
    setRenamingKey(category.key)
    setRenameLabel(category.label)
  }

  const cancelRename = (): void => {
    if (busyAction !== null) return

    setRenamingKey(null)
    setRenameLabel('')
  }

  const handleRename = async (category: Category): Promise<void> => {
    if (busyAction !== null || category.key === OTHER_CATEGORY_KEY) return

    const label = renameLabel.trim()

    if (!label) {
      setNotice({ kind: 'error', text: 'Category label is required.' })
      return
    }

    if (hasDuplicateLabel(categories, label, category.key)) {
      setNotice({ kind: 'error', text: `A category named "${label}" already exists.` })
      return
    }

    if (label === category.label) {
      setRenamingKey(null)
      setRenameLabel('')
      return
    }

    setNotice(null)
    setBusyAction('rename')

    try {
      const updated = await categoryStore.rename(category.key, label)

      if (!updated) {
        setNotice({
          kind: 'error',
          text: `Could not rename "${category.label}". The category no longer exists.`
        })
        return
      }

      await refreshFromStore()
      onCategoriesChanged()
      setRenamingKey(null)
      setRenameLabel('')
      setNotice({
        kind: 'success',
        text: `Renamed "${category.label}" to "${updated.label}".`
      })
    } catch (error) {
      console.error('[categories] Could not rename category.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not rename category.') })
    } finally {
      setBusyAction(null)
    }
  }

  const startDelete = (category: Category): void => {
    if (category.key === OTHER_CATEGORY_KEY || busyAction !== null) return

    setNotice(null)
    setAdding(false)
    setRenamingKey(null)
    setConfirmingDeleteKey(category.key)
  }

  const handleDelete = async (category: Category): Promise<void> => {
    if (busyAction !== null) return

    if (category.key === OTHER_CATEGORY_KEY) {
      setNotice({ kind: 'error', text: 'The "other" category cannot be deleted.' })
      return
    }

    const movedCount = blockCounts[category.key] ?? 0

    setNotice(null)
    setBusyAction('delete')

    try {
      const removed = await categoryStore.remove(category.key)

      if (!removed) {
        setNotice({
          kind: 'error',
          text: `Could not delete "${category.label}". The category may no longer exist.`
        })
        return
      }

      setConfirmingDeleteKey(null)
      await refreshFromStore()
      onCategoriesChanged(category.key)
      setNotice({
        kind: 'success',
        text: `Deleted "${category.label}". ${formatBlockCount(movedCount)} moved to other.`
      })
    } catch (error) {
      console.error('[categories] Could not delete category.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not delete category.') })
    } finally {
      setBusyAction(null)
    }
  }

  const handleAccentChange = async (category: Category, accent: string): Promise<void> => {
    if (busyAction !== null || category.key === OTHER_CATEGORY_KEY) return

    const normalizedAccent = normalizeAccentInput(accent)

    if (normalizedAccent === null) {
      setNotice({ kind: 'error', text: 'The selected accent color is not valid.' })
      return
    }

    if (category.accent.trim() === normalizedAccent) return

    setNotice(null)
    setBusyAction('accent')

    try {
      const updated = await categoryStore.updateAccent(category.key, normalizedAccent)

      if (!updated) {
        setNotice({
          kind: 'error',
          text: `Could not update the accent for "${category.label}". The category no longer exists.`
        })
        return
      }

      await refreshFromStore()
      onCategoriesChanged()
      setNotice({
        kind: 'success',
        text: `Accent updated for "${category.label}".`
      })
    } catch (error) {
      console.error('[categories] Could not update accent.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not update accent.') })
    } finally {
      setBusyAction(null)
    }
  }

  const rowBusy = busyAction !== null

  return (
    <section className="categories-view" aria-labelledby="categories-title">
      <header className="categories-view__header">
        <div className="categories-view__heading-row">
          <div className="categories-view__heading">
            <h2 id="categories-title" className="categories-view__title">
              Categories
            </h2>
            <p className="categories-view__subtitle">
              Organize your Library with custom categories, descriptions, and accent colors.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={handleOpenAdd}
            disabled={rowBusy || categories === null}
          >
            Add category
          </Button>
        </div>

        {notice && (
          <p
            className={`categories-view__notice categories-view__notice--${notice.kind}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        )}
      </header>

      {adding && (
        <form
          className="categories-view__add-form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleAdd()
          }}
        >
          <div className="categories-view__form-heading">
            <h3 className="categories-view__form-title">Add category</h3>
            <p className="categories-view__form-subtitle">
              The key is generated from the label and stays stable after creation.
            </p>
          </div>

          <div className="categories-view__form-grid">
            <div className="categories-view__field">
              <label htmlFor="category-add-label" className="categories-view__field-label">
                Label
              </label>
              <input
                id="category-add-label"
                className="categories-view__input"
                type="text"
                value={addLabel}
                onChange={(event) => setAddLabel(event.target.value)}
                placeholder="e.g. Episode Notes"
                autoFocus
                disabled={busyAction === 'add'}
              />
            </div>

            <div className="categories-view__field">
              <label htmlFor="category-add-description" className="categories-view__field-label">
                Description (optional)
              </label>
              <input
                id="category-add-description"
                className="categories-view__input"
                type="text"
                value={addDescription}
                onChange={(event) => setAddDescription(event.target.value)}
                placeholder="What belongs in this category?"
                disabled={busyAction === 'add'}
              />
            </div>
          </div>

          <div
            className="categories-view__accent categories-view__accent--form"
            role="group"
            aria-label="Accent color for new category"
          >
            <span className="categories-view__accent-label">Accent</span>
            <div className="categories-view__swatches">
              {ACCENT_OPTIONS.map((option) => {
                const tokenValue = accentValue(option.token)
                const isActive = addAccent === tokenValue

                return (
                  <Button
                    key={option.token}
                    variant="ghost"
                    size="sm"
                    className={`categories-view__swatch-button${
                      isActive ? ' categories-view__swatch-button--active' : ''
                    }`}
                    style={{ backgroundColor: `var(${option.token})` }}
                    aria-label={`Use ${option.label} accent for new category`}
                    aria-pressed={isActive}
                    title={option.label}
                    disabled={busyAction === 'add'}
                    onClick={() => setAddAccent(tokenValue)}
                  >
                    <span className="categories-view__swatch-label" aria-hidden="true" />
                  </Button>
                )
              })}
            </div>
            <label className="categories-view__custom-color" htmlFor="category-add-color">
              <span>Custom</span>
              <input
                id="category-add-color"
                type="color"
                value={getAccentInputValue(addAccent)}
                aria-label="Custom accent color for new category"
                disabled={busyAction === 'add'}
                onChange={(event) => {
                  const hex = normalizeHexColor(event.target.value)

                  if (hex !== null) setAddAccent(hex)
                }}
              />
            </label>
          </div>

          <div className="categories-view__form-actions">
            <Button variant="ghost" onClick={handleCancelAdd} disabled={rowBusy}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleAdd()}
              loading={busyAction === 'add'}
              disabled={rowBusy && busyAction !== 'add'}
            >
              Save category
            </Button>
          </div>
        </form>
      )}

      {categories === null ? (
        <p className="categories-view__loading" role="status">
          Loading categories…
        </p>
      ) : categories.length === 0 ? (
        <div className="categories-view__empty">
          <p className="categories-view__empty-title">No categories yet</p>
          <p className="categories-view__empty-text">Use Add category to create the first one.</p>
        </div>
      ) : (
        <ul className="categories-view__list">
          {categories.map((category) => {
            const isOther = category.key === OTHER_CATEGORY_KEY
            const count = blockCounts[category.key] ?? 0
            const isRenaming = renamingKey === category.key
            const isConfirmingDelete = confirmingDeleteKey === category.key
            const accentHex = getAccentInputValue(category.accent)

            return (
              <li
                key={category.id}
                className="categories-view__row"
                data-category-key={category.key}
              >
                <div className="categories-view__row-top">
                  <span
                    className="categories-view__row-swatch"
                    style={{
                      backgroundColor: category.accent.trim() || accentValue(DEFAULT_ACCENT_TOKEN)
                    }}
                    aria-hidden="true"
                  />
                  <div className="categories-view__row-main">
                    <div className="categories-view__row-heading">
                      <h3 className="categories-view__row-label">{category.label}</h3>
                      <code className="categories-view__row-key">{category.key}</code>
                      <span className="categories-view__row-count">{formatBlockCount(count)}</span>
                      {isOther && <span className="categories-view__row-badge">Read-only</span>}
                    </div>
                    <p className="categories-view__row-description">
                      {category.description.trim() || 'No description.'}
                    </p>
                  </div>

                  {isOther ? (
                    <div className="categories-view__row-actions">
                      <span className="categories-view__readonly">
                        Built-in category — rename and delete are disabled
                      </span>
                    </div>
                  ) : (
                    !isRenaming && (
                      <div className="categories-view__row-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`Rename ${category.label}`}
                          onClick={() => startRename(category)}
                          disabled={rowBusy}
                        >
                          Rename
                        </Button>
                        {!isConfirmingDelete && (
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Delete ${category.label}`}
                            onClick={() => startDelete(category)}
                            disabled={rowBusy}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    )
                  )}
                </div>

                {!isOther && isRenaming && (
                  <div className="categories-view__rename">
                    <label
                      htmlFor={`category-rename-${category.id}`}
                      className="categories-view__field-label"
                    >
                      New label
                    </label>
                    <div className="categories-view__rename-row">
                      <input
                        id={`category-rename-${category.id}`}
                        className="categories-view__input"
                        type="text"
                        value={renameLabel}
                        aria-label={`New label for ${category.label}`}
                        autoFocus
                        disabled={busyAction !== null}
                        onChange={(event) => setRenameLabel(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            void handleRename(category)
                          } else if (event.key === 'Escape') {
                            cancelRename()
                          }
                        }}
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleRename(category)}
                        loading={busyAction === 'rename'}
                        disabled={rowBusy && busyAction !== 'rename'}
                      >
                        Save
                      </Button>
                      <Button variant="ghost" size="sm" onClick={cancelRename} disabled={rowBusy}>
                        Cancel
                      </Button>
                    </div>
                    <p className="categories-view__hint">
                      The key <code>{category.key}</code> stays the same. Only the label changes.
                    </p>
                  </div>
                )}

                {!isOther && isConfirmingDelete && (
                  <div
                    className="categories-view__confirm"
                    role="group"
                    aria-label={`Confirm delete ${category.label}`}
                  >
                    <p className="categories-view__confirm-text">
                      Delete &quot;{category.label}&quot;? {formatBlockCount(count)} will move to
                      other.
                    </p>
                    <div className="categories-view__confirm-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmingDeleteKey(null)}
                        disabled={rowBusy}
                      >
                        Keep
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleDelete(category)}
                        loading={busyAction === 'delete'}
                        disabled={rowBusy && busyAction !== 'delete'}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                )}

                {!isOther && (
                  <div
                    className="categories-view__accent"
                    role="group"
                    aria-label={`Accent color for ${category.label}`}
                  >
                    <span className="categories-view__accent-label">Accent</span>
                    <div className="categories-view__swatches">
                      {ACCENT_OPTIONS.map((option) => {
                        const tokenValue = accentValue(option.token)
                        const isActive = category.accent.trim() === tokenValue

                        return (
                          <Button
                            key={option.token}
                            variant="ghost"
                            size="sm"
                            className={`categories-view__swatch-button${
                              isActive ? ' categories-view__swatch-button--active' : ''
                            }`}
                            style={{ backgroundColor: `var(${option.token})` }}
                            aria-label={`Use ${option.label} accent for ${category.label}`}
                            aria-pressed={isActive}
                            title={option.label}
                            disabled={rowBusy}
                            onClick={() => void handleAccentChange(category, tokenValue)}
                          >
                            <span className="categories-view__swatch-label" aria-hidden="true" />
                          </Button>
                        )
                      })}
                    </div>
                    <label
                      className="categories-view__custom-color"
                      htmlFor={`category-accent-${category.id}`}
                    >
                      <span>Custom</span>
                      <input
                        id={`category-accent-${category.id}`}
                        type="color"
                        value={accentHex}
                        aria-label={`Custom accent color for ${category.label}`}
                        disabled={rowBusy}
                        onChange={(event) => void handleAccentChange(category, event.target.value)}
                      />
                    </label>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default CategoriesView
