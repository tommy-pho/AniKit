import type { ContentBlock } from './block'
import type { Category } from './category'
import type { Link } from './link'

export interface BackupData {
  blocks: ContentBlock[]
  categories: Category[]
  links: Link[]
}

export interface BackupSummary {
  blocks: number
  categories: number
  links: number
}

export type BackupExportResult =
  | { status: 'canceled' }
  | { status: 'exported'; filePath: string; summary: BackupSummary }
  | { status: 'error'; message: string }

export type BackupPrepareResult =
  | { status: 'canceled' }
  | {
      status: 'ready'
      token: string
      filePath: string
      backup: BackupSummary
      replace: BackupSummary
    }
  | { status: 'error'; message: string }

export type BackupImportResult =
  { status: 'imported'; summary: BackupSummary } | { status: 'error'; message: string }
