import { FALLBACK_FONT_FAMILIES, normalizeFontFamilies } from '../types/fonts'

let installedFontsPromise: Promise<string[]> | null = null

export function getInstalledFontCatalog(): Promise<string[]> {
  if (installedFontsPromise !== null) return installedFontsPromise

  installedFontsPromise = (async () => {
    try {
      const fonts = await window.api.getInstalledFonts()
      const normalized = normalizeFontFamilies(fonts)

      if (normalized.length > 0) return normalized
    } catch (error) {
      console.warn('[fonts] Could not query installed fonts; using the curated fallback.', error)
    }

    return normalizeFontFamilies(FALLBACK_FONT_FAMILIES)
  })()

  return installedFontsPromise
}
