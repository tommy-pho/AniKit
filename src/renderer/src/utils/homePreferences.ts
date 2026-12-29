export const HOME_DISPLAY_NAME_KEY = 'anikit.homeDisplayName'
export const HOME_DISPLAY_NAME_EVENT = 'anikit:home-display-name'
export const DEFAULT_HOME_DISPLAY_NAME = 'Photon'

export function loadHomeDisplayName(): string {
  try {
    const stored = window.localStorage.getItem(HOME_DISPLAY_NAME_KEY)

    return stored === null ? DEFAULT_HOME_DISPLAY_NAME : stored
  } catch {
    return DEFAULT_HOME_DISPLAY_NAME
  }
}

export function saveHomeDisplayName(value: string): string {
  try {
    window.localStorage.setItem(HOME_DISPLAY_NAME_KEY, value)
  } catch {
    // The currently open Home view still updates through the custom event.
  }

  window.dispatchEvent(new Event(HOME_DISPLAY_NAME_EVENT))
  return value
}
