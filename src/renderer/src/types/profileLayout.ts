export const PROFILE_LAYOUT_IMAGE_KINDS = ['banner', 'icon'] as const
export type ProfileLayoutImageKind = (typeof PROFILE_LAYOUT_IMAGE_KINDS)[number]

export const PROFILE_LAYOUT_IMAGE_DIRECTORY = 'profile-layouts'
export const PROFILE_LAYOUT_IMAGE_METADATA_FILE_NAME = 'metadata.json'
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

export interface ProfileLayoutImageMetadata {
  title: string
  description: string
}

export interface ProfileLayoutImage extends ProfileLayoutImageMetadata {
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

export type ProfileLayoutImageMetadataUpdateResult =
  { status: 'saved'; title: string; description: string } | { status: 'error'; message: string }

export type ProfileLayoutImageDownloadResult =
  | { status: 'canceled' }
  | { status: 'exported'; filePath: string }
  | { status: 'error'; message: string }

export interface ProfileLayoutBio extends ProfileLayoutImageMetadata {
  id: string
  text: string
}

export interface ProfileLayoutHighlight extends ProfileLayoutImageMetadata {
  id: string
  bannerId: string | null
  iconId: string | null
  bioId: string | null
}

export type ProfileLayoutHighlightBorderColorSetting = 'start' | 'end' | 'streak'

export interface ProfileLayoutHighlightBorderColors {
  start: string
  end: string
  streak: string
}

export const DEFAULT_PROFILE_LAYOUT_HIGHLIGHT_BORDER_COLORS: ProfileLayoutHighlightBorderColors = {
  start: '#f857ff',
  end: '#23d5ff',
  streak: '#ffffff'
}

export const PROFILE_LAYOUT_HIGHLIGHT_BORDER_TOKENS: Record<
  ProfileLayoutHighlightBorderColorSetting,
  string
> = {
  start: '--profile-layouts-highlight-border-start',
  end: '--profile-layouts-highlight-border-end',
  streak: '--profile-layouts-highlight-streak'
}

export interface ProfileLayoutImageMetadataStore {
  banners: Record<string, ProfileLayoutImageMetadata>
  icons: Record<string, ProfileLayoutImageMetadata>
}

export function isProfileLayoutImageKind(value: unknown): value is ProfileLayoutImageKind {
  return value === 'banner' || value === 'icon'
}
