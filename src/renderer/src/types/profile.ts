export const PROFILE_AVATAR_KEY = 'anikit.profileAvatar'
export const PROFILE_AVATAR_DATA_URL_MAX_LENGTH = 512 * 1024
export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const PROFILE_AVATAR_MAX_DIMENSION = 256
export const PROFILE_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] as const

export type ProfileImagePickResult =
  | { status: 'canceled' }
  | { status: 'selected'; fileName: string; dataUrl: string }
  | { status: 'error'; message: string }
