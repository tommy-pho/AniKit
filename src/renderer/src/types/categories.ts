import type { BlockCategory } from './block'

export interface CategoryMetadata {
  label: string
  description: string
  accent: string
}

export const CATEGORY_METADATA: Record<BlockCategory, CategoryMetadata> = {
  qotd: {
    label: 'QOTD',
    description: 'Questions, quotes, and prompts for a daily post.',
    accent: 'var(--category-qotd-accent)'
  },
  banger: {
    label: 'Banger',
    description: 'Short standout picks and reactions worth sharing.',
    accent: 'var(--category-banger-accent)'
  },
  'anime-review': {
    label: 'Anime Review',
    description: 'Reviews and episode notes for anime.',
    accent: 'var(--category-anime-review-accent)'
  },
  'manga-review': {
    label: 'Manga Review',
    description: 'Reviews and chapter notes for manga.',
    accent: 'var(--category-manga-review-accent)'
  },
  divider: {
    label: 'Divider',
    description: 'Visual breaks and separators for blog posts.',
    accent: 'var(--category-divider-accent)'
  },
  other: {
    label: 'Other',
    description: 'Content that does not fit another category.',
    accent: 'var(--category-other-accent)'
  }
}
