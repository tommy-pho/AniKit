export type GifSourcePickResult =
  | { status: 'canceled' }
  | {
      status: 'loaded'
      filePath: string
      fileName: string
      mimeType: string
      dataUrl: string
    }
  | { status: 'error'; message: string }

export type GifExportResult =
  | { status: 'canceled' }
  | { status: 'exported'; filePath: string; width: number; height: number }
  | { status: 'error'; message: string }
