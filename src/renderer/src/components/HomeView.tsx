import { useEffect, useState, type ReactNode } from 'react'
import { list as listBlocks } from '../store/blockStore'
import { list as listCategories } from '../store/categoryStore'
import { list as listLinks } from '../store/linkStore'
import type { QuickNavSection } from '../types/section'
import { createHomeGreeting, pickHomeGreetingId } from '../utils/homeGreeting'
import { HOME_DISPLAY_NAME_EVENT, loadHomeDisplayName } from '../utils/homePreferences'
import Button from './Button'
import './HomeView.css'

interface QuickNavItem {
  section: QuickNavSection
  description: string
  icon: ReactNode
}

const QUICK_NAV_ITEMS: QuickNavItem[] = [
  {
    section: 'Library',
    description: 'Browse, edit, and organize your saved blocks.',
    icon: (
      <>
        <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z" />
        <path d="M5 17a3 3 0 0 1 3-3h11" />
      </>
    )
  },
  {
    section: 'Categories',
    description: 'Manage the labels and colors that organize your Library.',
    icon: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    )
  },
  {
    section: 'Dividers',
    description: 'Design transparent line dividers for your posts.',
    icon: (
      <>
        <path d="M4 12h16" />
        <path d="m7 8 2 4-2 4M17 8l-2 4 2 4" />
      </>
    )
  },
  {
    section: 'GIF Maker',
    description: 'Animate an image with motion, speed, and effects.',
    icon: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M7 5v14M17 5v14M3 9h4M17 9h4M3 15h4M17 15h4" />
      </>
    )
  },
  {
    section: 'Profile Layouts',
    description: 'Keep reusable banners, profile icons, and bio descriptions.',
    icon: (
      <>
        <rect x="3" y="4" width="18" height="7" rx="1.5" />
        <circle cx="8" cy="16" r="2.5" />
        <path d="M13 15h7M13 19h5" />
      </>
    )
  },
  {
    section: 'Lyrics',
    description: 'Build aligned Source, Romanization, and English lyric blocks.',
    icon: (
      <>
        <path d="M9 18V5l10-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="16" cy="16" r="3" />
      </>
    )
  },
  {
    section: 'Settings',
    description: 'Configure links, previews, tags, and preferences.',
    icon: (
      <>
        <path d="M4 7h7M15 7h5M4 17h5M13 17h7" />
        <circle cx="13" cy="7" r="2" />
        <circle cx="11" cy="17" r="2" />
      </>
    )
  }
]

interface HomeStats {
  blocks: number | null
  categories: number | null
  links: number | null
}

function getStatText(section: QuickNavSection, stats: HomeStats): string | null {
  if (section === 'Library' && stats.blocks !== null) {
    return `${stats.blocks} ${stats.blocks === 1 ? 'block' : 'blocks'}`
  }

  if (section === 'Categories' && stats.categories !== null) {
    return `${stats.categories} ${stats.categories === 1 ? 'category' : 'categories'}`
  }

  if (section === 'Settings' && stats.links !== null) {
    return `${stats.links} ${stats.links === 1 ? 'link' : 'links'}`
  }

  return null
}

function HomeView({
  onNavigate
}: {
  onNavigate: (section: QuickNavSection) => void
}): React.JSX.Element {
  const [greetingId] = useState(() => pickHomeGreetingId())
  const [greetingTime] = useState(() => new Date())
  const [displayName, setDisplayName] = useState(() => loadHomeDisplayName())
  const [stats, setStats] = useState<HomeStats>({
    blocks: null,
    categories: null,
    links: null
  })

  useEffect(() => {
    const updateDisplayName = (): void => {
      setDisplayName(loadHomeDisplayName())
    }

    window.addEventListener(HOME_DISPLAY_NAME_EVENT, updateDisplayName)
    window.addEventListener('storage', updateDisplayName)

    return () => {
      window.removeEventListener(HOME_DISPLAY_NAME_EVENT, updateDisplayName)
      window.removeEventListener('storage', updateDisplayName)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    void Promise.all([listBlocks(), listCategories(), listLinks()])
      .then(([blocks, categories, links]) => {
        if (cancelled) return

        setStats({
          blocks: blocks.length,
          categories: categories.length,
          links: links.length
        })
      })
      .catch((error) => {
        console.error('[home] Could not load quick-nav counts.', error)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const greeting = createHomeGreeting(greetingId, displayName, greetingTime)

  return (
    <section className="home-view" aria-labelledby="home-greeting">
      <header className="home-view__header">
        <p className="home-view__eyebrow">Home</p>
        <h2 id="home-greeting" className="home-view__greeting">
          {greeting}
        </h2>
        <p className="home-view__intro">
          Everything you need to keep your next AniList post moving.
        </p>
      </header>

      <section className="home-view__quick-nav" aria-labelledby="home-quick-nav-title">
        <div className="home-view__quick-nav-heading">
          <h3 id="home-quick-nav-title" className="home-view__section-title">
            Quick navigation
          </h3>
          <p className="home-view__quick-nav-intro">Jump straight into a workspace.</p>
        </div>
        <div className="home-view__grid">
          {QUICK_NAV_ITEMS.map((item) => {
            const stat = getStatText(item.section, stats)

            return (
              <Button
                key={item.section}
                variant="secondary"
                size="md"
                className="home-quick-nav__tile"
                onClick={() => onNavigate(item.section)}
              >
                <span className="home-quick-nav__icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    {item.icon}
                  </svg>
                </span>
                <span className="home-quick-nav__content">
                  <span className="home-quick-nav__name">{item.section}</span>
                  <span className="home-quick-nav__description">{item.description}</span>
                  {stat !== null && <span className="home-quick-nav__stat">{stat}</span>}
                </span>
              </Button>
            )
          })}
        </div>
      </section>
    </section>
  )
}

export default HomeView
