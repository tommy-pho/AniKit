import type { BlockCategory } from './block'
import { getThemeColor } from './theme'

export interface CategoryMetadata {
  label: string
  description: string
  accent: string
}

export const DEFAULT_CATEGORY_ACCENT = getThemeColor('grey').value

export const CATEGORY_METADATA: Record<BlockCategory, CategoryMetadata> = {
  qotd: {
    label: 'QOTD',
    description: 'Questions, quotes, and prompts for a daily post.',
    accent: getThemeColor('blue').value
  },
  banger: {
    label: 'Banger',
    description: 'Short standout picks and reactions worth sharing.',
    accent: getThemeColor('orange').value
  },
  'anime-review': {
    label: 'Anime Review',
    description: 'Reviews and episode notes for anime.',
    accent: getThemeColor('purple').value
  },
  'manga-review': {
    label: 'Manga Review',
    description: 'Reviews and chapter notes for manga.',
    accent: getThemeColor('red').value
  },
  divider: {
    label: 'Divider',
    description: 'Visual breaks and separators for blog posts.',
    accent: getThemeColor('green').value
  },
  other: {
    label: 'Other',
    description: 'Content that does not fit another category.',
    accent: getThemeColor('grey').value
  }
}
