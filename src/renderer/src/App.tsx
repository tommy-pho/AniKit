import { useState } from 'react'
import './App.css'
import brandLogo from './assets/anikit-logo-transparent.png'
import BlockGrid from './components/BlockGrid'
import Button from './components/Button'
import CategoryFilter, { type CategoryFilterValue } from './components/CategoryFilter'

const NAV_ITEMS = ['Library', 'Categories', 'Dividers', 'GIF Maker', 'Settings'] as const
type NavItem = (typeof NAV_ITEMS)[number]

function App(): React.JSX.Element {
  const [activeSection, setActiveSection] = useState<NavItem>('Library')
  const [activeCategory, setActiveCategory] = useState<CategoryFilterValue>('all')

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
              <h2 id="library-title" className="library-view__title">
                Library
              </h2>
              <CategoryFilter activeCategory={activeCategory} onSelect={setActiveCategory} />
            </header>
            <BlockGrid key={activeCategory} category={activeCategory} />
          </section>
        ) : (
          <section className="placeholder-panel" aria-label="Content area">
            <p className="placeholder-panel__text">Select a section</p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
