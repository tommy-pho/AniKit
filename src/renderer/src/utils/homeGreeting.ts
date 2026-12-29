export const HOME_GREETING_IDS = [
  'time-of-day',
  'welcome-back',
  'ready-to-draft',
  'what-today',
  'next-post',
  'fresh-idea'
] as const

export type HomeGreetingId = (typeof HOME_GREETING_IDS)[number]

const LAST_GREETING_KEY = 'anikit.lastHomeGreeting'
let fallbackLastGreetingId: HomeGreetingId | null = null

function isGreetingId(value: string | null): value is HomeGreetingId {
  return value !== null && (HOME_GREETING_IDS as readonly string[]).includes(value)
}

function readLastGreetingId(): HomeGreetingId | null {
  try {
    const raw = window.localStorage.getItem(LAST_GREETING_KEY)

    return isGreetingId(raw) ? raw : fallbackLastGreetingId
  } catch {
    return fallbackLastGreetingId
  }
}

function rememberGreetingId(id: HomeGreetingId): void {
  fallbackLastGreetingId = id

  try {
    window.localStorage.setItem(LAST_GREETING_KEY, id)
  } catch {
    // The in-memory fallback still prevents an immediate repeat.
  }
}

function getTimeOfDay(date: Date): string {
  const hour = date.getHours()

  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'

  return 'evening'
}

/** Picks a different greeting template from the previous mount/reload. */
export function pickHomeGreetingId(random: () => number = Math.random): HomeGreetingId {
  const previous = readLastGreetingId()
  const candidates = HOME_GREETING_IDS.filter((id) => id !== previous)
  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length))
  const selected = candidates[Math.max(0, index)]

  rememberGreetingId(selected)
  return selected
}

export function createHomeGreeting(
  id: HomeGreetingId,
  displayName: string,
  date: Date = new Date()
): string {
  const name = displayName.trim()

  switch (id) {
    case 'time-of-day':
      return name === '' ? `Good ${getTimeOfDay(date)}` : `Good ${getTimeOfDay(date)}, ${name}`
    case 'welcome-back':
      return name === '' ? 'Welcome back' : `Welcome back, ${name}`
    case 'ready-to-draft':
      return name === '' ? 'Ready to draft some posts?' : `Ready to draft some posts, ${name}?`
    case 'what-today':
      return name === '' ? 'What are we creating today?' : `What are we creating today, ${name}?`
    case 'next-post':
      return name === '' ? "Let's shape your next post." : `Let's shape your next post, ${name}.`
    case 'fresh-idea':
      return name === ''
        ? 'A fresh start for your next idea.'
        : `A fresh start for your next idea, ${name}.`
  }
}
