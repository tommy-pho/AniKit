function copyTextUsingTextarea(value: string): boolean {
  const textarea = document.createElement('textarea')
  const focusedElement = document.activeElement

  textarea.value = value
  textarea.readOnly = true
  textarea.tabIndex = -1
  textarea.setAttribute('aria-hidden', 'true')
  Object.assign(textarea.style, {
    position: 'fixed',
    top: '0',
    left: '-9999px',
    width: '1px',
    height: '1px',
    padding: '0',
    border: '0',
    opacity: '0',
    pointerEvents: 'none'
  })
  document.body.appendChild(textarea)

  try {
    textarea.focus({ preventScroll: true })
    textarea.select()
    textarea.setSelectionRange(0, textarea.value.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()

    if (focusedElement instanceof HTMLElement && focusedElement.isConnected) {
      focusedElement.focus({ preventScroll: true })
    }
  }
}

/**
 * Copies text with the async Clipboard API when available. If that API is
 * unavailable or rejects, a temporary textarea and execCommand provide a
 * user-gesture-compatible fallback. The original value is passed through
 * unchanged, including whitespace and line breaks.
 */
export async function copyTextToClipboard(value: string): Promise<void> {
  const clipboard = navigator.clipboard

  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(value)
      return
    } catch (clipboardError) {
      if (copyTextUsingTextarea(value)) return
      throw clipboardError
    }
  }

  if (!copyTextUsingTextarea(value)) {
    throw new Error('Clipboard access is unavailable.')
  }
}
