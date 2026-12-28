import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { ContentBlock } from '../renderer/src/types/block'

const BLOCKS_READ_CHANNEL = 'blocks:read'
const BLOCKS_WRITE_CHANNEL = 'blocks:write'
const LEGACY_BLOCKS_STORAGE_KEY = 'anikit.blocks'

function readLegacyBlocks(): string | null {
  try {
    return window.localStorage.getItem(LEGACY_BLOCKS_STORAGE_KEY)
  } catch {
    return null
  }
}

const api = {
  readBlocks: (): Promise<ContentBlock[]> =>
    ipcRenderer.invoke(BLOCKS_READ_CHANNEL, readLegacyBlocks()),
  writeBlocks: (blocks: ContentBlock[]): Promise<void> =>
    ipcRenderer.invoke(BLOCKS_WRITE_CHANNEL, blocks)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
