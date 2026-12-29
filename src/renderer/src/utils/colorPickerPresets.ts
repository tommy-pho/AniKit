import { DEFAULT_TAG_DEFINITIONS } from '../tags/tagCatalog'

export interface ColorPreset {
  label: string
  value: string
}

export const COLOR_PICKER_TOKEN_PRESETS: readonly ColorPreset[] = [
  { label: 'Accent', value: 'var(--accent)' },
  { label: 'Accent hover', value: 'var(--accent-hover)' },
  { label: 'Accent active', value: 'var(--accent-active)' },
  { label: 'Accent soft', value: 'var(--accent-soft)' },
  { label: 'Text strong', value: 'var(--text-strong)' },
  { label: 'Text default', value: 'var(--text-default)' },
  { label: 'Text muted', value: 'var(--text-muted)' },
  { label: 'Error', value: 'var(--feedback-error)' },
  { label: 'Spoiler blue', value: 'var(--spoiler-preview-text-color)' },
  { label: 'Banger', value: 'var(--category-banger-accent)' },
  { label: 'Anime review', value: 'var(--category-anime-review-accent)' },
  { label: 'Manga review', value: 'var(--category-manga-review-accent)' },
  { label: 'Divider', value: 'var(--category-divider-accent)' },
  { label: 'Card surface', value: 'var(--surface-raised)' },
  { label: 'Surface muted', value: 'var(--surface-muted)' },
  { label: 'Surface canvas', value: 'var(--surface-canvas)' }
]

export const COLOR_PICKER_PRESETS: readonly ColorPreset[] = DEFAULT_TAG_DEFINITIONS.flatMap(
  (definition) => [
    { label: `${definition.name} pastel`, value: definition.backgroundColor },
    { label: `${definition.name} text`, value: definition.textColor }
  ]
)
