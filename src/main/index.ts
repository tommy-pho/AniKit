import { app, shell, BrowserWindow, Menu, ipcMain } from 'electron'
import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { BLOCK_CATEGORIES, type ContentBlock } from '../renderer/src/types/block'
import type { Category } from '../renderer/src/types/category'
import { CATEGORY_METADATA } from '../renderer/src/types/categories'

const BLOCKS_FILE_NAME = 'anikit-blocks.json'
const BLOCKS_READ_CHANNEL = 'blocks:read'
const BLOCKS_WRITE_CHANNEL = 'blocks:write'
const CATEGORIES_READ_CHANNEL = 'categories:read'
const CATEGORIES_WRITE_CHANNEL = 'categories:write'

// TODO: Real migratory-birds markdown is still pending; keep this placeholder until it is supplied.
const MIGRATORY_BIRDS_MARKDOWN = `## Migratory Birds

_Migratory birds markdown placeholder. Replace this body with the supplied copy._
`

const BANGER_PLACEHOLDER = 'A short placeholder for a banger pick.'

function getBlocksFilePath(): string {
  return join(app.getPath('userData'), BLOCKS_FILE_NAME)
}

interface BlocksFile {
  blocks: ContentBlock[]
  categories: Category[]
}

function isContentBlock(value: unknown): value is ContentBlock {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Record<string, unknown>

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.category === 'string' &&
    typeof candidate.body === 'string' &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every((tag) => typeof tag === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  )
}

function isCategory(value: unknown): value is Category {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Record<string, unknown>

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.key === 'string' &&
    typeof candidate.label === 'string' &&
    typeof candidate.description === 'string' &&
    typeof candidate.accent === 'string'
  )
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
      body: MIGRATORY_BIRDS_MARKDOWN,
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

async function writeStore(store: BlocksFile): Promise<void> {
  const filePath = getBlocksFilePath()
  await fs.mkdir(dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
}

async function readStore(legacyRaw: unknown): Promise<BlocksFile> {
  const filePath = getBlocksFilePath()
  let contents: string

  try {
    contents = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error

    const legacyBlocks = typeof legacyRaw === 'string' ? parseLegacyBlocks(legacyRaw) : null
    const store: BlocksFile = {
      blocks: legacyBlocks ?? createSeedBlocks(),
      categories: createDefaultCategories()
    }
    await writeStore(store)
    return store
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(contents)
  } catch {
    console.warn(`[blocks] Could not parse "${filePath}".`)
    return { blocks: [], categories: createDefaultCategories() }
  }

  if (Array.isArray(parsed)) {
    const migrated: BlocksFile = {
      blocks: parsed as ContentBlock[],
      categories: createDefaultCategories()
    }
    await writeStore(migrated)
    return migrated
  }

  if (typeof parsed !== 'object' || parsed === null) {
    console.warn(`[blocks] Unexpected data in "${filePath}".`)
    return { blocks: [], categories: createDefaultCategories() }
  }

  const record = parsed as Record<string, unknown>
  const blocks = Array.isArray(record.blocks) ? (record.blocks as ContentBlock[]) : []

  if (Array.isArray(record.categories)) {
    return { blocks, categories: record.categories as Category[] }
  }

  const migrated: BlocksFile = {
    blocks,
    categories: createDefaultCategories()
  }
  await writeStore(migrated)
  return migrated
}

function registerStorageHandlers(): void {
  ipcMain.handle(
    BLOCKS_READ_CHANNEL,
    async (_event, legacyRaw?: unknown) => (await readStore(legacyRaw)).blocks
  )
  ipcMain.handle(
    CATEGORIES_READ_CHANNEL,
    async (_event, legacyRaw?: unknown) => (await readStore(legacyRaw)).categories
  )

  ipcMain.handle(BLOCKS_WRITE_CHANNEL, async (_event, blocks: unknown, legacyRaw?: unknown) => {
    if (!Array.isArray(blocks)) {
      throw new TypeError('writeBlocks expects an array of ContentBlock objects.')
    }

    const validBlocks = blocks.filter(isContentBlock)

    if (validBlocks.length !== blocks.length) {
      throw new TypeError('writeBlocks received an invalid ContentBlock.')
    }

    const store = await readStore(legacyRaw)
    await writeStore({ ...store, blocks: validBlocks })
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

      const store = await readStore(legacyRaw)
      await writeStore({ ...store, categories: validCategories })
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
  registerStorageHandlers()

  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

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
