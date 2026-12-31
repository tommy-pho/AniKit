import { useState } from 'react'
import './App.css'
import brandLogo from '../../../icon/ak-logo-v2-transparent.svg'
import BlockEditor from './components/BlockEditor'
import BlockGrid from './components/BlockGrid'
import Button from './components/Button'
import CategoriesView from './components/CategoriesView'
import CategoryFilter, { type CategoryFilterValue } from './components/CategoryFilter'
import ComposeView from './components/ComposeView'
import DividersView from './components/DividersView'
import GifMakerView from './components/GifMakerView'
import HomeView from './components/HomeView'
import LyricsView from './components/LyricsView'
import ProfileMenu from './components/ProfileMenu'
import ProfileLayoutsView from './components/ProfileLayoutsView'
import SettingsView from './components/SettingsView'
import { SIDEBAR_SECTIONS, type AppSection } from './types/section'
import type { BackupSummary } from './types/backup'
import type { ContentBlock } from './types/block'

type EditorTarget = { mode: 'create' } | { mode: 'edit'; block: ContentBlock } | null
type BackupBusy = 'export' | 'prepare-import' | 'confirm-import' | null

interface PendingImport {
  token: string
  fileName: string
  backup: BackupSummary
  replace: BackupSummary
}

interface BackupNotice {
  kind: 'success' | 'error'
  text: string
}

function formatCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function formatSummary(summary: BackupSummary): string {
  const blocks = formatCount(summary.blocks, 'block', 'blocks')
  const categories = formatCount(summary.categories, 'category', 'categories')
  const links = formatCount(summary.links, 'link', 'links')

  return `${blocks}, ${categories} and ${links}`
}

function getFileName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || filePath
}

function App(): React.JSX.Element {
  const [activeSection, setActiveSection] = useState<AppSection>('Home')
  const [composeOpen, setComposeOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState<CategoryFilterValue>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [editorTarget, setEditorTarget] = useState<EditorTarget>(null)
  const [libraryRevision, setLibraryRevision] = useState(0)
  const [filterRevision, setFilterRevision] = useState(0)
  const [backupBusy, setBackupBusy] = useState<BackupBusy>(null)
  const [backupNotice, setBackupNotice] = useState<BackupNotice | null>(null)
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null)

  const openCreateEditor = (): void => setEditorTarget({ mode: 'create' })
  const openEditEditor = (block: ContentBlock): void => setEditorTarget({ mode: 'edit', block })
  const closeEditor = (): void => setEditorTarget(null)
  const handleSelectSection = (item: AppSection): void => {
    setComposeOpen(false)
    setActiveSection(item)
  }
  const openCompose = (): void => {
    setEditorTarget(null)
    setComposeOpen(true)
  }
  const refreshLibrary = (): void => setLibraryRevision((revision) => revision + 1)
  const handleCategoriesChanged = (removedKey?: string): void => {
    if (removedKey !== undefined && activeCategory === removedKey) setActiveCategory('all')
    setLibraryRevision((revision) => revision + 1)
    setFilterRevision((revision) => revision + 1)
  }
  const defaultEditorCategory = activeCategory === 'all' ? 'other' : activeCategory
  const hasPendingImport = pendingImport !== null
  const exportLoading = backupBusy === 'export'
  const importLoading = backupBusy === 'prepare-import'
  const confirmLoading = backupBusy === 'confirm-import'

  const handleExportBackup = async (): Promise<void> => {
    if (backupBusy !== null || hasPendingImport) return

    setBackupNotice(null)
    setBackupBusy('export')

    try {
      const result = await window.api.exportBackup()

      if (result.status === 'exported') {
        setBackupNotice({ kind: 'success', text: 'Backup exported' })
      } else if (result.status === 'error') {
        setBackupNotice({ kind: 'error', text: `Export failed: ${result.message}` })
      }
    } catch (error) {
      console.error('[backup] Could not export backup.', error)
      setBackupNotice({ kind: 'error', text: 'Export failed. Please try again.' })
    } finally {
      setBackupBusy(null)
    }
  }

  const handleChooseImport = async (): Promise<void> => {
    if (backupBusy !== null || hasPendingImport) return

    setBackupNotice(null)
    setBackupBusy('prepare-import')

    try {
      const result = await window.api.prepareImport()

      if (result.status === 'ready') {
        setPendingImport({
          token: result.token,
          fileName: getFileName(result.filePath),
          backup: result.backup,
          replace: result.replace
        })
      } else if (result.status === 'error') {
        setBackupNotice({ kind: 'error', text: `Import failed: ${result.message}` })
      }
    } catch (error) {
      console.error('[backup] Could not read backup file.', error)
      setBackupNotice({ kind: 'error', text: 'Import failed. Please try again.' })
    } finally {
      setBackupBusy(null)
    }
  }

  const handleCancelImport = (): void => {
    if (pendingImport === null || backupBusy !== null) return

    const token = pendingImport.token
    setPendingImport(null)

    void window.api.cancelImport(token).catch((error) => {
      console.error('[backup] Could not discard the pending import.', error)
    })
  }

  const handleConfirmImport = async (): Promise<void> => {
    if (pendingImport === null || backupBusy !== null) return

    const token = pendingImport.token
    setBackupNotice(null)
    setBackupBusy('confirm-import')

    try {
      const result = await window.api.importBackup(token)

      setPendingImport(null)

      if (result.status === 'imported') {
        setEditorTarget(null)
        setActiveCategory('all')
        setSearchQuery('')
        setLibraryRevision((revision) => revision + 1)
        setFilterRevision((revision) => revision + 1)
        setBackupNotice({ kind: 'success', text: 'Backup imported' })
      } else {
        setBackupNotice({ kind: 'error', text: `Import failed: ${result.message}` })
      }
    } catch (error) {
      console.error('[backup] Could not import backup.', error)
      setPendingImport(null)
      setBackupNotice({ kind: 'error', text: 'Import failed. Please try again.' })
    } finally {
      setBackupBusy(null)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <h1 className="sidebar__brand">
          <span className="sidebar__brand-badge">
            <img className="sidebar__brand-logo" src={brandLogo} alt="" draggable={false} />
          </span>
          <span>AniKit</span>
        </h1>
        <nav aria-label="Primary">
          <ul className="sidebar__nav-list">
            {SIDEBAR_SECTIONS.map((item) => {
              const isActive = item === activeSection

              return (
                <li key={item}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`sidebar__nav-button${isActive ? ' sidebar__nav-button--active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleSelectSection(item)}
                  >
                    {item}
                  </Button>
                </li>
              )
            })}
          </ul>
        </nav>
      </aside>

      <main className="main">
        <header className="app-chrome" aria-label="Application">
          <ProfileMenu
            onOpenSettings={() => handleSelectSection('Settings')}
            settingsActive={activeSection === 'Settings'}
          />
        </header>
        {activeSection === 'Home' ? (
          <HomeView onNavigate={handleSelectSection} />
        ) : activeSection === 'Library' && composeOpen ? (
          <ComposeView onBack={() => setComposeOpen(false)} />
        ) : activeSection === 'Library' ? (
          <section className="library-view" aria-labelledby="library-title">
            <header className="library-view__header">
              <div className="library-view__heading-row">
                <h2 id="library-title" className="library-view__title">
                  Library
                </h2>
                <div className="library-view__actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleExportBackup()}
                    loading={exportLoading}
                    disabled={hasPendingImport || (backupBusy !== null && !exportLoading)}
                  >
                    Export backup
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleChooseImport()}
                    loading={importLoading}
                    disabled={hasPendingImport || (backupBusy !== null && !importLoading)}
                  >
                    Import backup
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={openCreateEditor}
                    disabled={backupBusy !== null || hasPendingImport}
                  >
                    New block
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={openCompose}
                    disabled={backupBusy !== null || hasPendingImport}
                  >
                    Compose post
                  </Button>
                </div>
              </div>

              {pendingImport && (
                <div className="library-backup-confirm" role="group" aria-label="Confirm import">
                  <p className="library-backup-confirm__text">
                    Importing {pendingImport.fileName} will replace the current{' '}
                    {formatSummary(pendingImport.replace)} with{' '}
                    {formatSummary(pendingImport.backup)}.
                  </p>
                  <div className="library-backup-confirm__actions">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCancelImport}
                      disabled={backupBusy !== null}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleConfirmImport()}
                      loading={confirmLoading}
                      disabled={backupBusy !== null && !confirmLoading}
                    >
                      Replace library
                    </Button>
                  </div>
                </div>
              )}

              {backupNotice && (
                <p
                  className={`library-view__notice library-view__notice--${backupNotice.kind}`}
                  role={backupNotice.kind === 'error' ? 'alert' : 'status'}
                >
                  {backupNotice.text}
                </p>
              )}

              <CategoryFilter
                key={filterRevision}
                activeCategory={activeCategory}
                onSelect={setActiveCategory}
              />
              <input
                id="library-search"
                className="library-search"
                type="search"
                aria-label="Search blocks"
                placeholder="Search by title, body, or tags"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </header>
            <BlockGrid
              key={`${activeCategory}:${libraryRevision}`}
              category={activeCategory}
              searchQuery={searchQuery}
              onEditBlock={openEditEditor}
              onAddBlock={openCreateEditor}
            />
          </section>
        ) : activeSection === 'Categories' ? (
          <CategoriesView onCategoriesChanged={handleCategoriesChanged} />
        ) : activeSection === 'Dividers' ? (
          <DividersView />
        ) : activeSection === 'GIF Maker' ? (
          <GifMakerView />
        ) : activeSection === 'Profile Layouts' ? (
          <ProfileLayoutsView />
        ) : activeSection === 'Lyrics' ? (
          <LyricsView />
        ) : (
          <SettingsView />
        )}
      </main>

      {activeSection === 'Library' && !composeOpen && editorTarget && (
        <BlockEditor
          key={`${editorTarget.mode === 'edit' ? editorTarget.block.id : 'new-block'}:${filterRevision}`}
          block={editorTarget.mode === 'edit' ? editorTarget.block : null}
          defaultCategory={defaultEditorCategory}
          onClose={closeEditor}
          onChanged={refreshLibrary}
        />
      )}
    </div>
  )
}

export default App
