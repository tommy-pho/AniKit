import { useState } from 'react'
import './App.css'
import brandLogo from './assets/anikit-logo-transparent.png'
import BlockEditor from './components/BlockEditor'
import BlockGrid from './components/BlockGrid'
import Button from './components/Button'
import CategoryFilter, { type CategoryFilterValue } from './components/CategoryFilter'
import type { ContentBlock } from './types/block'

const NAV_ITEMS = ['Library', 'Categories', 'Dividers', 'GIF Maker', 'Settings'] as const
type NavItem = (typeof NAV_ITEMS)[number]
type EditorTarget = { mode: 'create' } | { mode: 'edit'; block: ContentBlock } | null

function App(): React.JSX.Element {
  const [activeSection, setActiveSection] = useState<NavItem>('Library')
  const [activeCategory, setActiveCategory] = useState<CategoryFilterValue>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [editorTarget, setEditorTarget] = useState<EditorTarget>(null)
  const [libraryRevision, setLibraryRevision] = useState(0)

  const openCreateEditor = (): void => setEditorTarget({ mode: 'create' })
  const openEditEditor = (block: ContentBlock): void => setEditorTarget({ mode: 'edit', block })
  const closeEditor = (): void => setEditorTarget(null)
  const refreshLibrary = (): void => setLibraryRevision((revision) => revision + 1)
  const defaultEditorCategory = activeCategory === 'all' ? 'other' : activeCategory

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
            {NAV_ITEMS.map((item) => {
              const isActive = item === activeSection

              return (
                <li key={item}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`sidebar__nav-button${isActive ? ' sidebar__nav-button--active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setActiveSection(item)}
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
        {activeSection === 'Library' ? (
          <section className="library-view" aria-labelledby="library-title">
            <header className="library-view__header">
              <div className="library-view__heading-row">
                <h2 id="library-title" className="library-view__title">
                  Library
                </h2>
                <Button variant="primary" size="sm" onClick={openCreateEditor}>
                  New block
                </Button>
              </div>
              <CategoryFilter activeCategory={activeCategory} onSelect={setActiveCategory} />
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
        ) : (
          <section className="placeholder-panel" aria-label="Content area">
            <p className="placeholder-panel__text">Coming soon</p>
          </section>
        )}
      </main>

      {activeSection === 'Library' && editorTarget && (
        <BlockEditor
          key={editorTarget.mode === 'edit' ? editorTarget.block.id : 'new-block'}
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
