export const FALLBACK_FONT_FAMILIES = [
  'Arial',
  'Calibri',
  'Cambria',
  'Candara',
  'Comic Sans MS',
  'Consolas',
  'Courier New',
  'Georgia',
  'Helvetica',
  'Impact',
  'Menlo',
  'Monaco',
  'Roboto',
  'Segoe UI',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana'
] as const

export function normalizeFontFamilies(values: unknown): string[] {
  if (!Array.isArray(values)) return []

  const families = new Map<string, string>()

  for (const value of values) {
    if (typeof value !== 'string') continue

    const trimmed = value.trim()

    if (trimmed === '') continue

    const key = trimmed.toLowerCase()

    if (!families.has(key)) families.set(key, trimmed)
  }

  return [...families.values()].sort((left, right) =>
    left.localeCompare(right, 'en', { sensitivity: 'base' })
  )
}
