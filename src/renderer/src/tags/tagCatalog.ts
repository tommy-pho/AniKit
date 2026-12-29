import { normalizeHexColor } from '../utils/editorToolbarPreferences'

export const TAG_DEFINITIONS_KEY = 'anikit.tags'
export const TAG_DEFINITIONS_EVENT = 'anikit:tag-definitions'
export const DEFAULT_NEW_TAG_BACKGROUND = '#e2e8f0'
export const DEFAULT_NEW_TAG_TEXT_COLOR = '#334155'

export interface TagDefinition {
  id: string
  name: string
  backgroundColor: string
  textColor: string
}

export interface ResolvedBlockTag {
  name: string
  definition: TagDefinition | null
}

export const DEFAULT_TAG_DEFINITIONS: readonly TagDefinition[] = [
  { id: 'tag-design', name: 'design', backgroundColor: '#e0e7ff', textColor: '#3730a3' },
  { id: 'tag-review', name: 'review', backgroundColor: '#fce7f3', textColor: '#9d174d' },
  { id: 'tag-anime', name: 'anime', backgroundColor: '#ede9fe', textColor: '#5b21b6' },
  { id: 'tag-manhwa', name: 'manhwa', backgroundColor: '#fae8ff', textColor: '#86198f' },
  { id: 'tag-manhua', name: 'manhua', backgroundColor: '#ffe4e6', textColor: '#9f1239' },
  { id: 'tag-manga', name: 'manga', backgroundColor: '#ffedd5', textColor: '#9a3412' },
  { id: 'tag-esports', name: 'esports', backgroundColor: '#dbeafe', textColor: '#1e40af' },
  { id: 'tag-nba', name: 'nba', backgroundColor: '#e0f2fe', textColor: '#075985' },
  { id: 'tag-music', name: 'music', backgroundColor: '#dcfce7', textColor: '#166534' },
  { id: 'tag-qotd', name: 'qotd', backgroundColor: '#fef3c7', textColor: '#92400e' },
  { id: 'tag-gacha', name: 'gacha', backgroundColor: '#f3e8ff', textColor: '#6b21a8' },
  { id: 'tag-wuwa', name: 'wuwa', backgroundColor: '#ccfbf1', textColor: '#115e59' },
  { id: 'tag-gfl2', name: 'gfl2', backgroundColor: '#e2e8f0', textColor: '#334155' },
  { id: 'tag-stellasora', name: 'stellasora', backgroundColor: '#f5d0fe', textColor: '#701a75' },
  { id: 'tag-zzz', name: 'zzz', backgroundColor: '#d1fae5', textColor: '#065f46' },
  { id: 'tag-challenge', name: 'challenge', backgroundColor: '#fee2e2', textColor: '#991b1b' }
]

function cloneDefaults(): TagDefinition[] {
  return DEFAULT_TAG_DEFINITIONS.map((definition) => ({ ...definition }))
}

export function normalizeTagName(value: string): string {
  return value.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

export function normalizeTagList(tags: string[]): string[] {
  const normalized: string[] = []
  const seen = new Set<string>()

  for (const tag of tags) {
    const name = normalizeTagName(tag)

    if (name === '' || seen.has(name)) continue

    seen.add(name)
    normalized.push(name)
  }

  return normalized
}

export function getTagDisplayLabel(name: string): string {
  return `#${normalizeTagName(name)}`
}

function normalizeDefinitions(value: unknown): TagDefinition[] | null {
  if (!Array.isArray(value)) return null

  const definitions: TagDefinition[] = []
  const seen = new Set<string>()

  for (const item of value) {
    if (typeof item !== 'object' || item === null) return null

    const candidate = item as Record<string, unknown>
    const name = typeof candidate.name === 'string' ? normalizeTagName(candidate.name) : ''
    const backgroundColor =
      typeof candidate.backgroundColor === 'string'
        ? normalizeHexColor(candidate.backgroundColor)
        : null
    const textColor =
      typeof candidate.textColor === 'string' ? normalizeHexColor(candidate.textColor) : null

    if (
      typeof candidate.id !== 'string' ||
      candidate.id === '' ||
      name === '' ||
      seen.has(name) ||
      backgroundColor === null ||
      textColor === null
    ) {
      return null
    }

    seen.add(name)
    definitions.push({ id: candidate.id, name, backgroundColor, textColor })
  }

  return definitions
}

function notifyTagDefinitionsChanged(): void {
  window.dispatchEvent(new Event(TAG_DEFINITIONS_EVENT))
}

export function loadTagDefinitions(): TagDefinition[] {
  try {
    const raw = window.localStorage.getItem(TAG_DEFINITIONS_KEY)

    if (raw === null) return cloneDefaults()

    const parsed: unknown = JSON.parse(raw)
    const definitions = normalizeDefinitions(parsed)

    return definitions ?? cloneDefaults()
  } catch {
    return cloneDefaults()
  }
}

export function saveTagDefinitions(definitions: TagDefinition[]): TagDefinition[] {
  const normalized = normalizeDefinitions(definitions) ?? []

  try {
    window.localStorage.setItem(TAG_DEFINITIONS_KEY, JSON.stringify(normalized))
  } catch {
    // The open views still update through the custom event.
  }

  notifyTagDefinitionsChanged()
  return normalized
}

export function resetTagDefinitions(): TagDefinition[] {
  return saveTagDefinitions(cloneDefaults())
}

export function areDefaultTagDefinitions(definitions: TagDefinition[]): boolean {
  return JSON.stringify(definitions) === JSON.stringify(DEFAULT_TAG_DEFINITIONS)
}

export function getDefaultTagDefinition(id: string): TagDefinition | null {
  const definition = DEFAULT_TAG_DEFINITIONS.find((item) => item.id === id)

  return definition ? { ...definition } : null
}

export function resolveBlockTags(tags: string[], definitions: TagDefinition[]): ResolvedBlockTag[] {
  const definitionsByName = new Map(
    definitions.map((definition) => [normalizeTagName(definition.name), definition])
  )

  return normalizeTagList(tags).map((name) => ({
    name,
    definition: definitionsByName.get(name) ?? null
  }))
}
