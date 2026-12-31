import { PROFILE_AVATAR_DATA_URL_MAX_LENGTH, PROFILE_AVATAR_KEY } from '../types/profile'

const PROFILE_AVATAR_DATA_URL = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i
const PROFILE_AVATAR_TOO_LARGE =
  'This profile picture is too large to store. Choose a smaller image.'

export const PROFILE_AVATAR_EVENT = 'anikit:profile-avatar'

function notifyProfileAvatarChanged(): void {
  window.dispatchEvent(new Event(PROFILE_AVATAR_EVENT))
}

function isProfileAvatarDataUrl(value: string): boolean {
  return value.length <= PROFILE_AVATAR_DATA_URL_MAX_LENGTH && PROFILE_AVATAR_DATA_URL.test(value)
}

export function loadProfileAvatar(): string | null {
  try {
    const stored = window.localStorage.getItem(PROFILE_AVATAR_KEY)

    return stored !== null && isProfileAvatarDataUrl(stored) ? stored : null
  } catch {
    return null
  }
}

export function saveProfileAvatar(dataUrl: string): { ok: true } | { ok: false; message: string } {
  if (!PROFILE_AVATAR_DATA_URL.test(dataUrl)) {
    return { ok: false, message: 'The selected profile picture is not a valid image.' }
  }

  if (dataUrl.length > PROFILE_AVATAR_DATA_URL_MAX_LENGTH) {
    return { ok: false, message: PROFILE_AVATAR_TOO_LARGE }
  }

  try {
    window.localStorage.setItem(PROFILE_AVATAR_KEY, dataUrl)
  } catch {
    return { ok: false, message: PROFILE_AVATAR_TOO_LARGE }
  }

  notifyProfileAvatarChanged()
  return { ok: true }
}

export function clearProfileAvatar(): void {
  try {
    window.localStorage.removeItem(PROFILE_AVATAR_KEY)
  } catch {
    // Nothing else to clear when storage is unavailable.
  }

  notifyProfileAvatarChanged()
}
