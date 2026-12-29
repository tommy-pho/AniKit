import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties
} from 'react'
import { toLocalDateInputValue } from '../utils/blockDates'
import { computePopoverLayout, type PopoverLayout, type PopoverRect } from '../utils/popoverLayout'
import Button from './Button'
import './DatePicker.css'

const MAX_POPOVER_WIDTH = 312
const MAX_POPOVER_HEIGHT = 420
const POPOVER_EDGE_GAP = 12
const POPOVER_TRIGGER_GAP = 8
const FALLBACK_LAYOUT: PopoverLayout = {
  horizontalAlign: 'left',
  verticalAlign: 'below',
  left: 0,
  top: 0,
  bottom: null,
  width: MAX_POPOVER_WIDTH,
  maxHeight: MAX_POPOVER_HEIGHT
}
const DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric'
})
const MONTH_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric'
})
const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric'
})
const WEEKDAY_FORMATTER = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const WEEKDAY_LABELS = Array.from({ length: 7 }, (_, index) =>
  WEEKDAY_FORMATTER.format(new Date(2023, 0, 1 + index))
)

interface DatePickerProps {
  id?: string
  label?: string
  value: string
  onChange: (value: string) => void
  describedBy?: string
  disabled?: boolean
}

function parseDateValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (!match) return null

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))

  return toLocalDateInputValue(date) === value ? date : null
}

function getMonthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function getCalendarDays(viewMonth: Date): Date[] {
  const first = getMonthStart(viewMonth)
  const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay())

  return Array.from(
    { length: 42 },
    (_, index) =>
      new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index)
  )
}

function hostRect(root: HTMLElement): PopoverRect {
  const host = root.closest<HTMLElement>('.block-editor') ?? root.closest<HTMLElement>('.main')

  if (host) return host.getBoundingClientRect()

  return {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
    width: window.innerWidth,
    height: window.innerHeight
  }
}

function DatePicker({
  id,
  label = 'Date',
  value,
  onChange,
  describedBy,
  disabled = false
}: DatePickerProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => getMonthStart(new Date()))
  const [layout, setLayout] = useState<PopoverLayout>(FALLBACK_LAYOUT)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const popoverId = useId()
  const selectedDate = parseDateValue(value)
  const todayValue = toLocalDateInputValue(new Date())
  const displayText =
    selectedDate === null ? 'Choose a date' : DISPLAY_DATE_FORMATTER.format(selectedDate)

  const closePopover = useCallback((): void => {
    setIsOpen(false)
    triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!isOpen) return

    const handleOutsideMouseDown = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return

      closePopover()
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return

      event.preventDefault()
      event.stopPropagation()
      closePopover()
    }

    document.addEventListener('mousedown', handleOutsideMouseDown, true)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [closePopover, isOpen])

  useEffect(() => {
    if (!isOpen) return

    const popover = popoverRef.current
    const selected = popover?.querySelector<HTMLButtonElement>(
      '.date-picker__day[aria-pressed="true"]'
    )
    const today = popover?.querySelector<HTMLButtonElement>(
      '.date-picker__day[aria-current="date"]'
    )
    const firstDay = popover?.querySelector<HTMLButtonElement>(
      '.date-picker__day:not(.date-picker__day--outside)'
    )

    ;(selected ?? today ?? firstDay)?.focus({ preventScroll: true })
  }, [isOpen])

  useLayoutEffect(() => {
    if (!isOpen) return

    const root = rootRef.current
    const trigger = triggerRef.current

    if (!root || !trigger) return

    const updateLayout = (): void => {
      setLayout(
        computePopoverLayout({
          trigger: trigger.getBoundingClientRect(),
          editor: hostRect(root),
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          maxWidth: MAX_POPOVER_WIDTH,
          maxHeight: MAX_POPOVER_HEIGHT,
          edgeGap: POPOVER_EDGE_GAP,
          triggerGap: POPOVER_TRIGGER_GAP
        })
      )
    }

    const host = root.closest<HTMLElement>('.block-editor') ?? root.closest<HTMLElement>('.main')
    const resizeObserver = new ResizeObserver(updateLayout)

    updateLayout()
    resizeObserver.observe(host ?? root)
    window.addEventListener('resize', updateLayout)
    window.addEventListener('scroll', updateLayout, { passive: true })

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateLayout)
      window.removeEventListener('scroll', updateLayout)
    }
  }, [isOpen])

  const openPopover = (): void => {
    const initialMonth = selectedDate ?? new Date()

    setViewMonth(getMonthStart(initialMonth))
    setIsOpen(true)
  }

  const handleTrigger = (): void => {
    if (isOpen) {
      closePopover()
      return
    }

    openPopover()
  }

  const chooseDate = (date: Date): void => {
    onChange(toLocalDateInputValue(date))
    closePopover()
  }

  const handleClear = (): void => {
    onChange('')
    closePopover()
  }

  const calendarDays = getCalendarDays(viewMonth)
  const monthLabel = MONTH_FORMATTER.format(viewMonth)

  return (
    <div ref={rootRef} className="date-picker">
      <Button
        ref={triggerRef}
        id={id}
        variant="secondary"
        size="md"
        type="button"
        className="date-picker__trigger"
        aria-label={`${label}: ${selectedDate === null ? 'not set' : displayText}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={handleTrigger}
      >
        <span
          className={`date-picker__value${selectedDate === null ? ' date-picker__value--empty' : ''}`}
        >
          {displayText}
        </span>
        <svg
          className="date-picker__icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      </Button>

      {isOpen && (
        <div
          ref={popoverRef}
          id={popoverId}
          className="date-picker__popover"
          role="dialog"
          aria-label={`Choose ${label.toLowerCase()}`}
          style={
            {
              left: `${layout.left}px`,
              top: layout.top === null ? 'auto' : `${layout.top}px`,
              bottom: layout.bottom === null ? 'auto' : `${layout.bottom}px`,
              width: `${layout.width}px`,
              maxHeight: `${layout.maxHeight}px`
            } as CSSProperties
          }
        >
          <div className="date-picker__header">
            <Button
              variant="ghost"
              size="sm"
              className="date-picker__nav"
              aria-label="Previous month"
              onClick={() =>
                setViewMonth(
                  (current) => new Date(current.getFullYear(), current.getMonth() - 1, 1)
                )
              }
            >
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="m10 3.5-4.5 4.5L10 12.5" />
              </svg>
            </Button>
            <strong className="date-picker__month" aria-live="polite">
              {monthLabel}
            </strong>
            <Button
              variant="ghost"
              size="sm"
              className="date-picker__nav"
              aria-label="Next month"
              onClick={() =>
                setViewMonth(
                  (current) => new Date(current.getFullYear(), current.getMonth() + 1, 1)
                )
              }
            >
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="m6 3.5 4.5 4.5L6 12.5" />
              </svg>
            </Button>
          </div>

          <div className="date-picker__weekdays" aria-hidden="true">
            {WEEKDAY_LABELS.map((weekday) => (
              <span key={weekday}>{weekday}</span>
            ))}
          </div>

          <div className="date-picker__grid" role="group" aria-label={`${monthLabel} calendar`}>
            {calendarDays.map((date) => {
              const dateValue = toLocalDateInputValue(date)
              const isSelected = dateValue === value
              const isToday = dateValue === todayValue
              const isOutside = date.getMonth() !== viewMonth.getMonth()

              return (
                <button
                  key={dateValue}
                  type="button"
                  className={`date-picker__day${isOutside ? ' date-picker__day--outside' : ''}${
                    isSelected ? ' date-picker__day--selected' : ''
                  }${isToday ? ' date-picker__day--today' : ''}`}
                  aria-label={DAY_LABEL_FORMATTER.format(date)}
                  aria-pressed={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => chooseDate(date)}
                >
                  {date.getDate()}
                </button>
              )
            })}
          </div>

          <div className="date-picker__footer">
            <Button variant="secondary" size="sm" onClick={() => chooseDate(new Date())}>
              Today
            </Button>
            <Button variant="ghost" size="sm" onClick={handleClear}>
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default DatePicker
