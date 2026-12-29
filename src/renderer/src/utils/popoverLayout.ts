export interface PopoverRect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface PopoverLayout {
  horizontalAlign: 'left' | 'right'
  verticalAlign: 'above' | 'below'
  left: number
  top: number | null
  bottom: number | null
  width: number
  maxHeight: number
}

interface PopoverLayoutOptions {
  trigger: PopoverRect
  editor: PopoverRect
  viewportWidth: number
  viewportHeight: number
  maxWidth: number
  maxHeight: number
  edgeGap: number
  triggerGap: number
}

/**
 * Centers a fixed popover inside the visible editor area. The fixed placement
 * keeps it out of the toolbar's horizontal scroll container.
 */
export function computePopoverLayout({
  trigger,
  editor,
  viewportWidth,
  viewportHeight,
  maxWidth,
  maxHeight,
  edgeGap,
  triggerGap
}: PopoverLayoutOptions): PopoverLayout {
  const leftBoundary = Math.max(editor.left, 0) + edgeGap
  const rightBoundary = Math.min(editor.right, viewportWidth) - edgeGap
  const topBoundary = Math.max(editor.top, 0) + edgeGap
  const bottomBoundary = Math.min(editor.bottom, viewportHeight) - edgeGap
  const width = Math.min(maxWidth, Math.max(0, rightBoundary - leftBoundary))
  const fitsOnLeft = trigger.left + width <= rightBoundary
  const fitsOnRight = trigger.right - width >= leftBoundary
  const triggerCenter = trigger.left + trigger.width / 2
  const editorCenter = editor.left + editor.width / 2
  let horizontalAlign: 'left' | 'right'

  if (fitsOnLeft && fitsOnRight) {
    horizontalAlign = triggerCenter > editorCenter ? 'right' : 'left'
  } else if (fitsOnRight) {
    horizontalAlign = 'right'
  } else {
    horizontalAlign = 'left'
  }

  const preferredLeft = horizontalAlign === 'right' ? trigger.right - width : trigger.left
  const left = Math.min(
    Math.max(preferredLeft, leftBoundary),
    Math.max(leftBoundary, rightBoundary - width)
  )
  const clampedTriggerTop = Math.min(Math.max(trigger.top, topBoundary), bottomBoundary)
  const clampedTriggerBottom = Math.min(Math.max(trigger.bottom, topBoundary), bottomBoundary)
  const spaceBelow = Math.max(0, bottomBoundary - clampedTriggerBottom - triggerGap)
  const spaceAbove = Math.max(0, clampedTriggerTop - topBoundary - triggerGap)
  const verticalAlign = spaceBelow >= spaceAbove ? 'below' : 'above'
  const availableHeight = Math.min(
    verticalAlign === 'below' ? spaceBelow : spaceAbove,
    bottomBoundary - topBoundary
  )
  const boundedMaxHeight = Math.min(maxHeight, Math.max(0, Math.floor(availableHeight)))
  const top =
    verticalAlign === 'below'
      ? Math.min(
          Math.max(trigger.bottom + triggerGap, topBoundary),
          Math.max(topBoundary, bottomBoundary - boundedMaxHeight)
        )
      : null
  const bottom =
    verticalAlign === 'above'
      ? viewportHeight -
        Math.min(Math.max(trigger.top - triggerGap, topBoundary + boundedMaxHeight), bottomBoundary)
      : null

  return {
    horizontalAlign,
    verticalAlign,
    left,
    top,
    bottom,
    width,
    maxHeight: boundedMaxHeight
  }
}
