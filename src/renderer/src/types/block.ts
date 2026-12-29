import type { BlockStyle } from './blockStyle'

export const BLOCK_CATEGORIES = [
  'qotd',
  'banger',
  'anime-review',
  'manga-review',
  'divider',
  'other'
] as const

export type BlockCategory = (typeof BLOCK_CATEGORIES)[number]

export interface ContentBlock {
  id: string
  title: string
  category: string
  /** Raw markdown/HTML. Stored and returned exactly as supplied. */
  body: string
  tags: string[]
  createdAt: string
  updatedAt: string
  /** Optional presentation metadata; never includes the raw body. */
  style?: BlockStyle
  /** Optional Library card header image URL (https://, http://, or data:image/). */
  headerImage?: string
}

export type CreateBlockInput = Omit<ContentBlock, 'id' | 'createdAt' | 'updatedAt' | 'tags'> & {
  tags?: string[]
}

export type UpdateBlockInput = Partial<
  Pick<ContentBlock, 'title' | 'category' | 'body' | 'tags' | 'style' | 'headerImage'>
>
