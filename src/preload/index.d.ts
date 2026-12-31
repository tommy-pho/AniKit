import { ElectronAPI } from '@electron-toolkit/preload'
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
import type {
  LyricsGatewaySaveInput,
  LyricsGatewaySettingsResult,
  LyricsGatewayTestResult,
  LyricsTranslateInput,
  LyricsTranslateResult
} from '../renderer/src/types/lyricsGateway'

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
  pickGifSource: () => Promise<GifSourcePickResult>
  exportGif: (dataUrl: string) => Promise<GifExportResult>
  exportPost: (content: string) => Promise<PostExportResult>
  pickCatboxFile: () => Promise<CatboxPickResult>
  uploadCatboxFile: (input: CatboxUploadInput) => Promise<CatboxUploadResult>
  pickProfileImage: () => Promise<ProfileImagePickResult>
  processProfileImage: (filePath: string) => Promise<ProfileImagePickResult>
  pickProfileLayoutImage: (kind: ProfileLayoutImageKind) => Promise<ProfileLayoutImagePickResult>
  listProfileLayoutImages: (kind: ProfileLayoutImageKind) => Promise<ProfileLayoutImageListResult>
  updateProfileLayoutImageMetadata: (
    kind: ProfileLayoutImageKind,
    id: string,
    metadata: ProfileLayoutImageMetadata
  ) => Promise<ProfileLayoutImageMetadataUpdateResult>
  downloadProfileLayoutImage: (
    kind: ProfileLayoutImageKind,
    id: string
  ) => Promise<ProfileLayoutImageDownloadResult>
  removeProfileLayoutImage: (
    kind: ProfileLayoutImageKind,
    id: string
  ) => Promise<ProfileLayoutImageRemoveResult>
  getLyricsGatewaySettings: () => Promise<LyricsGatewaySettingsResult>
  saveLyricsGatewaySettings: (input: LyricsGatewaySaveInput) => Promise<LyricsGatewaySettingsResult>
  removeLyricsGatewayKey: () => Promise<LyricsGatewaySettingsResult>
  testLyricsGatewayConnection: () => Promise<LyricsGatewayTestResult>
  translateLyrics: (input: LyricsTranslateInput) => Promise<LyricsTranslateResult>
  getPathForFile: (file: File) => string
  getInstalledFonts: () => Promise<string[]>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: AnikitApi
  }
}
