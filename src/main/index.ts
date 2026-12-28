import { app, shell, BrowserWindow, Menu, ipcMain } from 'electron'
import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { BLOCK_CATEGORIES, type ContentBlock } from '../renderer/src/types/block'

const BLOCKS_FILE_NAME = 'anikit-blocks.json'
const BLOCKS_READ_CHANNEL = 'blocks:read'
const BLOCKS_WRITE_CHANNEL = 'blocks:write'

// TODO: Real migratory-birds markdown is still pending; keep this placeholder until it is supplied.
const MIGRATORY_BIRDS_MARKDOWN = `## Migratory Birds

_Migratory birds markdown placeholder. Replace this body with the supplied copy._
`

const BANGER_PLACEHOLDER = 'A short placeholder for a banger pick.'

function getBlocksFilePath(): string {
  return join(app.getPath('userData'), BLOCKS_FILE_NAME)
}

function isBlockCategory(value: unknown): value is ContentBlock['category'] {
  return typeof value === 'string' && (BLOCK_CATEGORIES as readonly string[]).includes(value)
}

function isContentBlock(value: unknown): value is ContentBlock {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Record<string, unknown>

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    isBlockCategory(candidate.category) &&
    typeof candidate.body === 'string' &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every((tag) => typeof tag === 'string') &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  )
}

function parseBlocks(raw: string): ContentBlock[] | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isContentBlock) : null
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

async function writeBlocksFile(blocks: ContentBlock[]): Promise<void> {
  const filePath = getBlocksFilePath()
  await fs.mkdir(dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, `${JSON.stringify(blocks, null, 2)}\n`, 'utf8')
}

async function readOrInitializeBlocks(legacyRaw: unknown): Promise<ContentBlock[]> {
  const filePath = getBlocksFilePath()
  let contents: string

  try {
    contents = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error

    const migrated = typeof legacyRaw === 'string' ? parseBlocks(legacyRaw) : null
    const blocks = migrated ?? createSeedBlocks()
    await writeBlocksFile(blocks)
    return blocks
  }

  const blocks = parseBlocks(contents)

  if (blocks === null) {
    console.warn(`[blocks] Could not parse "${filePath}".`)
    return []
  }

  return blocks
}

function registerBlockStorageHandlers(): void {
  ipcMain.handle(BLOCKS_READ_CHANNEL, (_event, legacyRaw?: unknown) =>
    readOrInitializeBlocks(legacyRaw)
  )

  ipcMain.handle(BLOCKS_WRITE_CHANNEL, async (_event, blocks: unknown) => {
    if (!Array.isArray(blocks)) {
      throw new TypeError('writeBlocks expects an array of ContentBlock objects.')
    }

    const validBlocks = blocks.filter(isContentBlock)

    if (validBlocks.length !== blocks.length) {
      throw new TypeError('writeBlocks received an invalid ContentBlock.')
    }

    await writeBlocksFile(validBlocks)
  })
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
  registerBlockStorageHandlers()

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
