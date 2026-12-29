export type ThemeMode = 'dark' | 'light'

export interface ThemeDefinition {
  id: string
  name: string
  mode: ThemeMode
}

export const THEME_DEFINITIONS: readonly ThemeDefinition[] = [
  { id: 'vscode-dark-plus-2026', name: 'VS Code Dark+ 2026', mode: 'dark' },
  { id: 'vscode-light-plus-2026', name: 'VS Code Light+ 2026', mode: 'light' },
  { id: 'solarized-dark', name: 'Solarized Dark', mode: 'dark' },
  { id: 'solarized-light', name: 'Solarized Light', mode: 'light' },
  { id: 'monokai', name: 'Monokai', mode: 'dark' },
  { id: 'monokai-dimmed', name: 'Monokai Dimmed', mode: 'dark' },
  { id: 'tomorrow-night-blue', name: 'Tomorrow Night Blue', mode: 'dark' },
  { id: 'abyss', name: 'Abyss', mode: 'dark' },
  { id: 'red', name: 'Red', mode: 'dark' },
  { id: 'quiet-light', name: 'Quiet Light', mode: 'light' },
  { id: 'kimbie-dark', name: 'Kimbie Dark', mode: 'dark' }
]

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  dark: 'Dark',
  light: 'Light'
}

export const DEFAULT_THEME_ID = 'vscode-dark-plus-2026'

export function isThemeId(value: string): boolean {
  return THEME_DEFINITIONS.some((theme) => theme.id === value)
}

export interface ThemeColorOption {
  id: 'blue' | 'purple' | 'green' | 'orange' | 'red' | 'pink' | 'grey'
  label: string
  value: string
  hex: string
}

export const THEME_COLOR_OPTIONS: readonly ThemeColorOption[] = [
  { id: 'blue', label: 'Blue', value: 'rgb(61, 180, 242)', hex: '#3db4f2' },
  { id: 'purple', label: 'Purple', value: 'rgb(192, 99, 255)', hex: '#c063ff' },
  { id: 'green', label: 'Green', value: 'rgb(76, 202, 81)', hex: '#4cca51' },
  { id: 'orange', label: 'Orange', value: 'rgb(239, 136, 26)', hex: '#ef881a' },
  { id: 'red', label: 'Red', value: 'rgb(225, 51, 51)', hex: '#e13333' },
  { id: 'pink', label: 'Pink', value: 'rgb(252, 157, 214)', hex: '#fc9dd6' },
  { id: 'grey', label: 'Grey', value: 'rgb(103, 123, 148)', hex: '#677b94' }
]

export const DEFAULT_THEME_COLOR = THEME_COLOR_OPTIONS[0].value

export function getThemeColor(id: ThemeColorOption['id']): ThemeColorOption {
  const option = THEME_COLOR_OPTIONS.find((candidate) => candidate.id === id)

  if (!option) throw new Error(`Unknown theme color: ${id}`)

  return option
}

export function getThemeColorOption(value: string): ThemeColorOption | undefined {
  return THEME_COLOR_OPTIONS.find((option) => option.value === value)
}

export function isThemeColorValue(value: string): boolean {
  return THEME_COLOR_OPTIONS.some((option) => option.value === value)
}
