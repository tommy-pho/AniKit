import { useEffect, useState } from 'react'
import {
  DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS,
  type ProfileLayoutHighlightBorderColorSetting
} from '../types/profileLayout'
import {
  PROFILE_LAYOUT_HIGHLIGHT_BORDER_PREFERENCES_EVENT,
  loadProfileLayoutHighlightBorderColors,
  resetProfileLayoutHighlightBorderColors,
  saveProfileLayoutHighlightBorderColor
} from '../utils/profileLayoutPreferences'
import Button from './Button'
import ColorPicker from './ColorPicker'
import './ProfileLayoutSettings.css'

const BORDER_COLOR_CONTROLS: {
  setting: ProfileLayoutHighlightBorderColorSetting
  label: string
  triggerId: string
  pickerLabel: string
}[] = [
  {
    setting: 'start',
    label: 'Border start',
    triggerId: 'settings-profile-layouts-border-start',
    pickerLabel: 'Highlight border start'
  },
  {
    setting: 'end',
    label: 'Border end',
    triggerId: 'settings-profile-layouts-border-end',
    pickerLabel: 'Highlight border end'
  },
  {
    setting: 'streak',
    label: 'Light streak',
    triggerId: 'settings-profile-layouts-border-streak',
    pickerLabel: 'Highlight light streak'
  }
]

function ProfileLayoutSettings(): React.JSX.Element {
  const [colors, setColors] = useState(() => loadProfileLayoutHighlightBorderColors())

  useEffect(() => {
    const syncPreferences = (): void => {
      setColors(loadProfileLayoutHighlightBorderColors())
    }

    window.addEventListener(PROFILE_LAYOUT_HIGHLIGHT_BORDER_PREFERENCES_EVENT, syncPreferences)
    window.addEventListener('storage', syncPreferences)

    return () => {
      window.removeEventListener(PROFILE_LAYOUT_HIGHLIGHT_BORDER_PREFERENCES_EVENT, syncPreferences)
      window.removeEventListener('storage', syncPreferences)
    }
  }, [])

  const hasCustomColors =
    colors.start !== DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS.start ||
    colors.end !== DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS.end ||
    colors.streak !== DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS.streak

  const handleColorChange = (
    setting: ProfileLayoutHighlightBorderColorSetting,
    value: string
  ): void => {
    saveProfileLayoutHighlightBorderColor(setting, value)
  }

  const handleReset = (): void => {
    resetProfileLayoutHighlightBorderColors()
  }

  return (
    <section
      className="settings-view__panel profile-layout-settings"
      aria-labelledby="profile-layout-settings-title"
    >
      <div className="settings-view__panel-header">
        <div className="settings-view__panel-heading">
          <h3 id="profile-layout-settings-title" className="settings-view__panel-title">
            Profile Layouts
          </h3>
          <p className="settings-view__panel-description">
            Customize the neon border and traveling light streak around the Highlights carousel.
          </p>
        </div>
      </div>

      <div
        className="profile-layout-settings__controls"
        role="group"
        aria-labelledby="profile-layout-border-colors-title"
      >
        <div className="profile-layout-settings__heading-row">
          <div className="profile-layout-settings__heading">
            <h4
              id="profile-layout-border-colors-title"
              className="profile-layout-settings__subtitle"
            >
              Highlights border colors
            </h4>
            <p className="settings-view__hint">
              Three colors build the neon gradient and its bright streak. Changes update the
              Highlights border immediately and are stored locally for this app profile.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleReset} disabled={!hasCustomColors}>
            Reset to default
          </Button>
        </div>

        <div className="profile-layout-settings__color-grid">
          {BORDER_COLOR_CONTROLS.map((control) => (
            <div key={control.setting} className="profile-layout-settings__color">
              <label htmlFor={control.triggerId} className="settings-view__field-label">
                {control.label}
              </label>
              <ColorPicker
                triggerId={control.triggerId}
                label={control.pickerLabel}
                value={colors[control.setting]}
                onChange={(value) => handleColorChange(control.setting, value)}
                describedBy="profile-layout-border-colors-hint"
              />
            </div>
          ))}
        </div>

        <div className="profile-layout-settings__preview">
          <span className="profile-layout-settings__preview-label">Preview</span>
          <span className="profile-layout-settings__preview-gradient" aria-hidden="true" />
        </div>

        <p id="profile-layout-border-colors-hint" className="settings-view__hint">
          The streak glides around the rounded border with CSS only and pauses when reduced motion
          is preferred. Reset removes these local color overrides.
        </p>
      </div>
    </section>
  )
}

export default ProfileLayoutSettings
