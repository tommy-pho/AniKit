import { useState, type CSSProperties } from 'react'
import {
  areDefaultTagDefinitions,
  DEFAULT_NEW_TAG_BACKGROUND,
  DEFAULT_NEW_TAG_TEXT_COLOR,
  getDefaultTagDefinition,
  getTagDisplayLabel,
  loadTagDefinitions,
  normalizeTagName,
  resetTagDefinitions,
  saveTagDefinitions,
  type TagDefinition
} from '../tags/tagCatalog'
import { normalizeHexColor } from '../utils/editorToolbarPreferences'
import Button from './Button'
import './TagControls.css'

function tagStyle(definition: TagDefinition): CSSProperties {
  return {
    '--anikit-tag-background': definition.backgroundColor,
    '--anikit-tag-text-color': definition.textColor
  } as CSSProperties
}

function isSameDefinition(first: TagDefinition, second: TagDefinition): boolean {
  return (
    first.id === second.id &&
    first.name === second.name &&
    first.backgroundColor === second.backgroundColor &&
    first.textColor === second.textColor
  )
}

function TagsSettings(): React.JSX.Element {
  const [definitions, setDefinitions] = useState<TagDefinition[]>(() => loadTagDefinitions())
  const [newName, setNewName] = useState('')
  const [newBackground, setNewBackground] = useState(DEFAULT_NEW_TAG_BACKGROUND)
  const [newTextColor, setNewTextColor] = useState(DEFAULT_NEW_TAG_TEXT_COLOR)
  const [addError, setAddError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editBackground, setEditBackground] = useState(DEFAULT_NEW_TAG_BACKGROUND)
  const [editTextColor, setEditTextColor] = useState(DEFAULT_NEW_TAG_TEXT_COLOR)
  const [editError, setEditError] = useState<string | null>(null)

  const commitDefinitions = (next: TagDefinition[]): void => {
    setDefinitions(saveTagDefinitions(next))
  }

  const nameAlreadyExists = (name: string, exceptId: string | null = null): boolean =>
    definitions.some((definition) => definition.id !== exceptId && definition.name === name)

  const handleAdd = (): void => {
    const name = normalizeTagName(newName)

    if (name === '') {
      setAddError('Enter a tag name.')
      return
    }

    if (nameAlreadyExists(name)) {
      setAddError(`The ${getTagDisplayLabel(name)} tag already exists.`)
      return
    }

    const backgroundColor = normalizeHexColor(newBackground)
    const textColor = normalizeHexColor(newTextColor)

    if (backgroundColor === null || textColor === null) {
      setAddError('Choose valid background and text colors.')
      return
    }

    commitDefinitions([
      ...definitions,
      { id: `tag-${crypto.randomUUID()}`, name, backgroundColor, textColor }
    ])
    setNewName('')
    setNewBackground(DEFAULT_NEW_TAG_BACKGROUND)
    setNewTextColor(DEFAULT_NEW_TAG_TEXT_COLOR)
    setAddError(null)
  }

  const startEditing = (definition: TagDefinition): void => {
    setEditingId(definition.id)
    setEditName(definition.name)
    setEditBackground(definition.backgroundColor)
    setEditTextColor(definition.textColor)
    setEditError(null)
  }

  const cancelEditing = (): void => {
    setEditingId(null)
    setEditError(null)
  }

  const handleSaveEdit = (): void => {
    if (editingId === null) return

    const name = normalizeTagName(editName)

    if (name === '') {
      setEditError('Enter a tag name.')
      return
    }

    if (nameAlreadyExists(name, editingId)) {
      setEditError(`The ${getTagDisplayLabel(name)} tag already exists.`)
      return
    }

    const backgroundColor = normalizeHexColor(editBackground)
    const textColor = normalizeHexColor(editTextColor)

    if (backgroundColor === null || textColor === null) {
      setEditError('Choose valid background and text colors.')
      return
    }

    commitDefinitions(
      definitions.map((definition) =>
        definition.id === editingId
          ? { id: definition.id, name, backgroundColor, textColor }
          : definition
      )
    )
    setEditingId(null)
    setEditError(null)
  }

  const handleDelete = (definition: TagDefinition): void => {
    commitDefinitions(definitions.filter((item) => item.id !== definition.id))
    if (editingId === definition.id) cancelEditing()
  }

  const handleResetTag = (definition: TagDefinition): void => {
    const defaultDefinition = getDefaultTagDefinition(definition.id)

    if (defaultDefinition === null) return

    commitDefinitions(
      definitions.map((item) => (item.id === definition.id ? defaultDefinition : item))
    )
    if (editingId === definition.id) cancelEditing()
  }

  const handleResetAll = (): void => {
    setDefinitions(resetTagDefinitions())
    setEditingId(null)
    setEditError(null)
    setAddError(null)
    setNewName('')
    setNewBackground(DEFAULT_NEW_TAG_BACKGROUND)
    setNewTextColor(DEFAULT_NEW_TAG_TEXT_COLOR)
  }

  const isDefault = areDefaultTagDefinitions(definitions)

  return (
    <section className="settings-view__panel" aria-labelledby="tags-settings-title">
      <div className="settings-view__panel-header">
        <div className="settings-view__panel-heading">
          <h3 id="tags-settings-title" className="settings-view__panel-title">
            Tags
          </h3>
          <p className="settings-view__panel-description">
            Customize the pastel tags shown on Library cards and in the block editor. Tags are saved
            locally for this app profile and are not included in backups.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={handleResetAll} disabled={isDefault}>
          Reset all tags
        </Button>
      </div>

      <div className="settings-view__tag-add-form">
        <div className="settings-view__tag-add-fields">
          <div className="settings-view__tag-add-name">
            <label htmlFor="settings-new-tag-name" className="settings-view__field-label">
              Tag name
            </label>
            <input
              id="settings-new-tag-name"
              className="settings-view__input"
              type="text"
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value)
                if (addError !== null) setAddError(null)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return

                event.preventDefault()
                handleAdd()
              }}
              placeholder="e.g. review"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="settings-view__tag-color-field">
            <label htmlFor="settings-new-tag-background" className="settings-view__field-label">
              Background
            </label>
            <div className="settings-view__toolbar-color-row">
              <input
                id="settings-new-tag-background"
                className="settings-view__toolbar-color"
                type="color"
                value={newBackground}
                onChange={(event) => setNewBackground(event.target.value)}
              />
              <code className="settings-view__toolbar-color-value">{newBackground}</code>
            </div>
          </div>
          <div className="settings-view__tag-color-field">
            <label htmlFor="settings-new-tag-text" className="settings-view__field-label">
              Text color
            </label>
            <div className="settings-view__toolbar-color-row">
              <input
                id="settings-new-tag-text"
                className="settings-view__toolbar-color"
                type="color"
                value={newTextColor}
                onChange={(event) => setNewTextColor(event.target.value)}
              />
              <code className="settings-view__toolbar-color-value">{newTextColor}</code>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            className="settings-view__tag-add-button"
            onClick={handleAdd}
          >
            Add tag
          </Button>
        </div>
        {addError !== null && (
          <p className="settings-view__error" role="alert">
            {addError}
          </p>
        )}
      </div>

      {definitions.length === 0 ? (
        <p className="settings-view__hint">
          No tags configured. Add a tag above or reset all tags to restore the defaults.
        </p>
      ) : (
        <ul className="settings-view__tag-list" aria-label="Configured tags">
          {definitions.map((definition) => {
            const defaultDefinition = getDefaultTagDefinition(definition.id)
            const isEditing = editingId === definition.id

            return (
              <li
                key={definition.id}
                className="settings-view__tag-row"
                data-tag-name={definition.name}
              >
                {isEditing ? (
                  <div className="settings-view__tag-edit">
                    <div className="settings-view__tag-edit-fields">
                      <label className="settings-view__field-label">
                        <span>Tag name</span>
                        <input
                          className="settings-view__input"
                          type="text"
                          value={editName}
                          onChange={(event) => {
                            setEditName(event.target.value)
                            if (editError !== null) setEditError(null)
                          }}
                          aria-label={`Edit name for ${getTagDisplayLabel(definition.name)}`}
                        />
                      </label>
                      <label className="settings-view__field-label">
                        <span>Background</span>
                        <span className="settings-view__toolbar-color-row">
                          <input
                            className="settings-view__toolbar-color"
                            type="color"
                            value={editBackground}
                            onChange={(event) => setEditBackground(event.target.value)}
                            aria-label={`Edit background for ${getTagDisplayLabel(definition.name)}`}
                          />
                          <code className="settings-view__toolbar-color-value">
                            {editBackground}
                          </code>
                        </span>
                      </label>
                      <label className="settings-view__field-label">
                        <span>Text color</span>
                        <span className="settings-view__toolbar-color-row">
                          <input
                            className="settings-view__toolbar-color"
                            type="color"
                            value={editTextColor}
                            onChange={(event) => setEditTextColor(event.target.value)}
                            aria-label={`Edit text color for ${getTagDisplayLabel(definition.name)}`}
                          />
                          <code className="settings-view__toolbar-color-value">
                            {editTextColor}
                          </code>
                        </span>
                      </label>
                    </div>
                    <div className="settings-view__tag-actions">
                      <Button variant="primary" size="sm" onClick={handleSaveEdit}>
                        Save tag
                      </Button>
                      <Button variant="secondary" size="sm" onClick={cancelEditing}>
                        Cancel
                      </Button>
                    </div>
                    {editError !== null && (
                      <p className="settings-view__error" role="alert">
                        {editError}
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="settings-view__tag-row-main">
                      <span className="anikit-tag" style={tagStyle(definition)}>
                        {getTagDisplayLabel(definition.name)}
                      </span>
                      <span className="settings-view__tag-swatches">
                        <span>{definition.backgroundColor}</span>
                        <span>{definition.textColor}</span>
                      </span>
                    </div>
                    <div className="settings-view__tag-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Edit ${getTagDisplayLabel(definition.name)}`}
                        onClick={() => startEditing(definition)}
                      >
                        Edit
                      </Button>
                      {defaultDefinition !== null && (
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`Reset ${getTagDisplayLabel(definition.name)}`}
                          onClick={() => handleResetTag(definition)}
                          disabled={isSameDefinition(definition, defaultDefinition)}
                        >
                          Reset
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Delete ${getTagDisplayLabel(definition.name)}`}
                        onClick={() => handleDelete(definition)}
                      >
                        Delete
                      </Button>
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <p className="settings-view__hint">
        Deleting or renaming a tag never rewrites existing blocks. Stored tag names stay in those
        blocks and appear as neutral tags until edited there.
      </p>
    </section>
  )
}

export default TagsSettings
