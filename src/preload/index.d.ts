import { ElectronAPI } from '@electron-toolkit/preload'
import type { ContentBlock } from '../renderer/src/types/block'
import type { Category } from '../renderer/src/types/category'

export interface AnikitApi {
  readBlocks: () => Promise<ContentBlock[]>
  writeBlocks: (blocks: ContentBlock[]) => Promise<void>
  readCategories: () => Promise<Category[]>
  writeCategories: (categories: Category[]) => Promise<void>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: AnikitApi
  }
}
