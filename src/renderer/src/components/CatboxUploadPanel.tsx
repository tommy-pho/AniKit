import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  CATBOX_IMAGE_MIME_TYPES,
  CATBOX_MAX_FILE_BYTES,
  type CatboxFileInfo
} from '../types/catbox'
import Button from './Button'
import './CatboxUploadPanel.css'

interface CatboxUploadPanelBaseProps {
  disabled?: boolean
}

type CatboxUploadPanelProps =
  | (CatboxUploadPanelBaseProps & { mode?: 'body'; onInsert: (markup: string) => void })
  | (CatboxUploadPanelBaseProps & { mode: 'header'; onHeaderImage: (url: string) => void })

interface PanelLayout {
  horizontalAlign: 'left' | 'right'
  verticalAlign: 'above' | 'below'
  maxHeight: number
}

const MAX_POPOVER_HEIGHT = 448
const POPOVER_EDGE_GAP = 12
const POPOVER_TRIGGER_GAP = 8
const IMAGE_ONLY_MESSAGE = 'Only image files are supported.'
const TOO_LARGE_MESSAGE = 'The selected file is too large. Catbox accepts files up to 200 MB.'
const UNREADABLE_MESSAGE = 'The selected file could not be read.'
const DEFAULT_PANEL_LAYOUT: PanelLayout = {
  horizontalAlign: 'right',
  verticalAlign: 'below',
  maxHeight: MAX_POPOVER_HEIGHT
}

function getFileExtension(fileName: string): string {
  const index = fileName.lastIndexOf('.')
  return index < 0 ? '' : fileName.slice(index).toLowerCase()
}

function getMimeTypeForName(fileName: string): string | null {
  return CATBOX_IMAGE_MIME_TYPES[getFileExtension(fileName)] ?? null
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`

  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`
}

function validateDroppedFile(file: File): string | null {
  const hasImageExtension = getFileExtension(file.name) in CATBOX_IMAGE_MIME_TYPES
  const hasImageMime = file.type === '' || file.type.startsWith('image/')

  if (!hasImageExtension || !hasImageMime) return IMAGE_ONLY_MESSAGE
  if (file.size > CATBOX_MAX_FILE_BYTES) return TOO_LARGE_MESSAGE

  return null
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function CatboxUploadPanel(props: CatboxUploadPanelProps): React.JSX.Element {
  const { disabled = false } = props
  const isHeaderMode = props.mode === 'header'
  const [isOpen, setIsOpen] = useState(false)
  const [selectedFile, setSelectedFile] = useState<CatboxFileInfo | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [layout, setLayout] = useState<PanelLayout>(DEFAULT_PANEL_LAYOUT)
  const rootRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const successRef = useRef<HTMLDivElement>(null)
  const popoverId = useId()
  const urlId = useId()
  const isBusy = disabled || isUploading

  const resetPanel = (): void => {
    setSelectedFile(null)
    setIsDragging(false)
    setUrl(null)
    setError(null)
    setStatus(null)
  }

  const closePanel = (): void => {
    setIsOpen(false)
    resetPanel()
  }

  useEffect(() => {
    if (!isOpen) return

    const handleOutsideMouseDown = (event: MouseEvent): void => {
      if (isUploading || rootRef.current?.contains(event.target as Node)) return

      setIsOpen(false)
      setSelectedFile(null)
      setIsDragging(false)
      setUrl(null)
      setError(null)
      setStatus(null)
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || isUploading) return

      event.preventDefault()
      setIsOpen(false)
      setSelectedFile(null)
      setIsDragging(false)
      setUrl(null)
      setError(null)
      setStatus(null)
      rootRef.current?.querySelector<HTMLButtonElement>('.catbox-upload__trigger')?.focus()
    }

    document.addEventListener('mousedown', handleOutsideMouseDown, true)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, isUploading])

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' })
  }, [error])

  useEffect(() => {
    if (url) successRef.current?.scrollIntoView({ block: 'nearest' })
  }, [url])

  useLayoutEffect(() => {
    if (!isOpen) return

    const root = rootRef.current
    const popover = popoverRef.current
    const editor = root?.closest('.block-editor')

    if (!root || !popover || !editor) return

    const updateAlignment = (): void => {
      const triggerRect = root.getBoundingClientRect()
      const editorRect = editor.getBoundingClientRect()
      const popoverWidth = popover.getBoundingClientRect().width
      const leftBoundary = Math.max(editorRect.left, 0) + POPOVER_EDGE_GAP
      const rightBoundary = Math.min(editorRect.right, window.innerWidth) - POPOVER_EDGE_GAP
      const topBoundary = Math.max(editorRect.top, 0) + POPOVER_EDGE_GAP
      const bottomBoundary = Math.min(editorRect.bottom, window.innerHeight) - POPOVER_EDGE_GAP
      const fitsOnLeft = triggerRect.left + popoverWidth <= rightBoundary
      const fitsOnRight = triggerRect.right - popoverWidth >= leftBoundary
      const triggerCenter = triggerRect.left + triggerRect.width / 2
      const editorCenter = editorRect.left + editorRect.width / 2
      const spaceBelow = bottomBoundary - triggerRect.bottom - POPOVER_TRIGGER_GAP
      const spaceAbove = triggerRect.top - topBoundary - POPOVER_TRIGGER_GAP
      const verticalAlign = spaceBelow >= spaceAbove ? 'below' : 'above'
      const availableSpace = verticalAlign === 'below' ? spaceBelow : spaceAbove
      const maxHeight = Math.max(120, Math.min(MAX_POPOVER_HEIGHT, Math.floor(availableSpace)))
      let horizontalAlign: 'left' | 'right'

      if (fitsOnLeft && fitsOnRight) {
        horizontalAlign = triggerCenter > editorCenter ? 'right' : 'left'
      } else if (fitsOnRight) {
        horizontalAlign = 'right'
      } else {
        horizontalAlign = 'left'
      }

      setLayout({ horizontalAlign, verticalAlign, maxHeight })

      if (editor.scrollLeft !== 0) editor.scrollLeft = 0
    }

    updateAlignment()
    const resizeObserver = new ResizeObserver(updateAlignment)
    resizeObserver.observe(editor)
    window.addEventListener('resize', updateAlignment)
    editor.addEventListener('scroll', updateAlignment, { passive: true })

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateAlignment)
      editor.removeEventListener('scroll', updateAlignment)
    }
  }, [isOpen])

  const handleToggle = (): void => {
    if (isUploading) return

    if (isOpen) {
      closePanel()
      return
    }

    resetPanel()
    setIsOpen(true)
  }

  const applyFileInfo = (info: CatboxFileInfo): void => {
    setSelectedFile(info)
    setUrl(null)
    setError(null)
    setStatus(null)
  }

  const handleChooseFile = async (): Promise<void> => {
    if (isBusy) return

    try {
      const result = await window.api.pickCatboxFile()

      if (result.status === 'canceled') return
      if (result.status === 'error') {
        setSelectedFile(null)
        setUrl(null)
        setStatus(null)
        setError(result.message)
        return
      }

      applyFileInfo({
        fileName: result.fileName,
        size: result.size,
        mimeType: result.mimeType,
        input: result.input
      })
    } catch {
      setSelectedFile(null)
      setUrl(null)
      setStatus(null)
      setError('The file picker could not be opened.')
    }
  }

  const handleDroppedFile = async (file: File): Promise<void> => {
    const validationError = validateDroppedFile(file)

    if (validationError) {
      setSelectedFile(null)
      setUrl(null)
      setStatus(null)
      setError(validationError)
      return
    }

    const mimeType = getMimeTypeForName(file.name) ?? file.type
    let filePath: string

    try {
      filePath = window.api.getPathForFile(file)
    } catch {
      filePath = ''
    }

    if (filePath !== '') {
      applyFileInfo({
        fileName: file.name,
        size: file.size,
        mimeType,
        input: { kind: 'path', filePath }
      })
      return
    }

    try {
      const bytes = new Uint8Array(await file.arrayBuffer())

      if (bytes.byteLength > CATBOX_MAX_FILE_BYTES) {
        setSelectedFile(null)
        setUrl(null)
        setStatus(null)
        setError(TOO_LARGE_MESSAGE)
        return
      }

      applyFileInfo({
        fileName: file.name,
        size: bytes.byteLength,
        mimeType,
        input: { kind: 'bytes', fileName: file.name, bytes }
      })
    } catch {
      setSelectedFile(null)
      setUrl(null)
      setStatus(null)
      setError(UNREADABLE_MESSAGE)
    }
  }

  const handleUpload = async (): Promise<void> => {
    if (!selectedFile || isUploading) return

    setIsUploading(true)
    setError(null)
    setStatus(null)
    setUrl(null)

    try {
      const result = await window.api.uploadCatboxFile(selectedFile.input)

      if (result.status === 'uploaded') {
        if (props.mode === 'header') {
          props.onHeaderImage(result.url)
          closePanel()
          return
        }

        setUrl(result.url)
        setStatus('Uploaded to Catbox')
      } else {
        setError(result.message)
      }
    } catch {
      setError('Could not upload to Catbox. Check your connection and try again.')
    } finally {
      setIsUploading(false)
    }
  }

  const handleCopyUrl = async (): Promise<void> => {
    if (!url) return

    try {
      await navigator.clipboard.writeText(url)
      setError(null)
      setStatus('URL copied')
    } catch {
      setStatus(null)
      setError('Could not copy the URL.')
    }
  }

  const handleInsert = (format: 'markdown' | 'html'): void => {
    if (!url || props.mode === 'header') return

    const markup =
      format === 'markdown' ? `img%(${url})` : `<img src="${escapeHtmlAttribute(url)}" width="50%">`

    props.onInsert(markup)
    closePanel()
  }

  return (
    <div
      ref={rootRef}
      className="catbox-upload"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen || isUploading) return

        event.preventDefault()
        event.stopPropagation()
        closePanel()
        rootRef.current?.querySelector<HTMLButtonElement>('.catbox-upload__trigger')?.focus()
      }}
    >
      <Button
        variant="secondary"
        size="sm"
        className="catbox-upload__trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        disabled={isBusy}
        onClick={handleToggle}
      >
        {isHeaderMode ? 'Choose image' : 'Upload to Catbox'}
      </Button>

      {isOpen && (
        <div
          ref={popoverRef}
          id={popoverId}
          className="catbox-upload__popover"
          data-align={layout.horizontalAlign}
          data-vertical={layout.verticalAlign}
          style={{ maxHeight: `${layout.maxHeight}px` }}
          role="dialog"
          aria-label="Upload to Catbox"
        >
          <h3 className="catbox-upload__title">Upload to Catbox</h3>
          <p className="catbox-upload__hint">
            Images up to 200 MB. Uploads are anonymous — no account needed.
          </p>

          <div
            className={`catbox-upload__dropzone${isDragging ? ' catbox-upload__dropzone--active' : ''}`}
            role="group"
            aria-label="Catbox upload drop zone"
            aria-disabled={isBusy || undefined}
            onDragEnter={(event) => {
              if (isBusy) return
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragOver={(event) => {
              if (isBusy) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
              setIsDragging(true)
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node)) return
              setIsDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              if (isBusy) return

              const file = event.dataTransfer.files[0]

              if (!file) {
                setError('Drop an image file here.')
                return
              }

              void handleDroppedFile(file)
            }}
          >
            <p className="catbox-upload__dropzone-text">Drag an image or GIF here</p>
            <Button
              variant="secondary"
              size="sm"
              autoFocus
              disabled={isBusy}
              onClick={() => void handleChooseFile()}
            >
              Choose file
            </Button>
          </div>

          {selectedFile && (
            <div className="catbox-upload__file">
              <span className="catbox-upload__file-name">{selectedFile.fileName}</span>
              <span className="catbox-upload__file-size">{formatFileSize(selectedFile.size)}</span>
            </div>
          )}

          <Button
            variant="primary"
            onClick={() => void handleUpload()}
            loading={isUploading}
            disabled={!selectedFile || isBusy}
          >
            Upload
          </Button>

          {error && (
            <p ref={errorRef} className="catbox-upload__error" role="alert">
              {error}
            </p>
          )}

          {status && (
            <p className="catbox-upload__status" role="status">
              {status}
            </p>
          )}

          {url && (
            <div ref={successRef} className="catbox-upload__success">
              <label className="catbox-upload__field-label" htmlFor={urlId}>
                Direct URL
              </label>
              <input
                id={urlId}
                className="catbox-upload__url"
                type="text"
                value={url}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className="catbox-upload__actions">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void handleCopyUrl()}
                >
                  Copy URL
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => handleInsert('markdown')}
                >
                  Insert as Markdown
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => handleInsert('html')}
                >
                  Insert as HTML
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default CatboxUploadPanel
