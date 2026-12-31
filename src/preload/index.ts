import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  BackupExportResult,
  BackupImportResult,
  BackupPrepareResult
} from '../renderer/src/types/backup'
import type { ContentBlock } from '../renderer/src/types/block'
import type { Category } from '../renderer/src/types/category'
import type {
  CatboxPickResult,
  CatboxUploadInput,
  CatboxUploadResult
} from '../renderer/src/types/catbox'
import type { DividerExportResult } from '../renderer/src/types/divider'
import type { GifExportResult, GifSourcePickResult } from '../renderer/src/types/gifMaker'
import type { Link } from '../renderer/src/types/link'
import type { PostExportResult } from '../renderer/src/types/postExport'
import type { ProfileImagePickResult } from '../renderer/src/types/profile'
import type {
  ProfileLayoutImageDownloadResult,
  ProfileLayoutImageKind,
  ProfileLayoutImageListResult,
  ProfileLayoutImageMetadata,
  ProfileLayoutImageMetadataUpdateResult,
  ProfileLayoutImagePickResult,
  ProfileLayoutImageRemoveResult
} from '../renderer/src/types/profileLayout'
import {
  LYRICS_GET_GATEWAY_SETTINGS_CHANNEL,
  LYRICS_REMOVE_GATEWAY_KEY_CHANNEL,
  LYRICS_SAVE_GATEWAY_SETTINGS_CHANNEL,
  LYRICS_TEST_GATEWAY_CONNECTION_CHANNEL,
  LYRICS_TRANSLATE_CHANNEL,
  type LyricsGatewaySaveInput,
  type LyricsGatewaySettingsResult,
  type LyricsGatewayTestResult,
  type LyricsTranslateInput,
  type LyricsTranslateResult
} from '../renderer/src/types/lyricsGateway'

const BLOCKS_READ_CHANNEL = 'blocks:read'
const BLOCKS_WRITE_CHANNEL = 'blocks:write'
const CATEGORIES_READ_CHANNEL = 'categories:read'
const CATEGORIES_WRITE_CHANNEL = 'categories:write'
const LINKS_READ_CHANNEL = 'links:read'
const LINKS_WRITE_CHANNEL = 'links:write'
const BACKUP_EXPORT_CHANNEL = 'backup:export'
const BACKUP_PREPARE_CHANNEL = 'backup:prepare-import'
const BACKUP_IMPORT_CHANNEL = 'backup:import'
const BACKUP_CANCEL_CHANNEL = 'backup:cancel-import'
const DIVIDER_EXPORT_CHANNEL = 'divider:export-png'
const GIF_PICK_SOURCE_CHANNEL = 'gif:pick-source'
const GIF_EXPORT_CHANNEL = 'gif:export'
const CATBOX_PICK_FILE_CHANNEL = 'catbox:pick-file'
const CATBOX_UPLOAD_CHANNEL = 'catbox:upload'
const INSTALLED_FONTS_CHANNEL = 'fonts:get-installed'
const POST_EXPORT_CHANNEL = 'post:export'
const PROFILE_PICK_IMAGE_CHANNEL = 'profile:pick-image'
const PROFILE_PROCESS_IMAGE_CHANNEL = 'profile:process-image'
const PROFILE_LAYOUT_PICK_IMAGE_CHANNEL = 'profile-layouts:pick-image'
const PROFILE_LAYOUT_LIST_IMAGES_CHANNEL = 'profile-layouts:list-images'
const PROFILE_LAYOUT_UPDATE_IMAGE_METADATA_CHANNEL = 'profile-layouts:update-image-metadata'
const PROFILE_LAYOUT_DOWNLOAD_IMAGE_CHANNEL = 'profile-layouts:download-image'
const PROFILE_LAYOUT_REMOVE_IMAGE_CHANNEL = 'profile-layouts:remove-image'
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
    ipcRenderer.invoke(BLOCKS_WRITE_CHANNEL, blocks, readLegacyBlocks()),
  readCategories: (): Promise<Category[]> =>
    ipcRenderer.invoke(CATEGORIES_READ_CHANNEL, readLegacyBlocks()),
  writeCategories: (categories: Category[]): Promise<void> =>
    ipcRenderer.invoke(CATEGORIES_WRITE_CHANNEL, categories, readLegacyBlocks()),
  readLinks: (): Promise<Link[]> => ipcRenderer.invoke(LINKS_READ_CHANNEL, readLegacyBlocks()),
  writeLinks: (links: Link[]): Promise<void> =>
    ipcRenderer.invoke(LINKS_WRITE_CHANNEL, links, readLegacyBlocks()),
  exportBackup: (): Promise<BackupExportResult> => ipcRenderer.invoke(BACKUP_EXPORT_CHANNEL),
  prepareImport: (): Promise<BackupPrepareResult> => ipcRenderer.invoke(BACKUP_PREPARE_CHANNEL),
  importBackup: (token: string): Promise<BackupImportResult> =>
    ipcRenderer.invoke(BACKUP_IMPORT_CHANNEL, token),
  cancelImport: (token: string): Promise<void> => ipcRenderer.invoke(BACKUP_CANCEL_CHANNEL, token),
  exportDividerPng: (dataUrl: string): Promise<DividerExportResult> =>
    ipcRenderer.invoke(DIVIDER_EXPORT_CHANNEL, dataUrl),
  pickGifSource: (): Promise<GifSourcePickResult> => ipcRenderer.invoke(GIF_PICK_SOURCE_CHANNEL),
  exportGif: (dataUrl: string): Promise<GifExportResult> =>
    ipcRenderer.invoke(GIF_EXPORT_CHANNEL, dataUrl),
  exportPost: (content: string): Promise<PostExportResult> =>
    ipcRenderer.invoke(POST_EXPORT_CHANNEL, content),
  pickCatboxFile: (): Promise<CatboxPickResult> => ipcRenderer.invoke(CATBOX_PICK_FILE_CHANNEL),
  uploadCatboxFile: (input: CatboxUploadInput): Promise<CatboxUploadResult> =>
    ipcRenderer.invoke(CATBOX_UPLOAD_CHANNEL, input),
  pickProfileImage: (): Promise<ProfileImagePickResult> =>
    ipcRenderer.invoke(PROFILE_PICK_IMAGE_CHANNEL),
  processProfileImage: (filePath: string): Promise<ProfileImagePickResult> =>
    ipcRenderer.invoke(PROFILE_PROCESS_IMAGE_CHANNEL, filePath),
  pickProfileLayoutImage: (kind: ProfileLayoutImageKind): Promise<ProfileLayoutImagePickResult> =>
    ipcRenderer.invoke(PROFILE_LAYOUT_PICK_IMAGE_CHANNEL, kind),
  listProfileLayoutImages: (kind: ProfileLayoutImageKind): Promise<ProfileLayoutImageListResult> =>
    ipcRenderer.invoke(PROFILE_LAYOUT_LIST_IMAGES_CHANNEL, kind),
  updateProfileLayoutImageMetadata: (
    kind: ProfileLayoutImageKind,
    id: string,
    metadata: ProfileLayoutImageMetadata
  ): Promise<ProfileLayoutImageMetadataUpdateResult> =>
    ipcRenderer.invoke(PROFILE_LAYOUT_UPDATE_IMAGE_METADATA_CHANNEL, kind, id, metadata),
  downloadProfileLayoutImage: (
    kind: ProfileLayoutImageKind,
    id: string
  ): Promise<ProfileLayoutImageDownloadResult> =>
    ipcRenderer.invoke(PROFILE_LAYOUT_DOWNLOAD_IMAGE_CHANNEL, kind, id),
  removeProfileLayoutImage: (
    kind: ProfileLayoutImageKind,
    id: string
  ): Promise<ProfileLayoutImageRemoveResult> =>
    ipcRenderer.invoke(PROFILE_LAYOUT_REMOVE_IMAGE_CHANNEL, kind, id),
  getLyricsGatewaySettings: (): Promise<LyricsGatewaySettingsResult> =>
    ipcRenderer.invoke(LYRICS_GET_GATEWAY_SETTINGS_CHANNEL),
  saveLyricsGatewaySettings: (
    input: LyricsGatewaySaveInput
  ): Promise<LyricsGatewaySettingsResult> =>
    ipcRenderer.invoke(LYRICS_SAVE_GATEWAY_SETTINGS_CHANNEL, input),
  removeLyricsGatewayKey: (): Promise<LyricsGatewaySettingsResult> =>
    ipcRenderer.invoke(LYRICS_REMOVE_GATEWAY_KEY_CHANNEL),
  testLyricsGatewayConnection: (): Promise<LyricsGatewayTestResult> =>
    ipcRenderer.invoke(LYRICS_TEST_GATEWAY_CONNECTION_CHANNEL),
  translateLyrics: (input: LyricsTranslateInput): Promise<LyricsTranslateResult> =>
    ipcRenderer.invoke(LYRICS_TRANSLATE_CHANNEL, input),
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
  getInstalledFonts: (): Promise<string[]> => ipcRenderer.invoke(INSTALLED_FONTS_CHANNEL)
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
