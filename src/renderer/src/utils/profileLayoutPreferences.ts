import type { ProfileLayoutBio } from '../types/profileLayout'

export const PROFILE_LAYOUT_BIOS_KEY = 'anikit.profileLayouts.bios'
const BIO_SAVE_ERROR = 'Bio descriptions could not be saved because local storage is full.'

function isProfileLayoutBio(value: unknown): value is ProfileLayoutBio {
  if (typeof value !== 'object' || value === null) return false

  const candidate = value as Partial<ProfileLayoutBio>

  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.text === 'string'
  )
}

export function loadProfileLayoutBios(): ProfileLayoutBio[] {
  try {
    const raw = window.localStorage.getItem(PROFILE_LAYOUT_BIOS_KEY)

    if (raw === null) return []

    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) return []

    const seen = new Set<string>()
    const bios: ProfileLayoutBio[] = []

    for (const candidate of parsed) {
      if (!isProfileLayoutBio(candidate) || seen.has(candidate.id)) continue

      seen.add(candidate.id)
      bios.push({ id: candidate.id, text: candidate.text })
    }

    return bios
  } catch {
    return []
  }
}

export function saveProfileLayoutBios(
  bios: ProfileLayoutBio[]
): { ok: true } | { ok: false; message: string } {
  try {
    window.localStorage.setItem(PROFILE_LAYOUT_BIOS_KEY, JSON.stringify(bios))
    return { ok: true }
  } catch {
    return { ok: false, message: BIO_SAVE_ERROR }
  }
}

export function createProfileLayoutBio(): ProfileLayoutBio {
  return { id: crypto.randomUUID(), text: '' }
}
