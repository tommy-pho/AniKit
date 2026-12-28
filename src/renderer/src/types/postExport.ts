export type PostExportResult =
  | { status: 'canceled' }
  | { status: 'exported'; filePath: string }
  | { status: 'error'; message: string }
