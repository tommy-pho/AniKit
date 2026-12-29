export const EDITOR_TOOLBAR_HOVER_COLOR_KEY = 'anikit.editorToolbarHoverColor'
export const EDITOR_TOOLBAR_HOVER_COLOR_EVENT = 'anikit:editor-toolbar-hover-color'
export const DEFAULT_EDITOR_TOOLBAR_HOVER_COLOR = 'var(--hover-accent)'

const HEX_COLOR = /^#[0-9a-f]{6}$/i

function notifyHoverColorChanged(): void {
  window.dispatchEvent(new Event(EDITOR_TOOLBAR_HOVER_COLOR_EVENT))
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim()
  return HEX_COLOR.test(trimmed) ? trimmed.toLowerCase() : null
}

export function normalizeEditorToolbarHoverColor(value: string): string | null {
  return normalizeHexColor(value)
}

export function loadEditorToolbarHoverColor(): string | null {
  try {
    const raw = window.localStorage.getItem(EDITOR_TOOLBAR_HOVER_COLOR_KEY)
    return raw === null ? null : normalizeEditorToolbarHoverColor(raw)
  } catch {
    return null
  }
}

export function saveEditorToolbarHoverColor(value: string): string | null {
  const normalized = normalizeEditorToolbarHoverColor(value)

  if (normalized === null) return null

  try {
    window.localStorage.setItem(EDITOR_TOOLBAR_HOVER_COLOR_KEY, normalized)
  } catch {
    // The session still uses the new color through the custom event.
  }

  notifyHoverColorChanged()
  return normalized
}

export function clearEditorToolbarHoverColor(): void {
  try {
    window.localStorage.removeItem(EDITOR_TOOLBAR_HOVER_COLOR_KEY)
  } catch {
    // Nothing else to clear when storage is unavailable.
  }

  notifyHoverColorChanged()
}

export function getEditorToolbarHoverColorCssValue(): string {
  return loadEditorToolbarHoverColor() ?? DEFAULT_EDITOR_TOOLBAR_HOVER_COLOR
}

function rgbChannelsToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((channel) => Math.min(255, Math.max(0, channel)).toString(16).padStart(2, '0'))
    .join('')}`
}

export function resolveCssColorToHex(value: string): string | null {
  const direct = normalizeHexColor(value)

  if (direct !== null) return direct

  const probe = document.createElement('span')
  probe.style.display = 'none'
  probe.style.color = value
  document.body.appendChild(probe)

  const computed = getComputedStyle(probe).color

  probe.remove()

  const match = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(computed)

  if (!match) return null

  return rgbChannelsToHex(Number(match[1]), Number(match[2]), Number(match[3]))
}

export function getEditorToolbarHoverColorInputValue(): string {
  const stored = loadEditorToolbarHoverColor()

  if (stored !== null) return stored

  // The ColorPicker display needs a resolved #rrggbb value; the toolbar itself
  // still defaults to the token through getEditorToolbarHoverColorCssValue().
  return resolveCssColorToHex(DEFAULT_EDITOR_TOOLBAR_HOVER_COLOR) ?? '#000000'
}
