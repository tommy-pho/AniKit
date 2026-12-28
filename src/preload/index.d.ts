import { ElectronAPI } from '@electron-toolkit/preload'
import type { ContentBlock } from '../renderer/src/types/block'

export interface BlocksApi {
  readBlocks: () => Promise<ContentBlock[]>
  writeBlocks: (blocks: ContentBlock[]) => Promise<void>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: BlocksApi
  }
}
