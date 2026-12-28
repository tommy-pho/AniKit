import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  BackupExportResult,
  BackupImportResult,
  BackupPrepareResult
} from '../renderer/src/types/backup'
import type { ContentBlock } from '../renderer/src/types/block'
import type { Category } from '../renderer/src/types/category'
import type { DividerExportResult } from '../renderer/src/types/divider'
import type { Link } from '../renderer/src/types/link'

export interface AnikitApi {
  readBlocks: () => Promise<ContentBlock[]>
  writeBlocks: (blocks: ContentBlock[]) => Promise<void>
  readCategories: () => Promise<Category[]>
  writeCategories: (categories: Category[]) => Promise<void>
  readLinks: () => Promise<Link[]>
  writeLinks: (links: Link[]) => Promise<void>
  exportBackup: () => Promise<BackupExportResult>
  prepareImport: () => Promise<BackupPrepareResult>
  importBackup: (token: string) => Promise<BackupImportResult>
  cancelImport: (token: string) => Promise<void>
  exportDividerPng: (dataUrl: string) => Promise<DividerExportResult>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: AnikitApi
  }
}
