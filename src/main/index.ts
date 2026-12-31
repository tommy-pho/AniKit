import './fetchDispatcher'
import { app, shell, BrowserWindow, Menu, ipcMain, dialog, session, nativeImage } from 'electron'
import type { OpenDialogOptions, SaveDialogOptions, WebContents } from 'electron'
import { openAsBlob, promises as fs } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  createBackupDocument,
  isCategory,
  isContentBlock,
  isLink,
  MAX_BACKUP_BYTES,
  parseBackup,
  summarizeBackup
} from './backupSchema'
import { registerLyricsGatewayHandlers } from './lyricsGateway'
import { BLOCK_CATEGORIES, type ContentBlock } from '../renderer/src/types/block'
import type {
  BackupData,
  BackupExportResult,
  BackupImportResult,
  BackupPrepareResult
} from '../renderer/src/types/backup'
import type { Category } from '../renderer/src/types/category'
import {
  CATBOX_IMAGE_EXTENSIONS,
  CATBOX_IMAGE_MIME_TYPES,
  CATBOX_MAX_FILE_BYTES,
  type CatboxFileInfo,
  type CatboxPickResult,
  type CatboxUploadResult
} from '../renderer/src/types/catbox'
import { CATEGORY_METADATA } from '../renderer/src/types/categories'
import { FALLBACK_FONT_FAMILIES, normalizeFontFamilies } from '../renderer/src/types/fonts'
import type { DividerExportResult } from '../renderer/src/types/divider'
import type { GifExportResult, GifSourcePickResult } from '../renderer/src/types/gifMaker'
import type { Link } from '../renderer/src/types/link'
import type { PostExportResult } from '../renderer/src/types/postExport'
import {
  PROFILE_AVATAR_DATA_URL_MAX_LENGTH,
  PROFILE_AVATAR_MAX_DIMENSION,
  PROFILE_IMAGE_EXTENSIONS,
  PROFILE_IMAGE_MAX_BYTES,
  type ProfileImagePickResult
} from '../renderer/src/types/profile'
import {
  PROFILE_LAYOUT_IMAGE_DIRECTORY,
  PROFILE_LAYOUT_IMAGE_EXTENSIONS,
  PROFILE_LAYOUT_IMAGE_FOLDERS,
  PROFILE_LAYOUT_IMAGE_MAX_BYTES,
  PROFILE_LAYOUT_IMAGE_METADATA_FILE_NAME,
  PROFILE_LAYOUT_IMAGE_MIME_TYPES,
  isProfileLayoutImageKind,
  type ProfileLayoutImageDownloadResult,
  type ProfileLayoutImage,
  type ProfileLayoutImageKind,
  type ProfileLayoutImageListResult,
  type ProfileLayoutImageMetadata,
  type ProfileLayoutImageMetadataStore,
  type ProfileLayoutImageMetadataUpdateResult,
  type ProfileLayoutImagePickResult,
  type ProfileLayoutImageRemoveResult
} from '../renderer/src/types/profileLayout'

const BLOCKS_FILE_NAME = 'anikit-blocks.json'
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

// Existing dev profiles keep the previous seed until the JSON file (and legacy
// "anikit.blocks" localStorage key, if present) is cleared. Seeding never rewrites existing blocks.
const QOTD_SEED_BODY = `img40%(https://file.garden/aUM3gJ7MnQTfAKKo/july/qt2.gif)

img50%(https://file.garden/aUM3gJ7MnQTfAKKo/july/masayume_optimized.gif)

Question: <a>Which OP or ED is attached to a core memory for you?</a>

img25%(https://file.garden/aUM3gJ7MnQTfAKKo/june/answer.png)`

const BANGER_PLACEHOLDER = 'A short placeholder for a banger pick.'

function getBlocksFilePath(): string {
  return join(app.getPath('userData'), BLOCKS_FILE_NAME)
}

interface StoreFile {
  blocks: ContentBlock[]
  categories: Category[]
  links: Link[]
}

function createDefaultCategories(): Category[] {
  return BLOCK_CATEGORIES.map((key) => {
    const metadata = CATEGORY_METADATA[key]

    return {
      id: crypto.randomUUID(),
      key,
      label: metadata.label,
      description: metadata.description,
      accent: metadata.accent
    }
  })
}

function parseLegacyBlocks(raw: string): ContentBlock[] | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ContentBlock[]) : null
  } catch {
    return null
  }
}

function createSeedBlocks(): ContentBlock[] {
  const timestamp = new Date().toISOString()

  return [
    {
      id: crypto.randomUUID(),
      title: 'Migratory Birds',
      category: 'qotd',
      body: QOTD_SEED_BODY,
      tags: [],
      createdAt: timestamp,
      updatedAt: timestamp
    },
    {
      id: crypto.randomUUID(),
      title: 'Banger placeholder',
      category: 'banger',
      body: BANGER_PLACEHOLDER,
      tags: [],
      createdAt: timestamp,
      updatedAt: timestamp
    }
  ]
}

async function writeStore(store: StoreFile): Promise<void> {
  const filePath = getBlocksFilePath()
  await fs.mkdir(dirname(filePath), { recursive: true })

  // Prefer replacing the store from a unique temp file. Windows can briefly refuse
  // to replace a file another handle owns, so fall back to an in-place write then.
  const serialized = `${JSON.stringify(store, null, 2)}\n`
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`

  try {
    await fs.writeFile(tempPath, serialized, 'utf8')

    try {
      await fs.rename(tempPath, filePath)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code

      if (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY' && code !== 'EEXIST') {
        throw error
      }

      await fs.writeFile(filePath, serialized, 'utf8')
    }
  } finally {
    await fs.rm(tempPath, { force: true }).catch(() => undefined)
  }
}

async function readStore(legacyRaw: unknown): Promise<StoreFile> {
  const filePath = getBlocksFilePath()
  let contents: string

  try {
    contents = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error

    const legacyBlocks = typeof legacyRaw === 'string' ? parseLegacyBlocks(legacyRaw) : null
    const store: StoreFile = {
      blocks: legacyBlocks ?? createSeedBlocks(),
      categories: createDefaultCategories(),
      links: []
    }
    await writeStore(store)
    return store
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(contents)
  } catch {
    console.warn(`[blocks] Could not parse "${filePath}".`)
    return { blocks: [], categories: createDefaultCategories(), links: [] }
  }

  if (Array.isArray(parsed)) {
    const migrated: StoreFile = {
      blocks: parsed as ContentBlock[],
      categories: createDefaultCategories(),
      links: []
    }
    await writeStore(migrated)
    return migrated
  }

  if (typeof parsed !== 'object' || parsed === null) {
    console.warn(`[blocks] Unexpected data in "${filePath}".`)
    return { blocks: [], categories: createDefaultCategories(), links: [] }
  }

  const record = parsed as Record<string, unknown>
  const blocks = Array.isArray(record.blocks) ? (record.blocks as ContentBlock[]) : []
  const hasCategories = Array.isArray(record.categories)
  const hasLinks = Array.isArray(record.links)
  const categories = hasCategories ? (record.categories as Category[]) : createDefaultCategories()
  const links = hasLinks ? (record.links as Link[]) : []

  if (hasCategories && hasLinks) {
    return { blocks, categories, links }
  }

  const migrated: StoreFile = { blocks, categories, links }
  await writeStore(migrated)
  return migrated
}

// Store reads may migrate/seed the file, and writes are read-modify-write. Serializing
// them prevents concurrent startup reads from seeding different UUIDs and losing edits.
let storeQueue: Promise<void> = Promise.resolve()

function withStoreLock<T>(task: () => Promise<T>): Promise<T> {
  const result = storeQueue.then(task, task)
  storeQueue = result.then(
    () => undefined,
    () => undefined
  )
  return result
}

function registerStorageHandlers(): void {
  ipcMain.handle(BLOCKS_READ_CHANNEL, async (_event, legacyRaw?: unknown) =>
    withStoreLock(async () => (await readStore(legacyRaw)).blocks)
  )
  ipcMain.handle(CATEGORIES_READ_CHANNEL, async (_event, legacyRaw?: unknown) =>
    withStoreLock(async () => (await readStore(legacyRaw)).categories)
  )
  ipcMain.handle(LINKS_READ_CHANNEL, async (_event, legacyRaw?: unknown) =>
    withStoreLock(async () => (await readStore(legacyRaw)).links)
  )

  ipcMain.handle(BLOCKS_WRITE_CHANNEL, async (_event, blocks: unknown, legacyRaw?: unknown) => {
    if (!Array.isArray(blocks)) {
      throw new TypeError('writeBlocks expects an array of ContentBlock objects.')
    }

    const validBlocks = blocks.filter(isContentBlock)

    if (validBlocks.length !== blocks.length) {
      throw new TypeError('writeBlocks received an invalid ContentBlock.')
    }

    await withStoreLock(async () => {
      const store = await readStore(legacyRaw)
      await writeStore({ ...store, blocks: validBlocks })
    })
  })

  ipcMain.handle(
    CATEGORIES_WRITE_CHANNEL,
    async (_event, categories: unknown, legacyRaw?: unknown) => {
      if (!Array.isArray(categories)) {
        throw new TypeError('writeCategories expects an array of Category objects.')
      }

      const validCategories = categories.filter(isCategory)

      if (validCategories.length !== categories.length) {
        throw new TypeError('writeCategories received an invalid Category.')
      }

      await withStoreLock(async () => {
        const store = await readStore(legacyRaw)
        await writeStore({ ...store, categories: validCategories })
      })
    }
  )

  ipcMain.handle(LINKS_WRITE_CHANNEL, async (_event, links: unknown, legacyRaw?: unknown) => {
    if (!Array.isArray(links)) {
      throw new TypeError('writeLinks expects an array of Link objects.')
    }

    const validLinks = links.filter(isLink)

    if (validLinks.length !== links.length) {
      throw new TypeError('writeLinks received an invalid Link.')
    }

    await withStoreLock(async () => {
      const store = await readStore(legacyRaw)
      await writeStore({ ...store, links: validLinks })
    })
  })
}

function formatDateStamp(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${date.getFullYear()}-${month}-${day}`
}

function getBackupDefaultPath(): string {
  const fileName = `anikit-backup-${formatDateStamp(new Date())}.json`

  try {
    return join(app.getPath('documents'), fileName)
  } catch (error) {
    console.warn('[backup] Could not resolve the documents folder.', error)
    return fileName
  }
}

interface PendingImport {
  token: string
  data: BackupData
  filePath: string
}

let pendingImport: PendingImport | null = null

function registerBackupHandlers(): void {
  ipcMain.handle(BACKUP_EXPORT_CHANNEL, async (event): Promise<BackupExportResult> => {
    try {
      const options: SaveDialogOptions = {
        title: 'Export AniKit backup',
        defaultPath: getBackupDefaultPath(),
        filters: [{ name: 'AniKit backup', extensions: ['json'] }],
        properties: ['createDirectory', 'showOverwriteConfirmation']
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const selection = owner
        ? await dialog.showSaveDialog(owner, options)
        : await dialog.showSaveDialog(options)

      if (selection.canceled || !selection.filePath) return { status: 'canceled' }

      const filePath =
        extname(selection.filePath) === '' ? `${selection.filePath}.json` : selection.filePath
      const store = await withStoreLock(() => readStore(undefined))
      const data = {
        blocks: store.blocks,
        categories: store.categories,
        links: store.links
      }
      const document = createBackupDocument(data, app.getVersion())

      await fs.writeFile(filePath, `${JSON.stringify(document, null, 2)}\n`, 'utf8')

      return { status: 'exported', filePath, summary: summarizeBackup(data) }
    } catch (error) {
      console.error('[backup] Could not export backup.', error)
      return { status: 'error', message: 'The backup file could not be written.' }
    }
  })

  ipcMain.handle(BACKUP_PREPARE_CHANNEL, async (event): Promise<BackupPrepareResult> => {
    pendingImport = null

    try {
      const options: OpenDialogOptions = {
        title: 'Import AniKit backup',
        filters: [{ name: 'AniKit backup', extensions: ['json'] }],
        properties: ['openFile']
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const selection = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options)

      if (selection.canceled || selection.filePaths.length === 0) return { status: 'canceled' }

      const filePath = selection.filePaths[0]
      let fileSize: number

      try {
        const stats = await fs.stat(filePath)

        if (!stats.isFile()) {
          return { status: 'error', message: 'The selected file could not be read.' }
        }

        fileSize = stats.size
      } catch {
        return { status: 'error', message: 'The selected file could not be read.' }
      }

      if (fileSize > MAX_BACKUP_BYTES) {
        return {
          status: 'error',
          message: 'The selected file is too large to be an AniKit backup.'
        }
      }

      let raw: string

      try {
        raw = await fs.readFile(filePath, 'utf8')
      } catch {
        return { status: 'error', message: 'The selected file could not be read.' }
      }

      const parsed = parseBackup(raw)

      if (!parsed.ok) return { status: 'error', message: parsed.message }

      const current = await withStoreLock(() => readStore(undefined))
      const token = crypto.randomUUID()

      pendingImport = { token, data: parsed.data, filePath }

      return {
        status: 'ready',
        token,
        filePath,
        backup: summarizeBackup(parsed.data),
        replace: summarizeBackup({
          blocks: current.blocks,
          categories: current.categories,
          links: current.links
        })
      }
    } catch (error) {
      console.error('[backup] Could not read backup file.', error)
      return {
        status: 'error',
        message: 'The backup file could not be read.'
      }
    }
  })

  ipcMain.handle(
    BACKUP_IMPORT_CHANNEL,
    async (_event, token: unknown): Promise<BackupImportResult> => {
      const pending = pendingImport

      if (typeof token !== 'string' || pending === null || pending.token !== token) {
        return {
          status: 'error',
          message: 'The backup selection is no longer available. Choose the backup file again.'
        }
      }

      try {
        // Single validated replace: the whole store is written once from the parsed backup.
        await withStoreLock(() => writeStore(pending.data))
        pendingImport = null

        return { status: 'imported', summary: summarizeBackup(pending.data) }
      } catch (error) {
        console.error('[backup] Could not import backup.', error)
        pendingImport = null
        return {
          status: 'error',
          message:
            'The backup could not be imported. Check that the library file is writable, then try again.'
        }
      }
    }
  )

  ipcMain.handle(BACKUP_CANCEL_CHANNEL, (_event, token: unknown) => {
    if (typeof token === 'string' && pendingImport?.token === token) {
      pendingImport = null
    }
  })
}

const DIVIDER_DATA_URL_PREFIX = 'data:image/png;base64,'
const MAX_DIVIDER_PNG_BYTES = 32 * 1024 * 1024
const MAX_DIVIDER_PNG_DIMENSION = 8192
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function decodeDividerPng(
  dataUrl: string
): { bytes: Buffer; width: number; height: number } | null {
  if (!dataUrl.startsWith(DIVIDER_DATA_URL_PREFIX)) return null

  const base64 = dataUrl.slice(DIVIDER_DATA_URL_PREFIX.length)
  const maxBase64Length = Math.ceil((MAX_DIVIDER_PNG_BYTES * 4) / 3) + 4

  if (
    base64.length === 0 ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) ||
    base64.length > maxBase64Length
  ) {
    return null
  }

  const bytes = Buffer.from(base64, 'base64')

  if (bytes.length < 33 || bytes.length > MAX_DIVIDER_PNG_BYTES) return null
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return null
  if (bytes.toString('ascii', 12, 16) !== 'IHDR') return null

  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)

  if (
    width < 1 ||
    height < 1 ||
    width > MAX_DIVIDER_PNG_DIMENSION ||
    height > MAX_DIVIDER_PNG_DIMENSION
  ) {
    return null
  }

  return { bytes, width, height }
}

function getDividerDefaultPath(): string {
  const fileName = `anikit-divider-${formatDateStamp(new Date())}.png`

  try {
    return join(app.getPath('documents'), fileName)
  } catch (error) {
    console.warn('[divider] Could not resolve the documents folder.', error)
    return fileName
  }
}

function registerDividerHandlers(): void {
  ipcMain.handle(
    DIVIDER_EXPORT_CHANNEL,
    async (event, dataUrl: unknown): Promise<DividerExportResult> => {
      try {
        if (typeof dataUrl !== 'string') {
          return { status: 'error', message: 'The divider image data is invalid.' }
        }

        const png = decodeDividerPng(dataUrl)

        if (png === null) {
          return { status: 'error', message: 'The divider image data is invalid.' }
        }

        const options: SaveDialogOptions = {
          title: 'Export AniKit divider',
          defaultPath: getDividerDefaultPath(),
          filters: [{ name: 'PNG image', extensions: ['png'] }],
          properties: ['createDirectory', 'showOverwriteConfirmation']
        }
        const owner = BrowserWindow.fromWebContents(event.sender)
        const selection = owner
          ? await dialog.showSaveDialog(owner, options)
          : await dialog.showSaveDialog(options)

        if (selection.canceled || !selection.filePath) return { status: 'canceled' }

        const filePath =
          extname(selection.filePath) === '' ? `${selection.filePath}.png` : selection.filePath

        await fs.writeFile(filePath, png.bytes)

        return { status: 'exported', filePath, width: png.width, height: png.height }
      } catch (error) {
        console.error('[divider] Could not export divider PNG.', error)
        return { status: 'error', message: 'The divider PNG could not be written.' }
      }
    }
  )
}

const GIF_SOURCE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}
const GIF_SOURCE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif']
const MAX_GIF_SOURCE_BYTES = 20 * 1024 * 1024
const GIF_DATA_URL_PREFIX = 'data:image/gif;base64,'
const MAX_GIF_BYTES = 32 * 1024 * 1024
const MAX_GIF_DIMENSION = 4096

function getGifDefaultPath(): string {
  const fileName = `anikit-anim-${formatDateStamp(new Date())}.gif`

  try {
    return join(app.getPath('documents'), fileName)
  } catch (error) {
    console.warn('[gif] Could not resolve the documents folder.', error)
    return fileName
  }
}

function decodeGifDataUrl(
  dataUrl: string
): { bytes: Buffer; width: number; height: number } | null {
  if (!dataUrl.startsWith(GIF_DATA_URL_PREFIX)) return null

  const base64 = dataUrl.slice(GIF_DATA_URL_PREFIX.length)
  const maxBase64Length = Math.ceil((MAX_GIF_BYTES * 4) / 3) + 4

  if (
    base64.length === 0 ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) ||
    base64.length > maxBase64Length
  ) {
    return null
  }

  const bytes = Buffer.from(base64, 'base64')

  if (bytes.length < 14 || bytes.length > MAX_GIF_BYTES) return null

  const signature = bytes.toString('ascii', 0, 6)

  if (signature !== 'GIF87a' && signature !== 'GIF89a') return null

  const width = bytes.readUInt16LE(6)
  const height = bytes.readUInt16LE(8)

  if (width < 1 || height < 1 || width > MAX_GIF_DIMENSION || height > MAX_GIF_DIMENSION) {
    return null
  }

  return { bytes, width, height }
}

function registerGifHandlers(): void {
  ipcMain.handle(GIF_PICK_SOURCE_CHANNEL, async (event): Promise<GifSourcePickResult> => {
    try {
      const options: OpenDialogOptions = {
        title: 'Choose a source image',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: GIF_SOURCE_EXTENSIONS }]
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const selection = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options)

      if (selection.canceled || selection.filePaths.length === 0) return { status: 'canceled' }

      const filePath = selection.filePaths[0]
      const mimeType = GIF_SOURCE_MIME_TYPES[extname(filePath).toLowerCase()]

      if (mimeType === undefined) {
        return { status: 'error', message: 'The selected file is not a supported image.' }
      }

      let fileSize: number

      try {
        const stats = await fs.stat(filePath)

        if (!stats.isFile()) {
          return { status: 'error', message: 'The selected image could not be read.' }
        }

        fileSize = stats.size
      } catch {
        return { status: 'error', message: 'The selected image could not be read.' }
      }

      if (fileSize > MAX_GIF_SOURCE_BYTES) {
        return { status: 'error', message: 'The selected image is too large.' }
      }

      let bytes: Buffer

      try {
        bytes = await fs.readFile(filePath)
      } catch {
        return { status: 'error', message: 'The selected image could not be read.' }
      }

      return {
        status: 'loaded',
        filePath,
        fileName: basename(filePath),
        mimeType,
        dataUrl: `data:${mimeType};base64,${bytes.toString('base64')}`
      }
    } catch (error) {
      console.error('[gif] Could not read source image.', error)
      return { status: 'error', message: 'The selected image could not be read.' }
    }
  })

  ipcMain.handle(GIF_EXPORT_CHANNEL, async (event, dataUrl: unknown): Promise<GifExportResult> => {
    try {
      if (typeof dataUrl !== 'string') {
        return { status: 'error', message: 'The GIF image data is invalid.' }
      }

      const gif = decodeGifDataUrl(dataUrl)

      if (gif === null) {
        return { status: 'error', message: 'The GIF image data is invalid.' }
      }

      const options: SaveDialogOptions = {
        title: 'Export AniKit GIF',
        defaultPath: getGifDefaultPath(),
        filters: [{ name: 'GIF image', extensions: ['gif'] }],
        properties: ['createDirectory', 'showOverwriteConfirmation']
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const selection = owner
        ? await dialog.showSaveDialog(owner, options)
        : await dialog.showSaveDialog(options)

      if (selection.canceled || !selection.filePath) return { status: 'canceled' }

      const filePath =
        extname(selection.filePath) === '' ? `${selection.filePath}.gif` : selection.filePath

      await fs.writeFile(filePath, gif.bytes)

      return { status: 'exported', filePath, width: gif.width, height: gif.height }
    } catch (error) {
      console.error('[gif] Could not export GIF.', error)
      return { status: 'error', message: 'The GIF file could not be written.' }
    }
  })
}

function getPostDefaultPath(): string {
  const fileName = `anikit-post-${formatDateStamp(new Date())}.md`

  try {
    return join(app.getPath('documents'), fileName)
  } catch (error) {
    console.warn('[post] Could not resolve the documents folder.', error)
    return fileName
  }
}

function registerPostHandlers(): void {
  ipcMain.handle(
    POST_EXPORT_CHANNEL,
    async (event, content: unknown): Promise<PostExportResult> => {
      try {
        if (typeof content !== 'string' || content.length === 0) {
          return { status: 'error', message: 'There is no post content to export.' }
        }

        const options: SaveDialogOptions = {
          title: 'Export AniKit post',
          defaultPath: getPostDefaultPath(),
          filters: [{ name: 'Markdown', extensions: ['md'] }],
          properties: ['createDirectory', 'showOverwriteConfirmation']
        }
        const owner = BrowserWindow.fromWebContents(event.sender)
        const selection = owner
          ? await dialog.showSaveDialog(owner, options)
          : await dialog.showSaveDialog(options)

        if (selection.canceled || !selection.filePath) return { status: 'canceled' }

        const filePath =
          extname(selection.filePath) === '' ? `${selection.filePath}.md` : selection.filePath

        await fs.writeFile(filePath, content, 'utf8')

        return { status: 'exported', filePath }
      } catch (error) {
        console.error('[post] Could not export post.', error)
        return { status: 'error', message: 'The post file could not be written.' }
      }
    }
  )
}

const CATBOX_UPLOAD_URL = 'https://catbox.moe/user/api.php'
const CATBOX_IMAGE_ONLY_MESSAGE = 'Only image files are supported.'
const CATBOX_TOO_LARGE_MESSAGE =
  'The selected file is too large. Catbox accepts files up to 200 MB.'
const CATBOX_UNREADABLE_MESSAGE = 'The selected file could not be read.'

type CatboxPathDescription = { ok: true; info: CatboxFileInfo } | { ok: false; message: string }

async function describeCatboxPath(filePath: string): Promise<CatboxPathDescription> {
  const mimeType = CATBOX_IMAGE_MIME_TYPES[extname(filePath).toLowerCase()]

  if (mimeType === undefined) return { ok: false, message: CATBOX_IMAGE_ONLY_MESSAGE }

  let stats: Awaited<ReturnType<typeof fs.stat>>

  try {
    stats = await fs.stat(filePath)
  } catch {
    return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
  }

  if (!stats.isFile()) return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
  if (stats.size > CATBOX_MAX_FILE_BYTES) return { ok: false, message: CATBOX_TOO_LARGE_MESSAGE }

  return {
    ok: true,
    info: {
      fileName: basename(filePath),
      size: stats.size,
      mimeType,
      input: { kind: 'path', filePath }
    }
  }
}

type CatboxUploadSource =
  { ok: true; info: CatboxFileInfo; blob: Blob } | { ok: false; message: string }

async function resolveCatboxUploadSource(input: unknown): Promise<CatboxUploadSource> {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
  }

  const candidate = input as Record<string, unknown>

  if (candidate.kind === 'path') {
    if (typeof candidate.filePath !== 'string' || candidate.filePath.trim() === '') {
      return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
    }

    const described = await describeCatboxPath(candidate.filePath)

    if (!described.ok) return described

    try {
      const blob = await openAsBlob(candidate.filePath, { type: described.info.mimeType })
      return { ok: true, info: described.info, blob }
    } catch {
      return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
    }
  }

  if (candidate.kind === 'bytes') {
    const rawBytes = candidate.bytes
    const rawFileName = candidate.fileName

    if (typeof rawFileName !== 'string' || rawFileName.trim() === '') {
      return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
    }
    if (!(rawBytes instanceof Uint8Array)) {
      return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
    }

    const fileName = basename(rawFileName)
    const mimeType = CATBOX_IMAGE_MIME_TYPES[extname(fileName).toLowerCase()]

    if (mimeType === undefined) return { ok: false, message: CATBOX_IMAGE_ONLY_MESSAGE }
    if (rawBytes.byteLength > CATBOX_MAX_FILE_BYTES) {
      return { ok: false, message: CATBOX_TOO_LARGE_MESSAGE }
    }

    const bytes = new Uint8Array(rawBytes)
    const blob = new Blob([bytes], { type: mimeType })

    return {
      ok: true,
      info: {
        fileName,
        size: bytes.byteLength,
        mimeType,
        input: { kind: 'bytes', fileName, bytes }
      },
      blob
    }
  }

  return { ok: false, message: CATBOX_UNREADABLE_MESSAGE }
}

function registerCatboxHandlers(): void {
  ipcMain.handle(CATBOX_PICK_FILE_CHANNEL, async (event): Promise<CatboxPickResult> => {
    try {
      const options: OpenDialogOptions = {
        title: 'Choose an image for Catbox',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: CATBOX_IMAGE_EXTENSIONS }]
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const selection = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options)

      if (selection.canceled || selection.filePaths.length === 0) return { status: 'canceled' }

      const described = await describeCatboxPath(selection.filePaths[0])

      if (!described.ok) return { status: 'error', message: described.message }

      return { status: 'selected', ...described.info }
    } catch (error) {
      console.error('[catbox] Could not pick a file.', error)
      return { status: 'error', message: 'The file picker could not be opened.' }
    }
  })

  ipcMain.handle(
    CATBOX_UPLOAD_CHANNEL,
    async (_event, input: unknown): Promise<CatboxUploadResult> => {
      try {
        const source = await resolveCatboxUploadSource(input)

        if (!source.ok) return { status: 'error', message: source.message }

        const form = new FormData()
        form.append('reqtype', 'fileupload')
        form.append('fileToUpload', source.blob, source.info.fileName)

        const response = await fetch(CATBOX_UPLOAD_URL, { method: 'POST', body: form })
        const responseText = (await response.text()).trim()

        if (!responseText.startsWith('https://')) {
          return {
            status: 'error',
            message: responseText || `Catbox upload failed with HTTP ${response.status}.`
          }
        }

        return { status: 'uploaded', url: responseText }
      } catch (error) {
        console.error('[catbox] Upload failed.', error)
        return {
          status: 'error',
          message: 'Could not upload to Catbox. Check your connection and try again.'
        }
      }
    }
  )
}

async function processProfileImageFile(filePath: string): Promise<ProfileImagePickResult> {
  try {
    let fileSize: number

    try {
      const stats = await fs.stat(filePath)

      if (!stats.isFile()) {
        return { status: 'error', message: 'The selected profile picture could not be read.' }
      }

      fileSize = stats.size
    } catch {
      return { status: 'error', message: 'The selected profile picture could not be read.' }
    }

    if (fileSize > PROFILE_IMAGE_MAX_BYTES) {
      return { status: 'error', message: 'Profile pictures must be 5 MB or smaller.' }
    }

    const image = nativeImage.createFromPath(filePath)

    if (image.isEmpty()) {
      return { status: 'error', message: 'Choose a valid image file.' }
    }

    const size = image.getSize()
    const longestEdge = Math.max(size.width, size.height)
    const scale = Math.min(1, PROFILE_AVATAR_MAX_DIMENSION / Math.max(1, longestEdge))
    const avatar =
      scale < 1
        ? image.resize({
            width: Math.max(1, Math.round(size.width * scale)),
            height: Math.max(1, Math.round(size.height * scale)),
            quality: 'good'
          })
        : image
    const bytes = avatar.toPNG()

    if (bytes.length === 0) {
      return { status: 'error', message: 'Choose a valid image file.' }
    }

    const dataUrl = `data:image/png;base64,${bytes.toString('base64')}`

    if (dataUrl.length > PROFILE_AVATAR_DATA_URL_MAX_LENGTH) {
      return {
        status: 'error',
        message: 'This profile picture is too large to store. Choose a smaller image.'
      }
    }

    return { status: 'selected', fileName: basename(filePath), dataUrl }
  } catch (error) {
    console.error('[profile] Could not read the selected profile picture.', error)
    return { status: 'error', message: 'The selected profile picture could not be read.' }
  }
}

function registerProfileHandlers(): void {
  ipcMain.handle(PROFILE_PICK_IMAGE_CHANNEL, async (event): Promise<ProfileImagePickResult> => {
    try {
      const options: OpenDialogOptions = {
        title: 'Choose profile picture',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: [...PROFILE_IMAGE_EXTENSIONS] }]
      }
      const owner = BrowserWindow.fromWebContents(event.sender)
      const selection = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options)

      if (selection.canceled || selection.filePaths.length === 0) return { status: 'canceled' }

      return await processProfileImageFile(selection.filePaths[0])
    } catch (error) {
      console.error('[profile] Could not read the selected profile picture.', error)
      return { status: 'error', message: 'The selected profile picture could not be read.' }
    }
  })

  ipcMain.handle(
    PROFILE_PROCESS_IMAGE_CHANNEL,
    async (_event, filePath: unknown): Promise<ProfileImagePickResult> => {
      if (typeof filePath !== 'string' || filePath.trim() === '') {
        return { status: 'error', message: 'The dropped profile picture could not be read.' }
      }

      return processProfileImageFile(filePath)
    }
  )
}

function getProfileLayoutImageDirectory(kind: ProfileLayoutImageKind): string {
  return join(
    app.getPath('userData'),
    PROFILE_LAYOUT_IMAGE_DIRECTORY,
    PROFILE_LAYOUT_IMAGE_FOLDERS[kind]
  )
}

function getProfileLayoutImageMimeType(fileName: string): string | null {
  const extension = extname(fileName).slice(1).toLowerCase()

  return PROFILE_LAYOUT_IMAGE_MIME_TYPES[extension] ?? null
}

function isSafeProfileLayoutImageId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.trim() === value &&
    basename(value) === value &&
    getProfileLayoutImageMimeType(value) !== null
  )
}

function getProfileLayoutImageMetadataFilePath(): string {
  return join(
    app.getPath('userData'),
    PROFILE_LAYOUT_IMAGE_DIRECTORY,
    PROFILE_LAYOUT_IMAGE_METADATA_FILE_NAME
  )
}

function createEmptyProfileLayoutImageMetadataStore(): ProfileLayoutImageMetadataStore {
  return { banners: {}, icons: {} }
}

async function readProfileLayoutImageMetadataFile(): Promise<ProfileLayoutImageMetadataStore> {
  const filePath = getProfileLayoutImageMetadataFilePath()
  let contents: string

  try {
    contents = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return createEmptyProfileLayoutImageMetadataStore()
    }

    throw error
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(contents)
  } catch {
    console.warn(`[profile-layouts] Could not parse "${filePath}".`)
    return createEmptyProfileLayoutImageMetadataStore()
  }

  const store = createEmptyProfileLayoutImageMetadataStore()

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return store

  const record = parsed as Record<string, unknown>

  for (const folder of ['banners', 'icons'] as const) {
    const bucket = record[folder]

    if (typeof bucket !== 'object' || bucket === null || Array.isArray(bucket)) continue

    for (const [id, value] of Object.entries(bucket as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) continue

      const candidate = value as Record<string, unknown>
      const title = typeof candidate.title === 'string' ? candidate.title : ''
      const description = typeof candidate.description === 'string' ? candidate.description : ''

      if (typeof candidate.title !== 'string' && typeof candidate.description !== 'string') continue

      store[folder][id] = { title, description }
    }
  }

  return store
}

async function writeProfileLayoutImageMetadataFile(
  store: ProfileLayoutImageMetadataStore
): Promise<void> {
  const filePath = getProfileLayoutImageMetadataFilePath()
  await fs.mkdir(dirname(filePath), { recursive: true })

  const serialized = `${JSON.stringify(store, null, 2)}\n`
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`

  try {
    await fs.writeFile(tempPath, serialized, 'utf8')

    try {
      await fs.rename(tempPath, filePath)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code

      if (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY' && code !== 'EEXIST') {
        throw error
      }

      await fs.writeFile(filePath, serialized, 'utf8')
    }
  } finally {
    await fs.rm(tempPath, { force: true }).catch(() => undefined)
  }
}

let profileLayoutMetadataQueue: Promise<void> = Promise.resolve()

function withProfileLayoutMetadataLock<T>(task: () => Promise<T>): Promise<T> {
  const result = profileLayoutMetadataQueue.then(task, task)
  profileLayoutMetadataQueue = result.then(
    () => undefined,
    () => undefined
  )
  return result
}

function isProfileLayoutImageMetadata(value: unknown): value is ProfileLayoutImageMetadata {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false

  const candidate = value as Partial<ProfileLayoutImageMetadata>

  return typeof candidate.title === 'string' && typeof candidate.description === 'string'
}

function getProfileLayoutDownloadDateStamp(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

function getProfileLayoutImageDownloadFileName(
  title: string,
  kind: ProfileLayoutImageKind,
  extension: string
): string {
  const fallback = `anikit-${kind}-${getProfileLayoutDownloadDateStamp()}.${extension}`
  const sanitized = Array.from(title, (character) => {
    const code = character.charCodeAt(0)

    return code <= 0x1f || '<>:"/\\|?*'.includes(character) ? ' ' : character
  }).join('')
  const stem = sanitized
    .replace(/\s+/g, ' ')
    .replace(/\.(png|jpe?g|gif|webp|bmp)$/i, '')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 80)
    .trim()

  return stem === '' ? fallback : `${stem}.${extension}`
}

function getProfileLayoutImageLabel(kind: ProfileLayoutImageKind): string {
  return kind === 'banner' ? 'Banner images' : 'Profile icon images'
}

async function listProfileLayoutImageFiles(
  kind: ProfileLayoutImageKind
): Promise<ProfileLayoutImage[]> {
  const directory = getProfileLayoutImageDirectory(kind)

  await fs.mkdir(directory, { recursive: true })
  const metadataStore = await withProfileLayoutMetadataLock(() =>
    readProfileLayoutImageMetadataFile()
  )
  const metadata = metadataStore[PROFILE_LAYOUT_IMAGE_FOLDERS[kind]]
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const images: ProfileLayoutImage[] = []

  for (const entry of entries) {
    if (!entry.isFile()) continue

    const mimeType = getProfileLayoutImageMimeType(entry.name)

    if (mimeType === null) continue

    try {
      const stats = await fs.stat(join(directory, entry.name))

      if (!stats.isFile() || stats.size > PROFILE_LAYOUT_IMAGE_MAX_BYTES) continue

      const bytes = await fs.readFile(join(directory, entry.name))

      images.push({
        id: entry.name,
        kind,
        title: metadata[entry.name]?.title ?? '',
        description: metadata[entry.name]?.description ?? '',
        mimeType,
        size: bytes.byteLength,
        addedAt: stats.mtime.toISOString(),
        dataUrl: `data:${mimeType};base64,${bytes.toString('base64')}`
      })
    } catch (error) {
      console.warn(`[profile-layouts] Could not read ${kind} image ${entry.name}.`, error)
    }
  }

  images.sort(
    (left, right) => right.addedAt.localeCompare(left.addedAt) || right.id.localeCompare(left.id)
  )

  return images
}

function registerProfileLayoutHandlers(): void {
  ipcMain.handle(
    PROFILE_LAYOUT_PICK_IMAGE_CHANNEL,
    async (event, kind: unknown): Promise<ProfileLayoutImagePickResult> => {
      if (!isProfileLayoutImageKind(kind)) {
        return { status: 'error', message: 'The image type is not supported.' }
      }

      let destination: string | null = null

      try {
        const options: OpenDialogOptions = {
          title: `Choose ${kind === 'banner' ? 'a banner' : 'a profile icon'} image`,
          properties: ['openFile'],
          filters: [{ name: 'Images', extensions: [...PROFILE_LAYOUT_IMAGE_EXTENSIONS] }]
        }
        const owner = BrowserWindow.fromWebContents(event.sender)
        const selection = owner
          ? await dialog.showOpenDialog(owner, options)
          : await dialog.showOpenDialog(options)

        if (selection.canceled || selection.filePaths.length === 0) return { status: 'canceled' }

        const filePath = selection.filePaths[0]
        let fileSize: number

        try {
          const stats = await fs.stat(filePath)

          if (!stats.isFile()) {
            return { status: 'error', message: 'The selected image could not be read.' }
          }

          fileSize = stats.size
        } catch {
          return { status: 'error', message: 'The selected image could not be read.' }
        }

        if (fileSize > PROFILE_LAYOUT_IMAGE_MAX_BYTES) {
          return {
            status: 'error',
            message: `${getProfileLayoutImageLabel(kind)} must be 10 MB or smaller.`
          }
        }

        const extension = extname(filePath).slice(1).toLowerCase()
        const mimeType = PROFILE_LAYOUT_IMAGE_MIME_TYPES[extension]

        if (mimeType === undefined) {
          return {
            status: 'error',
            message: 'Choose a PNG, JPEG, GIF, WebP, or BMP image.'
          }
        }

        const image = nativeImage.createFromPath(filePath)

        if (image.isEmpty()) {
          return { status: 'error', message: 'Choose a valid image file.' }
        }

        const directory = getProfileLayoutImageDirectory(kind)
        const id = `${crypto.randomUUID()}.${extension}`

        await fs.mkdir(directory, { recursive: true })
        destination = join(directory, id)
        await fs.copyFile(filePath, destination)
        const addedAt = new Date()
        await fs.utimes(destination, addedAt, addedAt)

        const [bytes, stats] = await Promise.all([fs.readFile(destination), fs.stat(destination)])

        if (bytes.byteLength > PROFILE_LAYOUT_IMAGE_MAX_BYTES) {
          await fs.rm(destination, { force: true })
          destination = null
          return {
            status: 'error',
            message: `${getProfileLayoutImageLabel(kind)} must be 10 MB or smaller.`
          }
        }

        destination = null

        return {
          status: 'selected',
          image: {
            id,
            kind,
            title: '',
            description: '',
            mimeType,
            size: bytes.byteLength,
            addedAt: stats.mtime.toISOString(),
            dataUrl: `data:${mimeType};base64,${bytes.toString('base64')}`
          }
        }
      } catch (error) {
        if (destination !== null) {
          await fs.rm(destination, { force: true }).catch(() => {})
        }

        console.error('[profile-layouts] Could not save the selected image.', error)
        return { status: 'error', message: 'The selected image could not be saved.' }
      }
    }
  )

  ipcMain.handle(
    PROFILE_LAYOUT_LIST_IMAGES_CHANNEL,
    async (_event, kind: unknown): Promise<ProfileLayoutImageListResult> => {
      if (!isProfileLayoutImageKind(kind)) {
        return { status: 'error', message: 'The image type is not supported.' }
      }

      try {
        return { status: 'ok', images: await listProfileLayoutImageFiles(kind) }
      } catch (error) {
        console.error('[profile-layouts] Could not load saved images.', error)
        return { status: 'error', message: 'Profile layout images could not be loaded.' }
      }
    }
  )

  ipcMain.handle(
    PROFILE_LAYOUT_UPDATE_IMAGE_METADATA_CHANNEL,
    async (
      _event,
      kind: unknown,
      id: unknown,
      metadata: unknown
    ): Promise<ProfileLayoutImageMetadataUpdateResult> => {
      if (
        !isProfileLayoutImageKind(kind) ||
        !isSafeProfileLayoutImageId(id) ||
        !isProfileLayoutImageMetadata(metadata)
      ) {
        return { status: 'error', message: 'The image details could not be saved.' }
      }

      const next = {
        title: metadata.title.trim(),
        description: metadata.description.trim()
      }

      try {
        return await withProfileLayoutMetadataLock(
          async (): Promise<ProfileLayoutImageMetadataUpdateResult> => {
            const imagePath = join(getProfileLayoutImageDirectory(kind), id)
            const stats = await fs.stat(imagePath).catch(() => null)

            if (!stats?.isFile()) {
              return { status: 'error', message: 'The selected image is no longer available.' }
            }

            const store = await readProfileLayoutImageMetadataFile()
            store[PROFILE_LAYOUT_IMAGE_FOLDERS[kind]][id] = next
            await writeProfileLayoutImageMetadataFile(store)
            return { status: 'saved', title: next.title, description: next.description }
          }
        )
      } catch (error) {
        console.error('[profile-layouts] Could not save the image details.', error)
        return { status: 'error', message: 'The image details could not be saved.' }
      }
    }
  )

  ipcMain.handle(
    PROFILE_LAYOUT_DOWNLOAD_IMAGE_CHANNEL,
    async (event, kind: unknown, id: unknown): Promise<ProfileLayoutImageDownloadResult> => {
      if (!isProfileLayoutImageKind(kind) || !isSafeProfileLayoutImageId(id)) {
        return { status: 'error', message: 'The selected image could not be downloaded.' }
      }

      try {
        const extension = extname(id).slice(1).toLowerCase()
        const sourcePath = join(getProfileLayoutImageDirectory(kind), id)
        const stats = await fs.stat(sourcePath).catch(() => null)

        if (!stats?.isFile()) {
          return { status: 'error', message: 'The selected image is no longer available.' }
        }

        const metadataStore = await withProfileLayoutMetadataLock(() =>
          readProfileLayoutImageMetadataFile()
        )
        const title = metadataStore[PROFILE_LAYOUT_IMAGE_FOLDERS[kind]][id]?.title ?? ''
        const fileName = getProfileLayoutImageDownloadFileName(title, kind, extension)
        const options: SaveDialogOptions = {
          title: kind === 'banner' ? 'Save banner image' : 'Save profile icon',
          defaultPath: join(app.getPath('downloads'), fileName),
          filters: [
            {
              name: kind === 'banner' ? 'Banner image' : 'Profile icon image',
              extensions: [extension]
            }
          ],
          properties: ['createDirectory', 'showOverwriteConfirmation']
        }
        const owner = BrowserWindow.fromWebContents(event.sender)
        const selection = owner
          ? await dialog.showSaveDialog(owner, options)
          : await dialog.showSaveDialog(options)

        if (selection.canceled || !selection.filePath) return { status: 'canceled' }

        const bytes = await fs.readFile(sourcePath)
        await fs.writeFile(selection.filePath, bytes)
        return { status: 'exported', filePath: selection.filePath }
      } catch (error) {
        console.error('[profile-layouts] Could not download the saved image.', error)
        return { status: 'error', message: 'The image could not be downloaded.' }
      }
    }
  )

  ipcMain.handle(
    PROFILE_LAYOUT_REMOVE_IMAGE_CHANNEL,
    async (_event, kind: unknown, id: unknown): Promise<ProfileLayoutImageRemoveResult> => {
      if (!isProfileLayoutImageKind(kind) || !isSafeProfileLayoutImageId(id)) {
        return {
          status: 'error',
          message: 'The selected profile layout image could not be removed.'
        }
      }

      try {
        await withProfileLayoutMetadataLock(async () => {
          await fs.rm(join(getProfileLayoutImageDirectory(kind), id), { force: true })

          try {
            const store = await readProfileLayoutImageMetadataFile()
            const metadata = store[PROFILE_LAYOUT_IMAGE_FOLDERS[kind]]

            if (Object.prototype.hasOwnProperty.call(metadata, id)) {
              delete metadata[id]
              await writeProfileLayoutImageMetadataFile(store)
            }
          } catch (metadataError) {
            console.warn('[profile-layouts] Could not remove the image details.', metadataError)
          }
        })
        return { status: 'removed' }
      } catch (error) {
        console.error('[profile-layouts] Could not remove the saved image.', error)
        return {
          status: 'error',
          message: 'The selected profile layout image could not be removed.'
        }
      }
    }
  )
}

const LOCAL_FONT_QUERY = `(async () => {
  if (typeof queryLocalFonts !== 'function') return null
  try {
    const fonts = await queryLocalFonts()
    if (!Array.isArray(fonts)) return null
    return fonts.map((font) => (font && typeof font.family === 'string' ? font.family : ''))
  } catch {
    return null
  }
})()`

async function readInstalledFontFamilies(webContents: WebContents): Promise<string[]> {
  try {
    const families = await webContents.executeJavaScript(LOCAL_FONT_QUERY, true)
    const normalized = normalizeFontFamilies(families)

    if (normalized.length > 0) return normalized
  } catch (error) {
    console.warn('[fonts] Could not query installed fonts; using the curated fallback.', error)
  }

  return normalizeFontFamilies(FALLBACK_FONT_FAMILIES)
}

function registerFontHandlers(): void {
  ipcMain.handle(INSTALLED_FONTS_CHANNEL, async (event): Promise<string[]> => {
    if (event.sender.isDestroyed()) return normalizeFontFamilies(FALLBACK_FONT_FAMILIES)

    return readInstalledFontFamilies(event.sender)
  })
}

/**
 * Packaged renderer pages load from file://, whose opaque origin sends no
 * useful Referer. YouTube rejects embedded players without one (Error 153).
 * Supply a stable app referer only for the two YouTube embed endpoints.
 */
function registerYouTubeEmbedReferer(): void {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: ['https://www.youtube.com/embed/*', 'https://www.youtube-nocookie.com/embed/*']
    },
    (details, callback) => {
      const hasReferer = Object.keys(details.requestHeaders).some(
        (name) => name.toLowerCase() === 'referer' && details.requestHeaders[name].trim() !== ''
      )

      if (!hasReferer) {
        details.requestHeaders.Referer = 'https://com.anikit.app/'
      }

      callback({ requestHeaders: details.requestHeaders })
    }
  )
}

function createWindow(): void {
  Menu.setApplicationMenu(null)

  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1160,
    height: 720,
    minWidth: 840,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  registerYouTubeEmbedReferer()
  registerStorageHandlers()
  registerBackupHandlers()
  registerDividerHandlers()
  registerGifHandlers()
  registerPostHandlers()
  registerCatboxHandlers()
  registerFontHandlers()
  registerProfileHandlers()
  registerProfileLayoutHandlers()
  registerLyricsGatewayHandlers()

  // Set app user model id for windows
  electronApp.setAppUserModelId('com.anikit.app')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
