import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { getInstalledFontCatalog } from '../fonts/fontCatalog'
import { getBlockTextStyle } from '../fonts/textStyle'
import { renderAniListMarkdownWithSpoilers, sanitizeSpoilerHtml } from '../markdown/anilistMarkdown'
import { isAllowedWebmEmbedUrl, isAllowedYouTubeEmbedUrl } from '../markdown/embeds'
import {
  escapeHtmlAttribute,
  formatMarkdown,
  getSelectedImageHtml,
  type MarkdownFormatAction
} from '../markdown/formatting'
import { create, remove, update } from '../store/blockStore'
import { list as listCategories } from '../store/categoryStore'
import { resolve } from '../store/linkStore'
import { normalizeTagList } from '../tags/tagCatalog'
import type { ContentBlock } from '../types/block'
import { compactBlockStyle, resolveBlockStyle, type ResolvedBlockStyle } from '../types/blockStyle'
import type { Category } from '../types/category'
import {
  compactHeaderFade,
  getHeaderFadeHexValue,
  resolveHeaderFade,
  type ResolvedHeaderFade
} from '../types/headerFade'
import {
  formatBlockDisplayDate,
  formatRelativeDate,
  getBlockCreatedDateInputValue,
  getBlockDisplayDateTime,
  toLocalDateInputValue
} from '../utils/blockDates'
import { copyTextToClipboard } from '../utils/clipboard'
import {
  loadSpoilerPreviewColors,
  SPOILER_PREVIEW_PREFERENCES_EVENT,
  type SpoilerPreviewColors
} from '../utils/spoilerPreviewPreferences'
import Button from './Button'
import CatboxUploadPanel from './CatboxUploadPanel'
import FontControls from './FontControls'
import FormattingToolbar from './FormattingToolbar'
import { TagSelector } from './TagControls'
import ToolbarDialog, { type ToolbarDialogField } from './ToolbarDialog'
import './HeaderFade.css'
import './BlockEditor.css'

interface BlockEditorProps {
  block: ContentBlock | null
  defaultCategory: string
  onClose: () => void
  onChanged: () => void
}

interface BlockDraft {
  title: string
  description: string
  category: string
  createdDate: string
  headerImage: string
  body: string
  tags: string[]
}

type StringDraftField = Exclude<keyof BlockDraft, 'tags'>

type BusyAction = 'save' | 'duplicate' | 'delete' | null
type ToolbarDialogState =
  | { kind: 'link'; selectedText: string; selectedImageHtml: string | null }
  | { kind: 'image' }
  | { kind: 'youtube' }
  | { kind: 'webm' }
  | { kind: 'image-percent' }

const COPY_ALL_FEEDBACK_MS = 1500
const COPY_ALL_TOAST_MS = 4000
const HEADER_IMAGE_URL_ERROR = 'Enter a valid http:// or https:// image URL.'
const LINK_URL_ERROR = 'Enter a valid http:// or https:// link URL.'
const TOOLBAR_IMAGE_URL_ERROR = 'Enter a valid http://, https://, or data:image/ image URL.'
const VIDEO_URL_ERROR = 'Enter a valid http:// or https:// video URL.'

function parseHttpUrl(value: string): string | null {
  const trimmed = value.trim()

  if (trimmed === '' || !/^https?:\/\//i.test(trimmed)) return null

  try {
    const url = new URL(trimmed)

    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.hostname === '') {
      return null
    }

    return trimmed
  } catch {
    return null
  }
}

function parseToolbarImageUrl(value: string): string | null {
  const trimmed = value.trim()

  if (trimmed === '') return null
  if (/^data:image\//i.test(trimmed)) return trimmed

  return parseHttpUrl(trimmed)
}

function getToolbarDialogTitle(dialog: ToolbarDialogState): string {
  if (dialog.kind === 'link') return 'Add Link'
  if (dialog.kind === 'image') return 'Add image'
  if (dialog.kind === 'youtube') return 'Add YouTube Video'
  if (dialog.kind === 'webm') return 'Add WebM Video'

  return 'Image width'
}

function getToolbarDialogFields(dialog: ToolbarDialogState): ToolbarDialogField[] {
  if (dialog.kind === 'link') {
    return [
      {
        name: 'url',
        label: 'Link URL',
        initialValue: '',
        placeholder: 'https://example.com',
        inputMode: 'url',
        required: true
      },
      {
        name: 'text',
        label: 'Link Text',
        initialValue: dialog.selectedImageHtml === null ? dialog.selectedText : '',
        placeholder: 'Optional',
        inputMode: 'text'
      }
    ]
  }

  if (dialog.kind === 'image') {
    return [
      {
        name: 'url',
        label: 'Please input an image URL',
        initialValue: '',
        placeholder: 'https://example.com/image.png',
        inputMode: 'url',
        required: true
      }
    ]
  }

  if (dialog.kind === 'youtube') {
    return [
      {
        name: 'url',
        label: 'Please input a YouTube video URL',
        initialValue: '',
        placeholder: 'https://www.youtube.com/watch?v=…',
        inputMode: 'url',
        required: true
      }
    ]
  }

  if (dialog.kind === 'webm') {
    return [
      {
        name: 'url',
        label: 'Please input a WebM video URL',
        initialValue: '',
        placeholder: 'https://example.com/video.webm',
        inputMode: 'url',
        required: true
      }
    ]
  }

  return [
    {
      name: 'percent',
      label: 'Width percentage (1-100)',
      initialValue: '100',
      inputMode: 'numeric'
    }
  ]
}

function BlockEditor({
  block,
  defaultCategory,
  onClose,
  onChanged
}: BlockEditorProps): React.JSX.Element {
  const [draft, setDraft] = useState<BlockDraft>(() => ({
    title: block?.title ?? '',
    description: block?.description ?? '',
    category: block?.category ?? defaultCategory,
    createdDate: getBlockCreatedDateInputValue(block),
    headerImage: block?.headerImage ?? '',
    body: block?.body ?? '',
    tags: normalizeTagList(block?.tags ?? [])
  }))
  const [headerImageUrl, setHeaderImageUrl] = useState(block?.headerImage ?? '')
  const [headerImageError, setHeaderImageError] = useState<string | null>(null)
  const [headerImagePreviewFailed, setHeaderImagePreviewFailed] = useState(false)
  const [headerFade, setHeaderFade] = useState<ResolvedHeaderFade>(() =>
    resolveHeaderFade(block?.headerFade)
  )
  const [headerFadeFromHex, setHeaderFadeFromHex] = useState(() =>
    getHeaderFadeHexValue(resolveHeaderFade(block?.headerFade).from)
  )
  const [headerFadeToHex, setHeaderFadeToHex] = useState(() =>
    getHeaderFadeHexValue(resolveHeaderFade(block?.headerFade).to)
  )
  const [categories, setCategories] = useState<Category[]>([])
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyAllCopied, setCopyAllCopied] = useState(false)
  const [copyAllToast, setCopyAllToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toolbarDialog, setToolbarDialog] = useState<ToolbarDialogState | null>(null)
  const [revealedSpoiler, setRevealedSpoiler] = useState<{
    index: number
    element: HTMLElement
  } | null>(null)
  const [showPreview, setShowPreview] = useState(true)
  const [spoilerPreviewColors, setSpoilerPreviewColors] = useState<SpoilerPreviewColors>(() =>
    loadSpoilerPreviewColors()
  )
  const [style, setStyle] = useState<ResolvedBlockStyle>(() => resolveBlockStyle(block?.style))
  const [availableFonts, setAvailableFonts] = useState<string[]>([])
  const [fontsLoading, setFontsLoading] = useState(true)
  const copyTimerRef = useRef<number | null>(null)
  const copyAllTimerRef = useRef<number | null>(null)
  const copyAllToastTimerRef = useRef<number | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const editorRef = useRef<HTMLElement>(null)
  const pendingSelectionRef = useRef<{ selectionStart: number; selectionEnd: number } | null>(null)
  const previewData = useMemo(() => renderAniListMarkdownWithSpoilers(draft.body), [draft.body])
  const previewHtml = previewData.html
  const textStyle = getBlockTextStyle(style)
  const previewContentStyle = {
    ...textStyle,
    '--anikit-spoiler-preview-background': spoilerPreviewColors.background,
    '--anikit-spoiler-preview-text-color': spoilerPreviewColors.textColor
  } as CSSProperties

  useEffect(() => {
    let cancelled = false

    const loadCategories = async (): Promise<void> => {
      try {
        const nextCategories = await listCategories()
        if (!cancelled) setCategories(nextCategories)
      } catch (loadError) {
        console.error('[categoryStore] Could not load categories.', loadError)
        if (!cancelled) setError('Could not load categories.')
      }
    }

    void loadCategories()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      if (copyAllTimerRef.current !== null) window.clearTimeout(copyAllTimerRef.current)
      if (copyAllToastTimerRef.current !== null) {
        window.clearTimeout(copyAllToastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const updateSpoilerPreviewColors = (): void => {
      setSpoilerPreviewColors(loadSpoilerPreviewColors())
    }

    window.addEventListener(SPOILER_PREVIEW_PREFERENCES_EVENT, updateSpoilerPreviewColors)
    window.addEventListener('storage', updateSpoilerPreviewColors)

    return () => {
      window.removeEventListener(SPOILER_PREVIEW_PREFERENCES_EVENT, updateSpoilerPreviewColors)
      window.removeEventListener('storage', updateSpoilerPreviewColors)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    void getInstalledFontCatalog()
      .then((fonts) => {
        if (cancelled) return

        setAvailableFonts(fonts)
        setFontsLoading(false)
        setStyle((current) => {
          if (current.fontFamily === '' || fonts.includes(current.fontFamily)) return current

          return { ...current, fontFamily: '' }
        })
      })
      .catch((fontError) => {
        if (cancelled) return

        console.error('[fonts] Could not load installed fonts.', fontError)
        setFontsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || busyAction !== null) return
      if (toolbarDialog !== null || revealedSpoiler !== null) return

      const editor = editorRef.current

      if (editor?.querySelector('.catbox-upload__popover, .emoji-picker__popover')) return

      event.preventDefault()
      onClose()
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [busyAction, onClose, revealedSpoiler, toolbarDialog])

  useLayoutEffect(() => {
    if (revealedSpoiler === null) return

    const host = revealedSpoiler.element
    const originalRole = host.getAttribute('role')
    const originalTabIndex = host.getAttribute('tabindex')
    const originalAriaLabel = host.getAttribute('aria-label')

    host.classList.add('anikit-spoiler--revealed')
    host.removeAttribute('role')
    host.removeAttribute('tabindex')
    host.removeAttribute('aria-label')

    return () => {
      host.classList.remove('anikit-spoiler--revealed')

      if (originalRole !== null) host.setAttribute('role', originalRole)
      if (originalTabIndex !== null) host.setAttribute('tabindex', originalTabIndex)
      if (originalAriaLabel !== null) host.setAttribute('aria-label', originalAriaLabel)
    }
  }, [revealedSpoiler])

  useEffect(() => {
    if (revealedSpoiler === null) return

    const host = revealedSpoiler.element
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return

      event.preventDefault()
      setRevealedSpoiler(null)
      window.requestAnimationFrame(() => host.focus())
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [revealedSpoiler])

  useEffect(() => {
    const textarea = bodyRef.current
    const selection = pendingSelectionRef.current

    if (!textarea || selection === null) return

    pendingSelectionRef.current = null
    textarea.focus()
    textarea.setSelectionRange(selection.selectionStart, selection.selectionEnd)
  }, [draft.body])

  const updateField = (field: StringDraftField, value: string): void => {
    setDraft((current) => ({ ...current, [field]: value }))
    if (field === 'body') {
      setCopied(false)
      setRevealedSpoiler(null)
    }
  }

  const handleFormatMarkdown = (action: MarkdownFormatAction): void => {
    const textarea = bodyRef.current

    if (!textarea) return

    if (action === 'link') {
      const selectedText = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)

      setToolbarDialog({
        kind: 'link',
        selectedText,
        selectedImageHtml: getSelectedImageHtml(selectedText)
      })
      return
    }

    if (action === 'image') {
      setToolbarDialog({ kind: 'image' })
      return
    }

    if (action === 'youtube' || action === 'webm') {
      setToolbarDialog({ kind: action })
      return
    }

    if (action === 'image-percent') {
      setToolbarDialog({ kind: 'image-percent' })
      return
    }

    const result = formatMarkdown(
      action,
      textarea.value,
      textarea.selectionStart,
      textarea.selectionEnd
    )

    if (result.error) {
      setError(result.error)
      return
    }

    if (!result.edit) return

    setError(null)
    pendingSelectionRef.current = {
      selectionStart: result.edit.selectionStart,
      selectionEnd: result.edit.selectionEnd
    }
    updateField('body', result.edit.value)
  }

  const insertAtSelection = (text: string): void => {
    const textarea = bodyRef.current

    if (!textarea) return

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const value = textarea.value
    const caret = start + text.length

    pendingSelectionRef.current = { selectionStart: caret, selectionEnd: caret }
    setError(null)
    updateField('body', `${value.slice(0, start)}${text}${value.slice(end)}`)
  }

  const handleToolbarDialogSubmit = (values: Record<string, string>): string | null => {
    const textarea = bodyRef.current

    if (toolbarDialog === null) return null
    if (!textarea) return 'Could not insert into the block body.'

    if (toolbarDialog.kind === 'link') {
      const url = parseHttpUrl(values.url ?? '')

      if (url === null) return LINK_URL_ERROR

      const linkText = (values.text ?? '').trim()
      const selectedText = toolbarDialog.selectedText.trim()
      const markup =
        linkText !== ''
          ? `[${linkText}](${url})`
          : toolbarDialog.selectedImageHtml !== null
            ? `<a href="${escapeHtmlAttribute(url)}">${toolbarDialog.selectedImageHtml}</a>`
            : `[${selectedText || 'text'}](${url})`

      insertAtSelection(markup)
      return null
    }

    if (toolbarDialog.kind === 'image') {
      const url = parseToolbarImageUrl(values.url ?? '')

      if (url === null) return TOOLBAR_IMAGE_URL_ERROR

      insertAtSelection(`img%(${url})`)
      return null
    }

    if (toolbarDialog.kind === 'youtube' || toolbarDialog.kind === 'webm') {
      const url = parseHttpUrl(values.url ?? '')

      if (url === null) return VIDEO_URL_ERROR

      insertAtSelection(`${toolbarDialog.kind}(${url})`)
      return null
    }

    const result = formatMarkdown(
      'image-percent',
      textarea.value,
      textarea.selectionStart,
      textarea.selectionEnd,
      { imagePercent: values.percent ?? '' }
    )

    if (result.error) return result.error
    if (!result.edit) return 'Could not insert the image.'

    setError(null)
    pendingSelectionRef.current = {
      selectionStart: result.edit.selectionStart,
      selectionEnd: result.edit.selectionEnd
    }
    updateField('body', result.edit.value)
    return null
  }

  const handleInsertEmoji = (emoji: string): void => insertAtSelection(emoji)

  const handleStyleChange = (patch: Partial<ResolvedBlockStyle>): void => {
    setStyle((current) => ({ ...current, ...patch }))
  }

  const applyHeaderImage = (url: string): void => {
    setDraft((current) => ({ ...current, headerImage: url }))
    setHeaderImageUrl(url)
    setHeaderImageError(null)
    setHeaderImagePreviewFailed(false)
  }

  const handleRemoveHeaderImage = (): void => {
    setDraft((current) => ({ ...current, headerImage: '' }))
    setHeaderImageUrl('')
    setHeaderImageError(null)
    setHeaderImagePreviewFailed(false)
  }

  const handleUseHeaderImageUrl = (): void => {
    const url = parseHttpUrl(headerImageUrl)

    if (url === null) {
      setHeaderImageError(HEADER_IMAGE_URL_ERROR)
      return
    }

    applyHeaderImage(url)
  }

  const updateHeaderFade = (patch: Partial<ResolvedHeaderFade>): void => {
    setHeaderFade((current) => ({ ...current, ...patch }))
  }

  const openSpoiler = (element: HTMLElement): void => {
    if (element.classList.contains('anikit-spoiler--revealed')) return

    const match = /^anikit-spoiler-(\d+)$/.exec(element.id)

    if (match === null) return

    const index = Number(match[1])

    if (previewData.spoilerHtml[index] === undefined) return

    setRevealedSpoiler({ index, element })
  }

  const closeRevealedSpoiler = (): void => {
    if (revealedSpoiler === null) return

    const host = revealedSpoiler.element
    setRevealedSpoiler(null)
    window.requestAnimationFrame(() => host.focus())
  }

  const activateVideoEmbed = (poster: HTMLElement): void => {
    const container = poster.closest('.anikit-video-embed')

    if (!(container instanceof HTMLElement)) return
    if (container.classList.contains('anikit-video-embed--playing')) return

    const player = container.querySelector('.anikit-video-embed__player')

    if (player instanceof HTMLIFrameElement) {
      const source = player.getAttribute('data-anikit-src')

      if (source === null || !isAllowedYouTubeEmbedUrl(source)) return

      container.classList.add('anikit-video-embed--playing')
      player.setAttribute('src', source)
      player.focus()
      return
    }

    if (player instanceof HTMLVideoElement) {
      const source = player.getAttribute('data-anikit-src')

      if (source === null || !isAllowedWebmEmbedUrl(source)) return

      container.classList.add('anikit-video-embed--playing')
      player.src = source
      player.load()
      void player.play().catch(() => {
        // The native controls remain available if playback is interrupted.
      })
      player.focus()
    }
  }

  const handlePreviewClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (!(event.target instanceof Element)) return

    const poster = event.target.closest('.anikit-video-embed__poster')

    if (poster instanceof HTMLElement) {
      event.preventDefault()
      activateVideoEmbed(poster)
      return
    }

    const spoiler = event.target.closest('.anikit-spoiler')

    if (spoiler instanceof HTMLElement) openSpoiler(spoiler)
  }

  const handlePreviewKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    if (!(event.target instanceof HTMLElement)) return

    const poster = event.target.closest('.anikit-video-embed__poster')

    if (poster instanceof HTMLElement) {
      event.preventDefault()
      activateVideoEmbed(poster)
      return
    }

    if (!event.target.classList.contains('anikit-spoiler')) return

    event.preventDefault()
    openSpoiler(event.target)
  }

  const getCreatedDateOverride = (): string | undefined => {
    const value = draft.createdDate.trim()
    const fallback = block
      ? toLocalDateInputValue(block.createdAt)
      : toLocalDateInputValue(new Date())

    if (value === '' || value === fallback || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return undefined
    }

    return value
  }

  const getDescription = (): string | undefined => {
    const value = draft.description.trim()

    return value === '' ? undefined : value
  }

  const handleSave = async (): Promise<void> => {
    if (busyAction !== null) return

    setError(null)
    setBusyAction('save')

    try {
      const input = {
        title: draft.title,
        description: getDescription(),
        category: draft.category,
        body: draft.body,
        tags: normalizeTagList(draft.tags),
        createdDate: getCreatedDateOverride(),
        style: compactBlockStyle(style),
        headerImage: draft.headerImage === '' ? undefined : draft.headerImage,
        headerFade: compactHeaderFade(headerFade)
      }

      if (block) {
        const saved = await update(block.id, input)

        if (!saved) {
          setError('This block no longer exists.')
          setBusyAction(null)
          return
        }
      } else {
        await create(input)
      }

      onChanged()
      onClose()
    } catch (saveError) {
      console.error('[blockStore] Could not save block.', saveError)
      setError('Could not save block.')
      setBusyAction(null)
    }
  }

  const handleDuplicate = async (): Promise<void> => {
    if (!block || busyAction !== null) return

    setError(null)
    setBusyAction('duplicate')

    try {
      await create({
        title: `${draft.title} (copy)`,
        description: getDescription(),
        category: draft.category,
        body: draft.body,
        tags: normalizeTagList(draft.tags),
        createdDate: getCreatedDateOverride(),
        style: compactBlockStyle(style),
        headerImage: draft.headerImage === '' ? undefined : draft.headerImage,
        headerFade: compactHeaderFade(headerFade)
      })
      onChanged()
      onClose()
    } catch (duplicateError) {
      console.error('[blockStore] Could not duplicate block.', duplicateError)
      setError('Could not duplicate block.')
      setBusyAction(null)
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!block || busyAction !== null) return

    setError(null)
    setBusyAction('delete')

    try {
      await remove(block.id)
      onChanged()
      onClose()
    } catch (deleteError) {
      console.error('[blockStore] Could not delete block.', deleteError)
      setError('Could not delete block.')
      setBusyAction(null)
    }
  }

  const handleCopy = async (): Promise<void> => {
    if (busyAction !== null) return

    setError(null)

    try {
      const resolvedBody = await resolve(draft.body)
      await navigator.clipboard.writeText(resolvedBody)
      setCopied(true)

      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch (copyError) {
      console.error('[blockEditor] Could not copy block body.', copyError)
      setError('Could not copy to clipboard.')
    }
  }

  const clearCopyAllFeedback = (): void => {
    if (copyAllTimerRef.current !== null) {
      window.clearTimeout(copyAllTimerRef.current)
      copyAllTimerRef.current = null
    }

    setCopyAllCopied(false)
  }

  const clearCopyAllToast = (): void => {
    if (copyAllToastTimerRef.current !== null) {
      window.clearTimeout(copyAllToastTimerRef.current)
      copyAllToastTimerRef.current = null
    }

    setCopyAllToast(null)
  }

  const handleCopyAll = async (): Promise<void> => {
    if (busyAction !== null) return

    clearCopyAllFeedback()
    clearCopyAllToast()

    try {
      await copyTextToClipboard(draft.body)
      setCopyAllCopied(true)
      copyAllTimerRef.current = window.setTimeout(() => {
        setCopyAllCopied(false)
        copyAllTimerRef.current = null
      }, COPY_ALL_FEEDBACK_MS)
    } catch (copyAllError) {
      console.error('[blockEditor] Could not copy raw block body.', copyAllError)
      const clipboardBlocked =
        copyAllError instanceof DOMException &&
        (copyAllError.name === 'NotAllowedError' || copyAllError.name === 'SecurityError')

      setCopyAllToast(
        clipboardBlocked
          ? 'Clipboard access was blocked. Check clipboard permissions and try again.'
          : 'Could not copy the raw editor content. Try again.'
      )
      copyAllToastTimerRef.current = window.setTimeout(() => {
        setCopyAllToast(null)
        copyAllToastTimerRef.current = null
      }, COPY_ALL_TOAST_MS)
    }
  }

  const fadeToggleDisabled = busyAction !== null || draft.headerImage === ''
  const fadeControlsDisabled = fadeToggleDisabled || !headerFade.enabled
  const headerImagePreviewVisible = draft.headerImage !== '' && !headerImagePreviewFailed
  const showHeaderFadePreview = headerImagePreviewVisible && headerFade.enabled
  const headerFadePreviewStyle = showHeaderFadePreview
    ? ({
        '--anikit-header-fade-from': headerFade.from,
        '--anikit-header-fade-to': headerFade.to,
        '--anikit-header-fade-start': `${headerFade.start}%`,
        '--anikit-header-fade-end': `${headerFade.end}%`
      } as CSSProperties)
    : undefined
  const hasDraftCategory = categories.some((category) => category.key === draft.category)

  return (
    <div className="block-editor-overlay">
      <section
        ref={editorRef}
        className="block-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-editor-title"
      >
        <div className="block-editor__header">
          <div className="block-editor__heading">
            <h2 id="block-editor-title" className="block-editor__title">
              {block ? 'Edit block' : 'New block'}
            </h2>
            {block && (
              <p className="block-editor__timestamps">
                Created{' '}
                <time dateTime={getBlockDisplayDateTime(block)}>
                  {formatBlockDisplayDate(block)}
                </time>
                {' · '}
                Updated{' '}
                <time dateTime={block.updatedAt}>{formatRelativeDate(block.updatedAt)}</time>
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="block-editor__close"
            aria-label="Close editor"
            onClick={onClose}
            disabled={busyAction !== null}
          >
            <svg
              className="block-editor__close-icon"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </Button>
        </div>

        <form
          className="block-editor__form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSave()
          }}
        >
          <div className="block-editor__field">
            <label htmlFor="block-editor-title-input" className="block-editor__label">
              Title
            </label>
            <input
              id="block-editor-title-input"
              className="block-editor__control"
              type="text"
              value={draft.title}
              onChange={(event) => updateField('title', event.target.value)}
              placeholder="Short label"
              autoFocus
            />
          </div>

          <div className="block-editor__field">
            <label htmlFor="block-editor-description" className="block-editor__label">
              Brief description
            </label>
            <input
              id="block-editor-description"
              className="block-editor__control"
              type="text"
              value={draft.description}
              onChange={(event) => updateField('description', event.target.value)}
              placeholder="Short summary for the Library card"
            />
          </div>

          <div className="block-editor__field">
            <label htmlFor="block-editor-category" className="block-editor__label">
              Category
            </label>
            <select
              id="block-editor-category"
              className="block-editor__control"
              value={draft.category}
              onChange={(event) => updateField('category', event.target.value)}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.key}>
                  {category.label}
                </option>
              ))}
              {!hasDraftCategory && draft.category && (
                <option value={draft.category}>{draft.category}</option>
              )}
            </select>
          </div>

          <div className="block-editor__field">
            <label htmlFor="block-editor-created-date" className="block-editor__label">
              Created date
            </label>
            <input
              id="block-editor-created-date"
              className="block-editor__control"
              type="date"
              value={draft.createdDate}
              onChange={(event) => updateField('createdDate', event.target.value)}
            />
            <p className="block-editor__field-hint">
              Defaults to when this block was first saved. Clear the date to use that original date.
            </p>
          </div>

          <div className="block-editor__field">
            <span id="block-editor-header-image-label" className="block-editor__label">
              Header image
            </span>
            <div
              className="block-editor__header-image-control"
              role="group"
              aria-labelledby="block-editor-header-image-label"
            >
              <div
                className={`block-editor__header-image-preview${
                  showHeaderFadePreview ? ' block-editor__header-image-preview--fading' : ''
                }`}
                style={headerFadePreviewStyle}
              >
                {headerImagePreviewVisible ? (
                  <img
                    className="block-editor__header-image-thumbnail"
                    src={draft.headerImage}
                    alt="Header image preview"
                    referrerPolicy="no-referrer"
                    onError={() => setHeaderImagePreviewFailed(true)}
                  />
                ) : (
                  <span className="block-editor__header-image-placeholder">No header image</span>
                )}
              </div>
              <div className="block-editor__header-image-details">
                <div className="block-editor__header-image-actions">
                  <CatboxUploadPanel
                    mode="header"
                    disabled={busyAction !== null}
                    onHeaderImage={applyHeaderImage}
                  />
                  {draft.headerImage !== '' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleRemoveHeaderImage}
                      disabled={busyAction !== null}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="block-editor__header-image-url">
                  <label
                    htmlFor="block-editor-header-image-url"
                    className="block-editor__header-image-url-label"
                  >
                    Or paste a direct image URL
                  </label>
                  <div className="block-editor__header-image-url-row">
                    <input
                      id="block-editor-header-image-url"
                      className="block-editor__control"
                      type="text"
                      inputMode="url"
                      value={headerImageUrl}
                      onChange={(event) => {
                        setHeaderImageUrl(event.target.value)
                        setHeaderImageError(null)
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return

                        event.preventDefault()
                        handleUseHeaderImageUrl()
                      }}
                      placeholder="https://example.com/header.png"
                      spellCheck={false}
                      autoComplete="off"
                      aria-invalid={headerImageError !== null}
                      aria-describedby={
                        headerImageError !== null ? 'block-editor-header-image-error' : undefined
                      }
                      disabled={busyAction !== null}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleUseHeaderImageUrl}
                      disabled={busyAction !== null}
                    >
                      Use URL
                    </Button>
                  </div>
                </div>
                {headerImageError && (
                  <p
                    id="block-editor-header-image-error"
                    className="block-editor__error block-editor__header-image-error"
                    role="alert"
                  >
                    {headerImageError}
                  </p>
                )}
                <div className="block-editor__header-fade">
                  <label className="block-editor__header-fade-toggle">
                    <input
                      type="checkbox"
                      checked={headerFade.enabled}
                      onChange={(event) => updateHeaderFade({ enabled: event.target.checked })}
                      disabled={fadeToggleDisabled}
                    />
                    <span>Header fade</span>
                  </label>
                  <div className="block-editor__header-fade-grid">
                    <div className="block-editor__header-fade-control">
                      <span className="block-editor__header-fade-label">From</span>
                      <div className="block-editor__header-fade-color-row">
                        <Button
                          variant={headerFade.from === 'transparent' ? 'primary' : 'ghost'}
                          size="sm"
                          aria-pressed={headerFade.from === 'transparent'}
                          onClick={() => updateHeaderFade({ from: 'transparent' })}
                          disabled={fadeControlsDisabled}
                        >
                          Transparent
                        </Button>
                        <input
                          className="block-editor__header-fade-color"
                          type="color"
                          aria-label="From color"
                          value={headerFadeFromHex}
                          onChange={(event) => {
                            const value = event.target.value
                            setHeaderFadeFromHex(value)
                            updateHeaderFade({ from: value })
                          }}
                          disabled={fadeControlsDisabled}
                        />
                      </div>
                      <span className="block-editor__header-fade-value">{headerFade.from}</span>
                    </div>
                    <div className="block-editor__header-fade-control">
                      <span className="block-editor__header-fade-label">To</span>
                      <div className="block-editor__header-fade-color-row">
                        <Button
                          variant={headerFade.to === 'var(--surface-raised)' ? 'primary' : 'ghost'}
                          size="sm"
                          aria-pressed={headerFade.to === 'var(--surface-raised)'}
                          onClick={() => updateHeaderFade({ to: 'var(--surface-raised)' })}
                          disabled={fadeControlsDisabled}
                        >
                          Card surface
                        </Button>
                        <input
                          className="block-editor__header-fade-color"
                          type="color"
                          aria-label="To color"
                          value={headerFadeToHex}
                          onChange={(event) => {
                            const value = event.target.value
                            setHeaderFadeToHex(value)
                            updateHeaderFade({ to: value })
                          }}
                          disabled={fadeControlsDisabled}
                        />
                      </div>
                      <span className="block-editor__header-fade-value">{headerFade.to}</span>
                    </div>
                    <div className="block-editor__header-fade-control">
                      <label
                        htmlFor="block-editor-header-fade-start"
                        className="block-editor__header-fade-label"
                      >
                        Start
                      </label>
                      <div className="block-editor__header-fade-range-row">
                        <input
                          id="block-editor-header-fade-start"
                          className="block-editor__header-fade-range"
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          value={headerFade.start}
                          onChange={(event) =>
                            updateHeaderFade({ start: Number(event.target.value) })
                          }
                          disabled={fadeControlsDisabled}
                        />
                        <output
                          htmlFor="block-editor-header-fade-start"
                          className="block-editor__header-fade-output"
                        >
                          {headerFade.start}%
                        </output>
                      </div>
                    </div>
                    <div className="block-editor__header-fade-control">
                      <label
                        htmlFor="block-editor-header-fade-end"
                        className="block-editor__header-fade-label"
                      >
                        End
                      </label>
                      <div className="block-editor__header-fade-range-row">
                        <input
                          id="block-editor-header-fade-end"
                          className="block-editor__header-fade-range"
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          value={headerFade.end}
                          onChange={(event) =>
                            updateHeaderFade({ end: Number(event.target.value) })
                          }
                          disabled={fadeControlsDisabled}
                        />
                        <output
                          htmlFor="block-editor-header-fade-end"
                          className="block-editor__header-fade-output"
                        >
                          {headerFade.end}%
                        </output>
                      </div>
                    </div>
                  </div>
                  {draft.headerImage === '' && (
                    <p className="block-editor__header-fade-hint">
                      Add a header image to configure the fade.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="block-editor__field">
            <div className="block-editor__body-topline">
              <label htmlFor="block-editor-body" className="block-editor__label">
                Body
              </label>
              <Button
                variant="secondary"
                size="sm"
                className="block-editor__preview-toggle"
                aria-pressed={showPreview}
                aria-controls={showPreview ? 'block-editor-preview' : undefined}
                onClick={() => {
                  setRevealedSpoiler(null)
                  setShowPreview((current) => !current)
                }}
              >
                Preview
              </Button>
            </div>
            <FormattingToolbar
              disabled={busyAction !== null}
              copyAllCopied={copyAllCopied}
              onFormat={handleFormatMarkdown}
              onInsertAtSelection={insertAtSelection}
              onInsertEmoji={handleInsertEmoji}
              onCopyAll={() => void handleCopyAll()}
            />
            <FontControls
              value={style}
              fonts={availableFonts}
              loading={fontsLoading}
              disabled={busyAction !== null}
              onChange={handleStyleChange}
            />
            <div
              className={`block-editor__body-layout${
                showPreview ? ' block-editor__body-layout--split' : ''
              }`}
            >
              <textarea
                ref={bodyRef}
                id="block-editor-body"
                className="block-editor__control block-editor__body"
                value={draft.body}
                onChange={(event) => updateField('body', event.target.value)}
                placeholder="Raw AniList markdown or HTML"
                spellCheck={false}
                style={textStyle}
              />
              {showPreview && (
                <div
                  id="block-editor-preview"
                  className="block-editor__preview"
                  style={textStyle}
                  role="region"
                  aria-label="Live preview"
                >
                  {draft.body.trim() === '' ? (
                    <p className="block-editor__preview-empty">Nothing to preview yet.</p>
                  ) : (
                    <div
                      className="anikit-preview block-editor__preview-content"
                      onClick={handlePreviewClick}
                      onKeyDown={handlePreviewKeyDown}
                      style={previewContentStyle}
                      dangerouslySetInnerHTML={{ __html: previewHtml }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="block-editor__field">
            <span className="block-editor__label">Tags</span>
            <TagSelector
              value={draft.tags}
              onChange={(tags) => setDraft((current) => ({ ...current, tags }))}
              disabled={busyAction !== null}
            />
          </div>

          <div className="block-editor__toolbar">
            <div className="block-editor__toolbar-group">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopy()}
                disabled={busyAction !== null}
              >
                Copy
              </Button>
              {block && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleDuplicate()}
                  loading={busyAction === 'duplicate'}
                  disabled={busyAction !== null && busyAction !== 'duplicate'}
                >
                  Duplicate
                </Button>
              )}
              {block && !confirmingDelete && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={busyAction !== null}
                >
                  Delete
                </Button>
              )}
            </div>
            {copied && (
              <span className="block-editor__status" role="status">
                Copied
              </span>
            )}
          </div>

          {block && confirmingDelete && (
            <div className="block-editor__confirm" role="group" aria-label="Confirm delete">
              <p className="block-editor__confirm-text">Delete this block?</p>
              <div className="block-editor__confirm-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={busyAction !== null}
                >
                  Keep
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleDelete()}
                  loading={busyAction === 'delete'}
                  disabled={busyAction !== null && busyAction !== 'delete'}
                >
                  Delete
                </Button>
              </div>
            </div>
          )}

          {error && (
            <p className="block-editor__error" role="alert">
              {error}
            </p>
          )}

          <div className="block-editor__footer">
            <Button variant="ghost" onClick={onClose} disabled={busyAction !== null}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleSave()}
              loading={busyAction === 'save'}
              disabled={busyAction !== null && busyAction !== 'save'}
            >
              Save
            </Button>
          </div>
        </form>
        {copyAllToast && (
          <div className="block-editor__toast" role="alert">
            {copyAllToast}
          </div>
        )}
      </section>
      {toolbarDialog !== null && (
        <ToolbarDialog
          key={toolbarDialog.kind}
          title={getToolbarDialogTitle(toolbarDialog)}
          fields={getToolbarDialogFields(toolbarDialog)}
          onSubmit={handleToolbarDialogSubmit}
          onClose={() => setToolbarDialog(null)}
        />
      )}
      {revealedSpoiler !== null &&
        revealedSpoiler.element.isConnected &&
        previewData.spoilerHtml[revealedSpoiler.index] !== undefined &&
        createPortal(
          <span className="anikit-spoiler-panel" role="dialog" aria-label="Spoiler content">
            <Button
              variant="ghost"
              size="sm"
              className="anikit-spoiler__close"
              aria-label="Close spoiler"
              onClick={closeRevealedSpoiler}
              autoFocus
            >
              <svg
                className="anikit-spoiler__close-icon"
                viewBox="0 0 16 16"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </Button>
            <span
              className="anikit-spoiler__content"
              dangerouslySetInnerHTML={{
                __html: sanitizeSpoilerHtml(previewData.spoilerHtml[revealedSpoiler.index])
              }}
            />
          </span>,
          revealedSpoiler.element
        )}
    </div>
  )
}

export default BlockEditor
