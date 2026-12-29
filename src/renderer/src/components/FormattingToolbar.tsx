import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { MarkdownFormatAction } from '../markdown/formatting'
import {
  EDITOR_TOOLBAR_HOVER_COLOR_EVENT,
  getEditorToolbarHoverColorCssValue
} from '../utils/editorToolbarPreferences'
import Button from './Button'
import CatboxUploadPanel from './CatboxUploadPanel'
import EmojiPicker from './EmojiPicker'
import './FormattingToolbar.css'

type ToolbarIconAction = Exclude<MarkdownFormatAction, 'image-percent'>

const TOOLBAR_ITEMS: Array<{ action: ToolbarIconAction; label: string }> = [
  { action: 'bold', label: 'Bold' },
  { action: 'italic', label: 'Italic' },
  { action: 'underline', label: 'Underline' },
  { action: 'strikethrough', label: 'Strikethrough' },
  { action: 'spoiler', label: 'Spoiler' },
  { action: 'header', label: 'Header' },
  { action: 'link', label: 'Link' },
  { action: 'image', label: 'Image' },
  { action: 'youtube', label: 'YouTube' },
  { action: 'webm', label: 'WebM' },
  { action: 'ordered-list', label: 'Ordered List' },
  { action: 'unordered-list', label: 'Unordered List' },
  { action: 'center', label: 'Center' },
  { action: 'quote', label: 'Quote' },
  { action: 'code', label: 'Code' }
]

const ICONS: Record<ToolbarIconAction, ReactNode> = {
  bold: (
    <>
      <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7V5Z" />
      <path d="M7 12h7a3.5 3.5 0 0 1 0 7H7v-7Z" />
    </>
  ),
  italic: (
    <>
      <path d="M10 5h7M7 19h7M14 5l-4 14" />
    </>
  ),
  underline: (
    <>
      <path d="M7 5v6a5 5 0 0 0 10 0V5M5 20h14" />
    </>
  ),
  strikethrough: (
    <>
      <path d="M17 7c-.8-1.3-2.4-2-4.5-2C9.6 5 8 6.3 8 8.2c0 1.4.8 2.3 2.7 2.8" />
      <path d="M4 12h16" />
      <path d="M8 16.8c.8 1.3 2.4 2 4.5 2 2.9 0 4.5-1.3 4.5-3.2 0-1.2-.6-2-1.8-2.6" />
    </>
  ),
  header: (
    <>
      <path d="M7 5v14M17 5v14M7 12h10" />
    </>
  ),
  spoiler: (
    <>
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="m4 4 16 16" />
    </>
  ),
  link: (
    <>
      <path d="M10.5 13.5a4 4 0 0 1 0-5.7l2.1-2.1a4 4 0 0 1 5.7 5.7L17 12.6" />
      <path d="M13.5 10.5a4 4 0 0 1 0 5.7l-2.1 2.1a4 4 0 0 1-5.7-5.7L7 11.4" />
    </>
  ),
  image: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.4" />
      <path d="m5 17 4.5-4 3 2.5 2.5-2L20 17" />
    </>
  ),
  youtube: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="3" />
      <path d="m10 9 5 3-5 3V9Z" fill="currentColor" stroke="none" />
    </>
  ),
  webm: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3" />
    </>
  ),
  'ordered-list': (
    <>
      <path d="M10 6h11M10 12h11M10 18h11" />
      <path d="M4 6h1v4M4 10h2" />
      <path d="M6 18H4c0-1 0-2 2-2s2 1 2 2-1 2-2 2" />
    </>
  ),
  'unordered-list': (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="4" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="4" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  center: (
    <>
      <path d="M4 6h16M7 10h10M5 14h14M8 18h8" />
    </>
  ),
  quote: (
    <>
      <path d="M5 5v14" />
      <path d="M9 8h10M9 12h8M9 16h10" />
    </>
  ),
  code: (
    <>
      <path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" />
    </>
  )
}

function FormattingIcon({ action }: { action: ToolbarIconAction }): React.JSX.Element {
  return (
    <svg
      className="block-editor__format-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[action]}
    </svg>
  )
}

interface FormattingToolbarProps {
  disabled: boolean
  copyAllCopied: boolean
  onFormat: (action: MarkdownFormatAction) => void
  onInsertAtSelection: (text: string) => void
  onInsertEmoji: (emoji: string) => void
  onCopyAll: () => void
}

function FormattingToolbar({
  disabled,
  copyAllCopied,
  onFormat,
  onInsertAtSelection,
  onInsertEmoji,
  onCopyAll
}: FormattingToolbarProps): React.JSX.Element {
  const [hoverColor, setHoverColor] = useState(() => getEditorToolbarHoverColorCssValue())

  useEffect(() => {
    const updateHoverColor = (): void => {
      setHoverColor(getEditorToolbarHoverColorCssValue())
    }

    window.addEventListener(EDITOR_TOOLBAR_HOVER_COLOR_EVENT, updateHoverColor)
    window.addEventListener('storage', updateHoverColor)

    return () => {
      window.removeEventListener(EDITOR_TOOLBAR_HOVER_COLOR_EVENT, updateHoverColor)
      window.removeEventListener('storage', updateHoverColor)
    }
  }, [])

  const toolbarStyle = {
    '--anikit-editor-toolbar-hover': hoverColor
  } as CSSProperties

  return (
    <div
      className="block-editor__format-toolbar"
      role="toolbar"
      aria-label="Format body"
      style={toolbarStyle}
    >
      {TOOLBAR_ITEMS.map(({ action, label }) => (
        <Button
          key={action}
          variant="ghost"
          size="sm"
          className="block-editor__format-button"
          aria-label={label}
          title={label}
          onClick={() => onFormat(action)}
          disabled={disabled}
        >
          <FormattingIcon action={action} />
        </Button>
      ))}
      <Button
        variant="secondary"
        size="sm"
        className="block-editor__image-percent-button"
        title="Image %"
        onClick={() => onFormat('image-percent')}
        disabled={disabled}
      >
        Image %
      </Button>
      <EmojiPicker disabled={disabled} onInsert={onInsertEmoji} />
      <CatboxUploadPanel disabled={disabled} onInsert={onInsertAtSelection} />
      <Button
        variant="secondary"
        size="sm"
        className={`block-editor__copy-all${
          copyAllCopied ? ' block-editor__copy-all--copied' : ''
        }`}
        title="Copy All"
        onClick={onCopyAll}
        disabled={disabled}
      >
        {copyAllCopied ? (
          <>
            <svg
              className="block-editor__copy-all-icon"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M3.25 8.25 6.5 11.5 12.75 4.75"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Copied!
          </>
        ) : (
          'Copy All'
        )}
      </Button>
    </div>
  )
}

export default FormattingToolbar
