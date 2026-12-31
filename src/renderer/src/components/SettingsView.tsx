import { useEffect, useState } from 'react'
import * as blockStore from '../store/blockStore'
import * as linkStore from '../store/linkStore'
import type { Link } from '../types/link'
import {
  clearEditorToolbarHoverColor,
  getEditorToolbarHoverColorInputValue,
  loadEditorToolbarHoverColor,
  saveEditorToolbarHoverColor
} from '../utils/editorToolbarPreferences'
import {
  DEFAULT_HOME_DISPLAY_NAME,
  loadHomeDisplayName,
  saveHomeDisplayName
} from '../utils/homePreferences'
import { getLinkUsage, type LinkUsageKind } from '../utils/linkMarkup'
import {
  clearSpoilerPreviewColors,
  getSpoilerPreviewColorInputValue,
  hasCustomSpoilerPreviewColors,
  saveSpoilerPreviewColor,
  type SpoilerPreviewColorSetting
} from '../utils/spoilerPreviewPreferences'
import { APPEARANCE_PREFERENCES_EVENT } from '../utils/themePreferences'
import AppearanceSettings from './AppearanceSettings'
import AvatarSettings from './AvatarSettings'
import Button from './Button'
import ColorPicker from './ColorPicker'
import LyricsGatewaySettings from './LyricsGatewaySettings'
import ProfileLayoutSettings from './ProfileLayoutSettings'
import TagsSettings from './TagsSettings'
import './SettingsView.css'

interface Notice {
  kind: 'success' | 'error'
  text: string
}

type BusyAction = 'add' | 'edit' | 'delete' | null

interface LinkUsageSummary {
  blocks: number
  placeholderBlocks: number
  kinds: LinkUsageKind[]
}

const LINK_USAGE_ORDER: LinkUsageKind[] = ['image-link', 'text-link', 'bare-placeholder']
const LINK_USAGE_LABELS: Record<LinkUsageKind, string> = {
  'image-link': 'Image link',
  'text-link': 'Text link',
  'bare-placeholder': 'Bare placeholder'
}

function formatBlockCount(count: number): string {
  return `${count} ${count === 1 ? 'block' : 'blocks'}`
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : fallback
}

/** URLs in the link registry must be absolute http(s) URLs. */
function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim()

  if (!trimmed) return false

  try {
    const url = new URL(trimmed)

    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
  } catch {
    return false
  }
}

function getDeleteConfirmation(link: Link, usage: LinkUsageSummary): string {
  const placeholder = `{{link:${link.name}}}`

  if (usage.blocks === 0) {
    return `Delete link "${link.name}"? 0 blocks reference this link. No placeholders will be affected.`
  }

  const referenceSubject =
    usage.blocks === 1 ? '1 block references' : `${usage.blocks} blocks reference`

  if (usage.placeholderBlocks === 0) {
    return `Delete link "${link.name}"? ${referenceSubject} this link. No ${placeholder} placeholders will be affected; literal links in block bodies stay unchanged.`
  }

  const placeholderSubject =
    usage.placeholderBlocks === 1 ? '1 block uses' : `${usage.placeholderBlocks} blocks use`
  const placeholderNoun = usage.placeholderBlocks === 1 ? 'placeholder that' : 'placeholders that'

  return `Delete link "${link.name}"? ${referenceSubject} this link. ${placeholderSubject} ${placeholder} ${placeholderNoun} will no longer resolve; literal links stay unchanged.`
}

function getDeletedNotice(linkName: string, placeholderBlocks: number): string {
  if (placeholderBlocks === 0) return `Deleted link "${linkName}".`

  return placeholderBlocks === 1
    ? `Deleted link "${linkName}". 1 block keeps an unresolved placeholder.`
    : `Deleted link "${linkName}". ${placeholderBlocks} blocks keep unresolved placeholders.`
}

async function loadRegistry(): Promise<{
  links: Link[]
  usage: Record<string, LinkUsageSummary>
}> {
  const [links, blocks] = await Promise.all([linkStore.list(), blockStore.list()])
  const usage: Record<string, LinkUsageSummary> = {}

  for (const link of links) {
    const summary: LinkUsageSummary = { blocks: 0, placeholderBlocks: 0, kinds: [] }
    const kinds = new Set<LinkUsageKind>()

    for (const block of blocks) {
      const blockUsage = getLinkUsage(block.body, link)

      if (blockUsage.usesLink) summary.blocks += 1
      if (blockUsage.usesPlaceholder) summary.placeholderBlocks += 1

      for (const kind of blockUsage.kinds) kinds.add(kind)
    }

    summary.kinds = LINK_USAGE_ORDER.filter((kind) => kinds.has(kind))
    usage[link.name] = summary
  }

  return { links, usage }
}

function SettingsView(): React.JSX.Element {
  const [links, setLinks] = useState<Link[] | null>(null)
  const [usage, setUsage] = useState<Record<string, LinkUsageSummary>>({})
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [adding, setAdding] = useState(false)
  const [addName, setAddName] = useState('')
  const [addUrl, setAddUrl] = useState('')
  const [addDisplayText, setAddDisplayText] = useState('')
  const [editingName, setEditingName] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editUrl, setEditUrl] = useState('')
  const [editDisplayText, setEditDisplayText] = useState('')
  const [confirmingDeleteName, setConfirmingDeleteName] = useState<string | null>(null)
  const [toolbarHoverColor, setToolbarHoverColor] = useState(() =>
    getEditorToolbarHoverColorInputValue()
  )
  const [toolbarHoverCustom, setToolbarHoverCustom] = useState(
    () => loadEditorToolbarHoverColor() !== null
  )
  const [spoilerBackground, setSpoilerBackground] = useState(() =>
    getSpoilerPreviewColorInputValue('background')
  )
  const [spoilerTextColor, setSpoilerTextColor] = useState(() =>
    getSpoilerPreviewColorInputValue('textColor')
  )
  const [spoilerColorsCustom, setSpoilerColorsCustom] = useState(() =>
    hasCustomSpoilerPreviewColors()
  )
  const [homeDisplayName, setHomeDisplayName] = useState(() => loadHomeDisplayName())

  useEffect(() => {
    let cancelled = false

    const load = async (): Promise<void> => {
      try {
        const next = await loadRegistry()

        if (cancelled) return

        setLinks(next.links)
        setUsage(next.usage)
      } catch (error) {
        console.error('[settings] Could not load links.', error)

        if (cancelled) return

        setLinks([])
        setNotice({ kind: 'error', text: 'Could not load links.' })
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const syncThemeColor = (): void => {
      setToolbarHoverColor(getEditorToolbarHoverColorInputValue())
    }

    window.addEventListener(APPEARANCE_PREFERENCES_EVENT, syncThemeColor)

    return () => {
      window.removeEventListener(APPEARANCE_PREFERENCES_EVENT, syncThemeColor)
    }
  }, [])

  const refreshFromStore = async (): Promise<void> => {
    const next = await loadRegistry()

    setLinks(next.links)
    setUsage(next.usage)
  }

  const handleToolbarHoverColorChange = (value: string): void => {
    const saved = saveEditorToolbarHoverColor(value)

    if (saved === null) return

    setToolbarHoverColor(saved)
    setToolbarHoverCustom(true)
  }

  const handleToolbarHoverColorReset = (): void => {
    clearEditorToolbarHoverColor()
    setToolbarHoverColor(getEditorToolbarHoverColorInputValue())
    setToolbarHoverCustom(false)
  }

  const handleSpoilerColorChange = (setting: SpoilerPreviewColorSetting, value: string): void => {
    const saved = saveSpoilerPreviewColor(setting, value)

    if (saved === null) return

    if (setting === 'background') {
      setSpoilerBackground(saved)
    } else {
      setSpoilerTextColor(saved)
    }

    setSpoilerColorsCustom(true)
  }

  const handleSpoilerColorsReset = (): void => {
    clearSpoilerPreviewColors()
    setSpoilerBackground(getSpoilerPreviewColorInputValue('background'))
    setSpoilerTextColor(getSpoilerPreviewColorInputValue('textColor'))
    setSpoilerColorsCustom(false)
  }

  const handleHomeDisplayNameChange = (value: string): void => {
    setHomeDisplayName(saveHomeDisplayName(value))
  }

  const handleOpenAdd = (): void => {
    if (busyAction !== null) return

    setNotice(null)
    setEditingName(null)
    setConfirmingDeleteName(null)

    if (!adding) {
      setAddName('')
      setAddUrl('')
      setAddDisplayText('')
      setAdding(true)
    }
  }

  const handleCancelAdd = (): void => {
    if (busyAction !== null) return

    setAdding(false)
    setAddName('')
    setAddUrl('')
    setAddDisplayText('')
    setNotice(null)
  }

  const handleAdd = async (): Promise<void> => {
    if (busyAction !== null) return

    const url = addUrl.trim()

    if (!url) {
      setNotice({ kind: 'error', text: 'Link URL is required.' })
      return
    }

    if (!isValidHttpUrl(url)) {
      setNotice({ kind: 'error', text: 'Enter a valid http(s) URL.' })
      return
    }

    // Name normalization, emptiness and duplicate checks are intentionally left to linkStore.
    setNotice(null)
    setBusyAction('add')

    try {
      const created = await linkStore.create({
        name: addName,
        url,
        displayText: addDisplayText.trim() || undefined
      })

      await refreshFromStore()
      setAdding(false)
      setAddName('')
      setAddUrl('')
      setAddDisplayText('')
      setNotice({ kind: 'success', text: `Added link with slug "${created.name}".` })
    } catch (error) {
      console.error('[settings] Could not add link.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not add link.') })
    } finally {
      setBusyAction(null)
    }
  }

  const startEdit = (link: Link): void => {
    if (busyAction !== null) return

    setNotice(null)
    setAdding(false)
    setConfirmingDeleteName(null)
    setEditingName(link.name)
    setEditName(link.name)
    setEditUrl(link.url)
    setEditDisplayText(link.displayText ?? '')
  }

  const cancelEdit = (): void => {
    if (busyAction !== null) return

    setEditingName(null)
    setEditName('')
    setEditUrl('')
    setEditDisplayText('')
    setNotice(null)
  }

  const handleEdit = async (link: Link): Promise<void> => {
    if (busyAction !== null) return

    const url = editUrl.trim()

    if (!url) {
      setNotice({ kind: 'error', text: 'Link URL is required.' })
      return
    }

    if (!isValidHttpUrl(url)) {
      setNotice({ kind: 'error', text: 'Enter a valid http(s) URL.' })
      return
    }

    // linkStore.update handles slug normalization and duplicate-name errors.
    setNotice(null)
    setBusyAction('edit')

    try {
      const updated = await linkStore.update(link.name, {
        name: editName,
        url,
        displayText: editDisplayText.trim() || undefined
      })

      if (!updated) {
        setNotice({
          kind: 'error',
          text: `Could not update link "${link.name}". The link no longer exists.`
        })
        return
      }

      await refreshFromStore()
      setEditingName(null)
      setEditName('')
      setEditUrl('')
      setEditDisplayText('')
      setNotice({ kind: 'success', text: `Updated link with slug "${updated.name}".` })
    } catch (error) {
      console.error('[settings] Could not update link.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not update link.') })
    } finally {
      setBusyAction(null)
    }
  }

  const startDelete = (link: Link): void => {
    if (busyAction !== null) return

    setNotice(null)
    setAdding(false)
    setEditingName(null)
    setConfirmingDeleteName(link.name)
  }

  const cancelDelete = (): void => {
    if (busyAction !== null) return

    setConfirmingDeleteName(null)
  }

  const handleDelete = async (link: Link): Promise<void> => {
    if (busyAction !== null) return

    const placeholderBlocks = usage[link.name]?.placeholderBlocks ?? 0

    setNotice(null)
    setBusyAction('delete')

    try {
      const removed = await linkStore.remove(link.name)

      if (!removed) {
        setNotice({
          kind: 'error',
          text: `Could not delete link "${link.name}". The link may no longer exist.`
        })
        return
      }

      setConfirmingDeleteName(null)
      await refreshFromStore()
      setNotice({ kind: 'success', text: getDeletedNotice(link.name, placeholderBlocks) })
    } catch (error) {
      console.error('[settings] Could not delete link.', error)
      setNotice({ kind: 'error', text: getErrorMessage(error, 'Could not delete link.') })
    } finally {
      setBusyAction(null)
    }
  }

  const rowBusy = busyAction !== null

  return (
    <section className="settings-view" aria-labelledby="settings-title">
      <header className="settings-view__header">
        <h2 id="settings-title" className="settings-view__title">
          Settings
        </h2>
        <p className="settings-view__subtitle">
          Manage the profile picture, appearance, Profile Layouts border colors, Lyrics translation,
          link registry, and editor preferences.
        </p>
      </header>

      {notice && (
        <p
          className={`settings-view__notice settings-view__notice--${notice.kind}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}

      <AppearanceSettings />
      <AvatarSettings />
      <ProfileLayoutSettings />
      <LyricsGatewaySettings />

      <section className="settings-view__panel" aria-labelledby="links-title">
        <div className="settings-view__panel-header">
          <div className="settings-view__panel-heading">
            <h3 id="links-title" className="settings-view__panel-title">
              Links
            </h3>
            <p className="settings-view__panel-description">
              Reference a link with <code>{'{{link:name}}'}</code>, or with a Markdown link or HTML
              image anchor using its URL. Standalone placeholders resolve to{' '}
              <code>[display](url)</code> when display text is set, otherwise to the bare URL. Links
              resolve when you copy a block or Compose post.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenAdd}
            disabled={rowBusy || links === null}
          >
            Add link
          </Button>
        </div>

        {adding && (
          <form
            className="settings-view__form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void handleAdd()
            }}
          >
            <div className="settings-view__form-heading">
              <h4 className="settings-view__form-title">Add link</h4>
              <p className="settings-view__form-subtitle">
                Names are normalized to a slug when saved (for example, “My Discord” becomes
                “my-discord”).
              </p>
            </div>

            <div className="settings-view__form-grid">
              <div className="settings-view__field">
                <label htmlFor="link-add-name" className="settings-view__field-label">
                  Name
                </label>
                <input
                  id="link-add-name"
                  className="settings-view__input"
                  type="text"
                  value={addName}
                  onChange={(event) => setAddName(event.target.value)}
                  placeholder="e.g. Discord server"
                  autoFocus
                  disabled={busyAction === 'add'}
                />
              </div>

              <div className="settings-view__field">
                <label htmlFor="link-add-url" className="settings-view__field-label">
                  URL
                </label>
                <input
                  id="link-add-url"
                  className="settings-view__input"
                  type="text"
                  inputMode="url"
                  value={addUrl}
                  onChange={(event) => setAddUrl(event.target.value)}
                  placeholder="https://example.com/page"
                  disabled={busyAction === 'add'}
                />
              </div>

              <div className="settings-view__field settings-view__field--wide">
                <label htmlFor="link-add-display-text" className="settings-view__field-label">
                  Display text (optional)
                </label>
                <input
                  id="link-add-display-text"
                  className="settings-view__input"
                  type="text"
                  value={addDisplayText}
                  onChange={(event) => setAddDisplayText(event.target.value)}
                  placeholder="e.g. test"
                  disabled={busyAction === 'add'}
                />
              </div>
            </div>

            <p className="settings-view__hint">
              Used when a standalone <code>{'{{link:name}}'}</code> resolves to Markdown. Leave it
              empty to resolve to the bare URL. Image links use the image source and width from the
              block body.
            </p>

            <div className="settings-view__form-actions">
              <Button variant="ghost" onClick={handleCancelAdd} disabled={rowBusy}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleAdd()}
                loading={busyAction === 'add'}
                disabled={rowBusy && busyAction !== 'add'}
              >
                Save link
              </Button>
            </div>
          </form>
        )}

        {links === null ? (
          <p className="settings-view__loading" role="status">
            Loading links…
          </p>
        ) : links.length === 0 ? (
          <div className="settings-view__empty">
            <p className="settings-view__empty-title">No links yet</p>
            <p className="settings-view__empty-text">Use Add link to register your first link.</p>
          </div>
        ) : (
          <ul className="settings-view__link-list">
            {links.map((link) => {
              const linkUsage = usage[link.name] ?? {
                blocks: 0,
                placeholderBlocks: 0,
                kinds: []
              }
              const usedBy = linkUsage.blocks
              const isEditing = editingName === link.name
              const isConfirmingDelete = confirmingDeleteName === link.name

              return (
                <li key={link.id} className="settings-view__link-row" data-link-name={link.name}>
                  {isEditing ? (
                    <form
                      className="settings-view__form settings-view__form--inline"
                      noValidate
                      onSubmit={(event) => {
                        event.preventDefault()
                        void handleEdit(link)
                      }}
                    >
                      <div className="settings-view__form-heading">
                        <h4 className="settings-view__form-title">Edit link</h4>
                      </div>

                      <div className="settings-view__form-grid">
                        <div className="settings-view__field">
                          <label
                            htmlFor={`link-edit-name-${link.id}`}
                            className="settings-view__field-label"
                          >
                            Name
                          </label>
                          <input
                            id={`link-edit-name-${link.id}`}
                            className="settings-view__input"
                            type="text"
                            aria-label={`Edit name for ${link.name}`}
                            value={editName}
                            onChange={(event) => setEditName(event.target.value)}
                            autoFocus
                            disabled={busyAction === 'edit'}
                          />
                        </div>

                        <div className="settings-view__field">
                          <label
                            htmlFor={`link-edit-url-${link.id}`}
                            className="settings-view__field-label"
                          >
                            URL
                          </label>
                          <input
                            id={`link-edit-url-${link.id}`}
                            className="settings-view__input"
                            type="text"
                            inputMode="url"
                            aria-label={`Edit URL for ${link.name}`}
                            value={editUrl}
                            onChange={(event) => setEditUrl(event.target.value)}
                            disabled={busyAction === 'edit'}
                          />
                        </div>

                        <div className="settings-view__field settings-view__field--wide">
                          <label
                            htmlFor={`link-edit-display-text-${link.id}`}
                            className="settings-view__field-label"
                          >
                            Display text (optional)
                          </label>
                          <input
                            id={`link-edit-display-text-${link.id}`}
                            className="settings-view__input"
                            type="text"
                            aria-label={`Edit display text for ${link.name}`}
                            value={editDisplayText}
                            onChange={(event) => setEditDisplayText(event.target.value)}
                            placeholder="e.g. test"
                            disabled={busyAction === 'edit'}
                          />
                        </div>
                      </div>

                      <p className="settings-view__hint">
                        Renaming changes the slug. Existing placeholders that use the old name stay
                        in block bodies and stop resolving.
                      </p>
                      <p className="settings-view__hint">
                        Display text is used by standalone placeholders; leave it empty to resolve
                        to the bare URL. Image links use the block body&apos;s image source and
                        width.
                      </p>

                      <div className="settings-view__form-actions">
                        <Button variant="ghost" onClick={cancelEdit} disabled={rowBusy}>
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          onClick={() => void handleEdit(link)}
                          loading={busyAction === 'edit'}
                          disabled={rowBusy && busyAction !== 'edit'}
                        >
                          Save link
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="settings-view__link-top">
                        <div className="settings-view__link-main">
                          <div className="settings-view__link-heading">
                            <code className="settings-view__link-name">{link.name}</code>
                            <span className="settings-view__link-usage">
                              used by {formatBlockCount(usedBy)}
                            </span>
                            {linkUsage.kinds.map((kind) => (
                              <span
                                key={kind}
                                className={`settings-view__link-kind settings-view__link-kind--${kind}`}
                                data-link-kind={kind}
                              >
                                {LINK_USAGE_LABELS[kind]}
                              </span>
                            ))}
                          </div>
                          <p className="settings-view__link-url">{link.url}</p>
                          <p className="settings-view__link-display">
                            <span className="settings-view__link-display-label">Display text:</span>{' '}
                            {link.displayText ? (
                              <code className="settings-view__link-display-value">
                                {link.displayText}
                              </code>
                            ) : (
                              <span className="settings-view__link-display-none">none</span>
                            )}
                          </p>
                        </div>

                        {!isConfirmingDelete && (
                          <div className="settings-view__link-actions">
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={`Edit ${link.name}`}
                              onClick={() => startEdit(link)}
                              disabled={rowBusy}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={`Delete ${link.name}`}
                              onClick={() => startDelete(link)}
                              disabled={rowBusy}
                            >
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>

                      {isConfirmingDelete && (
                        <div
                          className="settings-view__confirm"
                          role="group"
                          aria-label={`Confirm delete ${link.name}`}
                        >
                          <p className="settings-view__confirm-text">
                            {getDeleteConfirmation(link, linkUsage)}
                          </p>
                          <div className="settings-view__confirm-actions">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={cancelDelete}
                              disabled={rowBusy}
                            >
                              Keep
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => void handleDelete(link)}
                              loading={busyAction === 'delete'}
                              disabled={rowBusy && busyAction !== 'delete'}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="settings-view__panel" aria-labelledby="editor-toolbar-title">
        <div className="settings-view__panel-header">
          <div className="settings-view__panel-heading">
            <h3 id="editor-toolbar-title" className="settings-view__panel-title">
              Editor toolbar
            </h3>
            <p className="settings-view__panel-description">
              Choose the color used when a formatting-toolbar button is hovered or keyboard-focused.
            </p>
          </div>
        </div>

        <div className="settings-view__toolbar-setting">
          <label
            htmlFor="settings-editor-toolbar-hover-color"
            className="settings-view__field-label"
          >
            Hover color
          </label>
          <div className="settings-view__toolbar-color-row">
            <ColorPicker
              triggerId="settings-editor-toolbar-hover-color"
              label="Hover color"
              value={toolbarHoverColor}
              onChange={handleToolbarHoverColorChange}
              describedBy="settings-editor-toolbar-hover-hint"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleToolbarHoverColorReset}
              disabled={!toolbarHoverCustom}
            >
              Reset to accent
            </Button>
          </div>
          <p id="settings-editor-toolbar-hover-hint" className="settings-view__hint">
            Uses the selected Accent hover color by default. A custom value here overrides it for
            the editor toolbar only. Saved locally for this app profile and applied without a
            reload.
          </p>
        </div>
      </section>

      <section className="settings-view__panel" aria-labelledby="editor-preview-title">
        <div className="settings-view__panel-header">
          <div className="settings-view__panel-heading">
            <h3 id="editor-preview-title" className="settings-view__panel-title">
              Editor preview
            </h3>
            <p className="settings-view__panel-description">
              Customize the hidden spoiler box used in the block editor&apos;s live preview.
            </p>
          </div>
        </div>

        <div className="settings-view__spoiler-setting">
          <div className="settings-view__spoiler-heading">
            <h4 className="settings-view__subtitle">Spoilers</h4>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSpoilerColorsReset}
              disabled={!spoilerColorsCustom}
            >
              Reset spoiler colors
            </Button>
          </div>
          <div className="settings-view__spoiler-colors">
            <div className="settings-view__spoiler-color">
              <label
                htmlFor="settings-spoiler-background-color"
                className="settings-view__field-label"
              >
                Spoiler background
              </label>
              <div className="settings-view__toolbar-color-row">
                <ColorPicker
                  triggerId="settings-spoiler-background-color"
                  label="Spoiler background"
                  value={spoilerBackground}
                  onChange={(value) => handleSpoilerColorChange('background', value)}
                  describedBy="settings-spoiler-colors-hint"
                />
              </div>
            </div>
            <div className="settings-view__spoiler-color">
              <label htmlFor="settings-spoiler-text-color" className="settings-view__field-label">
                Spoiler text color
              </label>
              <div className="settings-view__toolbar-color-row">
                <ColorPicker
                  triggerId="settings-spoiler-text-color"
                  label="Spoiler text color"
                  value={spoilerTextColor}
                  onChange={(value) => handleSpoilerColorChange('textColor', value)}
                  describedBy="settings-spoiler-colors-hint"
                />
              </div>
            </div>
          </div>
          <p id="settings-spoiler-colors-hint" className="settings-view__hint">
            Defaults to the lighter spoiler box and brighter blue label. Saved locally for this app
            profile and applied to the editor live preview without a reload.
          </p>
        </div>
      </section>

      <section className="settings-view__panel" aria-labelledby="home-settings-title">
        <div className="settings-view__panel-header">
          <div className="settings-view__panel-heading">
            <h3 id="home-settings-title" className="settings-view__panel-title">
              Home
            </h3>
            <p className="settings-view__panel-description">
              Personalize the greeting shown on the Home landing page.
            </p>
          </div>
        </div>

        <div className="settings-view__toolbar-setting">
          <label htmlFor="settings-home-display-name" className="settings-view__field-label">
            Display name
          </label>
          <input
            id="settings-home-display-name"
            className="settings-view__input"
            type="text"
            value={homeDisplayName}
            onChange={(event) => handleHomeDisplayNameChange(event.target.value)}
            placeholder={DEFAULT_HOME_DISPLAY_NAME}
            autoComplete="off"
            maxLength={60}
          />
          <p className="settings-view__hint">
            Defaults to {DEFAULT_HOME_DISPLAY_NAME}. Leave empty for a name-less greeting. Saved
            locally for this app profile and applied without a reload.
          </p>
        </div>
      </section>

      <TagsSettings />
    </section>
  )
}

export default SettingsView
