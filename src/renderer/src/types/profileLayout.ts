export const PROFILE_LAYOUT_IMAGE_KINDS = ['banner', 'icon'] as const
export type ProfileLayoutImageKind = (typeof PROFILE_LAYOUT_IMAGE_KINDS)[number]

export const PROFILE_LAYOUT_IMAGE_DIRECTORY = 'profile-layouts'
export const PROFILE_LAYOUT_IMAGE_FOLDERS: Record<ProfileLayoutImageKind, string> = {
  banner: 'banners',
  icon: 'icons'
}
export const PROFILE_LAYOUT_IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const PROFILE_LAYOUT_IMAGE_MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp'
}
export const PROFILE_LAYOUT_IMAGE_EXTENSIONS = Object.keys(PROFILE_LAYOUT_IMAGE_MIME_TYPES)

export interface ProfileLayoutImage {
  id: string
  kind: ProfileLayoutImageKind
  mimeType: string
  size: number
  addedAt: string
  dataUrl: string
}

export type ProfileLayoutImagePickResult =
  | { status: 'canceled' }
  | { status: 'selected'; image: ProfileLayoutImage }
  | { status: 'error'; message: string }

export type ProfileLayoutImageListResult =
  { status: 'ok'; images: ProfileLayoutImage[] } | { status: 'error'; message: string }

export type ProfileLayoutImageRemoveResult =
  { status: 'removed' } | { status: 'error'; message: string }

export interface ProfileLayoutBio {
  id: string
  text: string
}

export function isProfileLayoutImageKind(value: unknown): value is ProfileLayoutImageKind {
  return value === 'banner' || value === 'icon'
}
