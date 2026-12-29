import { useEffect, useState, type CSSProperties } from 'react'
import {
  getTagDisplayLabel,
  loadTagDefinitions,
  normalizeTagList,
  normalizeTagName,
  resolveBlockTags,
  TAG_DEFINITIONS_EVENT,
  type TagDefinition
} from '../tags/tagCatalog'
import './TagControls.css'

function useTagDefinitions(): TagDefinition[] {
  const [definitions, setDefinitions] = useState<TagDefinition[]>(() => loadTagDefinitions())

  useEffect(() => {
    const updateDefinitions = (): void => {
      setDefinitions(loadTagDefinitions())
    }

    window.addEventListener(TAG_DEFINITIONS_EVENT, updateDefinitions)
    window.addEventListener('storage', updateDefinitions)

    return () => {
      window.removeEventListener(TAG_DEFINITIONS_EVENT, updateDefinitions)
      window.removeEventListener('storage', updateDefinitions)
    }
  }, [])

  return definitions
}

function tagStyle(definition: TagDefinition): CSSProperties {
  return {
    '--anikit-tag-background': definition.backgroundColor,
    '--anikit-tag-text-color': definition.textColor
  } as CSSProperties
}

export function TagPills({
  tags,
  className = ''
}: {
  tags: string[]
  className?: string
}): React.JSX.Element | null {
  const definitions = useTagDefinitions()
  const resolved = resolveBlockTags(tags, definitions)

  if (resolved.length === 0) return null

  return (
    <span className={`anikit-tags${className ? ` ${className}` : ''}`}>
      {resolved.map((tag) => (
        <span
          key={tag.name}
          className={`anikit-tag${tag.definition === null ? ' anikit-tag--unknown' : ''}`}
          style={tag.definition === null ? undefined : tagStyle(tag.definition)}
        >
          {getTagDisplayLabel(tag.name)}
        </span>
      ))}
    </span>
  )
}

export function TagSelector({
  value,
  onChange,
  disabled = false
}: {
  value: string[]
  onChange: (tags: string[]) => void
  disabled?: boolean
}): React.JSX.Element {
  const definitions = useTagDefinitions()
  const normalized = normalizeTagList(value)
  const configuredNames = new Set(
    definitions.map((definition) => normalizeTagName(definition.name))
  )
  const unknownTags = normalized.filter((name) => !configuredNames.has(name))

  const toggleConfiguredTag = (name: string): void => {
    const normalizedName = normalizeTagName(name)
    const withoutTag = normalized.filter((tag) => tag !== normalizedName)

    onChange(
      normalized.includes(normalizedName) ? withoutTag : normalizeTagList([...withoutTag, name])
    )
  }

  const removeTag = (name: string): void => {
    onChange(normalized.filter((tag) => tag !== name))
  }

  return (
    <div className="anikit-tag-selector" role="group" aria-label="Tags">
      {definitions.length > 0 && (
        <div className="anikit-tag-selector__pills">
          {definitions.map((definition) => {
            const name = normalizeTagName(definition.name)
            const selected = normalized.includes(name)

            return (
              <button
                key={definition.id}
                type="button"
                className="anikit-tag anikit-tag--toggle"
                style={tagStyle(definition)}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => toggleConfiguredTag(name)}
              >
                {getTagDisplayLabel(name)}
              </button>
            )
          })}
        </div>
      )}

      {unknownTags.length > 0 && (
        <div className="anikit-tag-selector__other">
          <span className="anikit-tag-selector__other-label">Other tags</span>
          <span className="anikit-tags">
            {unknownTags.map((name) => (
              <button
                key={name}
                type="button"
                className="anikit-tag anikit-tag--unknown anikit-tag--removable"
                aria-label={`Remove ${getTagDisplayLabel(name)} tag`}
                disabled={disabled}
                onClick={() => removeTag(name)}
              >
                {getTagDisplayLabel(name)}
                <span aria-hidden="true"> ×</span>
              </button>
            ))}
          </span>
        </div>
      )}

      {definitions.length === 0 && unknownTags.length === 0 && (
        <p className="anikit-tag-selector__empty">
          No tags configured. Add tags in Settings to choose them here.
        </p>
      )}
    </div>
  )
}
