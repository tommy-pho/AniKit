export type DividerExportResult =
  | { status: 'canceled' }
  | { status: 'exported'; filePath: string; width: number; height: number }
  | { status: 'error'; message: string }
