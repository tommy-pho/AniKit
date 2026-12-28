export const CATBOX_MAX_FILE_BYTES = 200 * 1024 * 1024

export const CATBOX_IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.ico': 'image/x-icon',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.apng': 'image/apng'
}

export const CATBOX_IMAGE_EXTENSIONS = Object.keys(CATBOX_IMAGE_MIME_TYPES).map((extension) =>
  extension.slice(1)
)

export type CatboxUploadInput =
  { kind: 'path'; filePath: string } | { kind: 'bytes'; fileName: string; bytes: Uint8Array }

export interface CatboxFileInfo {
  fileName: string
  size: number
  mimeType: string
  input: CatboxUploadInput
}

export type CatboxPickResult =
  | { status: 'canceled' }
  | ({ status: 'selected' } & CatboxFileInfo)
  | { status: 'error'; message: string }

export type CatboxUploadResult =
  { status: 'uploaded'; url: string } | { status: 'error'; message: string }
