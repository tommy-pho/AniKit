import { useEffect, useState } from 'react'
import {
  THEME_COLOR_OPTIONS,
  THEME_DEFINITIONS,
  THEME_MODE_LABELS,
  getThemeColorOption,
  type ThemeMode
} from '../types/theme'
import {
  APPEARANCE_PREFERENCES_EVENT,
  loadThemeColor,
  loadThemeId,
  saveThemeColor,
  saveThemeId
} from '../utils/themePreferences'
import Button from './Button'
import ColorPicker from './ColorPicker'
import './AppearanceSettings.css'

const THEME_MODES: readonly ThemeMode[] = ['dark', 'light']
const THEME_COLOR_PRESETS = THEME_COLOR_OPTIONS.map(({ label, value }) => ({ label, value }))

function getThemeColorLabel(value: string): string {
  const option = getThemeColorOption(value)

  return option ? `${option.label} · ${option.value}` : value
}

function AppearanceSettings(): React.JSX.Element {
  const [themeId, setThemeId] = useState(() => loadThemeId())
  const [themeColor, setThemeColor] = useState(() => loadThemeColor())

  useEffect(() => {
    const syncPreferences = (): void => {
      setThemeId(loadThemeId())
      setThemeColor(loadThemeColor())
    }

    window.addEventListener(APPEARANCE_PREFERENCES_EVENT, syncPreferences)
    window.addEventListener('storage', syncPreferences)

    return () => {
      window.removeEventListener(APPEARANCE_PREFERENCES_EVENT, syncPreferences)
      window.removeEventListener('storage', syncPreferences)
    }
  }, [])

  const handleThemeChange = (id: string): void => {
    setThemeId(saveThemeId(id))
  }

  const handleThemeColorChange = (value: string): void => {
    setThemeColor(saveThemeColor(value))
  }

  return (
    <section
      className="settings-view__panel appearance-settings"
      aria-labelledby="appearance-settings-title"
    >
      <div className="settings-view__panel-header">
        <div className="settings-view__panel-heading">
          <h3 id="appearance-settings-title" className="settings-view__panel-title">
            Appearance
          </h3>
          <p className="settings-view__panel-description">
            Choose a theme for the whole app and the color used for hovered or focused buttons,
            links, and interactive labels.
          </p>
        </div>
      </div>

      <div
        className="appearance-settings__group"
        role="group"
        aria-labelledby="appearance-theme-label"
      >
        <div className="appearance-settings__group-heading">
          <h4 id="appearance-theme-label" className="appearance-settings__subtitle">
            Theme
          </h4>
          <p className="settings-view__hint">
            Swatches preview the canvas, surfaces, text, and accent of each theme. The theme changes
            live and is stored locally in this app profile.
          </p>
        </div>

        <div className="appearance-settings__modes">
          {THEME_MODES.map((mode) => (
            <div key={mode} className="appearance-settings__mode">
              <h5 className="appearance-settings__mode-title">{THEME_MODE_LABELS[mode]}</h5>
              <div className="appearance-settings__theme-grid">
                {THEME_DEFINITIONS.filter((theme) => theme.mode === mode).map((theme) => (
                  <Button
                    key={theme.id}
                    variant="secondary"
                    size="sm"
                    className="appearance-settings__theme-option"
                    data-theme-option={theme.id}
                    aria-pressed={themeId === theme.id}
                    onClick={() => handleThemeChange(theme.id)}
                  >
                    <span
                      className="appearance-settings__theme-preview"
                      data-theme={theme.id}
                      aria-hidden="true"
                    >
                      <span className="appearance-settings__theme-preview-rail" />
                      <span className="appearance-settings__theme-preview-content">
                        <span className="appearance-settings__theme-preview-accent" />
                        <span className="appearance-settings__theme-preview-line appearance-settings__theme-preview-line--strong" />
                        <span className="appearance-settings__theme-preview-line" />
                      </span>
                    </span>
                    <span className="appearance-settings__theme-name">{theme.name}</span>
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        className="appearance-settings__group"
        role="group"
        aria-labelledby="appearance-hover-color-label"
      >
        <div className="appearance-settings__group-heading">
          <h4 id="appearance-hover-color-label" className="appearance-settings__subtitle">
            Accent hover color
          </h4>
          <p className="settings-view__hint">
            Interactive detail text is neutral at rest and uses this color on hover or
            focus-visible. Seven fixed colors are available; custom colors are not allowed for this
            control and remain available for Categories, Dividers, and other pickers.
          </p>
        </div>

        <div className="appearance-settings__color-row">
          <ColorPicker
            triggerId="settings-theme-color"
            label="Accent hover color"
            value={themeColor}
            onChange={handleThemeColorChange}
            displayValue={getThemeColorLabel(themeColor)}
            presets={THEME_COLOR_PRESETS}
            presetsLabel="Theme colors"
            presetsOnly
            describedBy="settings-theme-color-hint"
          />
        </div>
        <p id="settings-theme-color-hint" className="settings-view__hint">
          Saved locally for this app profile and applied to the root <code>--hover-accent</code>{' '}
          variable without a reload.
        </p>
      </div>
    </section>
  )
}

export default AppearanceSettings
