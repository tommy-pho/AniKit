import './App.css'
import brandLogo from './assets/anikit-logo-transparent.png'
import Button, { type ButtonVariant } from './components/Button'

const NAV_ITEMS = ['Library', 'Categories', 'Dividers', 'GIF Maker', 'Settings'] as const
const BUTTON_VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost']
const BUTTON_VARIANT_LABELS: Record<ButtonVariant, string> = {
  primary: 'Primary',
  secondary: 'Secondary',
  ghost: 'Ghost'
}

// TEMPORARY: visual verification matrix. Remove once the button states are confirmed.
function ButtonStatePreview(): React.JSX.Element {
  return (
    <section className="button-lab" aria-labelledby="button-lab-title">
      <header className="button-lab__header">
        <h2 id="button-lab-title" className="button-lab__title">
          Button states
        </h2>
        <span className="button-lab__note">Temporary preview</span>
      </header>

      <div className="button-lab__rows">
        {BUTTON_VARIANTS.map((variant) => (
          <div className="button-lab__row" key={variant}>
            <span className="button-lab__variant">{BUTTON_VARIANT_LABELS[variant]}</span>
            <Button variant={variant}>Default</Button>
            <div className="button-lab__preview button-lab__preview--hover">
              <Button variant={variant}>Hover</Button>
            </div>
            <div className="button-lab__preview button-lab__preview--focus-visible">
              <Button variant={variant}>Focus-visible</Button>
            </div>
            <div className="button-lab__preview button-lab__preview--active">
              <Button variant={variant}>Active</Button>
            </div>
            <Button variant={variant} disabled>
              Disabled
            </Button>
            <Button variant={variant} loading>
              Loading
            </Button>
          </div>
        ))}

        <div className="button-lab__row">
          <span className="button-lab__variant">Sizes</span>
          <div className="button-lab__sizes">
            {BUTTON_VARIANTS.map((variant) => (
              <div className="button-lab__size-group" key={variant}>
                <Button variant={variant} size="sm">
                  {BUTTON_VARIANT_LABELS[variant]} sm
                </Button>
                <Button variant={variant} size="md">
                  {BUTTON_VARIANT_LABELS[variant]} md
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function App(): React.JSX.Element {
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
            {NAV_ITEMS.map((item) => (
              <li key={item}>
                <Button variant="ghost" size="sm" className="sidebar__nav-button">
                  {item}
                </Button>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <main className="main">
        <section className="placeholder-panel" aria-label="Content area">
          <p className="placeholder-panel__text">Select a section</p>
        </section>
        <ButtonStatePreview />
      </main>
    </div>
  )
}

export default App
