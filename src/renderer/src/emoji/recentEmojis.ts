export const RECENT_EMOJIS_STORAGE_KEY = 'anikit.recentEmojis'
export const MAX_RECENT_EMOJIS = 24

export function loadRecentEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY)

    if (raw === null) return []

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) return []

    const unique: string[] = []

    for (const value of parsed) {
      if (typeof value !== 'string' || value.length === 0 || unique.includes(value)) continue

      unique.push(value)

      if (unique.length === MAX_RECENT_EMOJIS) break
    }

    return unique
  } catch {
    return []
  }
}

export function rememberRecentEmoji(emoji: string): string[] {
  const next = [emoji, ...loadRecentEmojis().filter((value) => value !== emoji)].slice(
    0,
    MAX_RECENT_EMOJIS
  )

  try {
    window.localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Recents still work for this session when storage is unavailable.
  }

  return next
}
