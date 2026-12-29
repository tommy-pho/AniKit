import type { ContentBlock } from '../types/block'

const UNKNOWN_DATE_LABEL = 'Unknown date'
const RELATIVE_DATE_FORMATTER = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const CARD_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric'
})
const MONTH_HEADING_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric'
})

const DATE_DIVISIONS: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
  { amount: 60, unit: 'second' },
  { amount: 60, unit: 'minute' },
  { amount: 24, unit: 'hour' },
  { amount: 7, unit: 'day' },
  { amount: 4.34524, unit: 'week' },
  { amount: 12, unit: 'month' },
  { amount: Number.POSITIVE_INFINITY, unit: 'year' }
]

export interface BlockMonthGroup {
  key: string
  heading: string
  blocks: ContentBlock[]
}

function parseBlockTimestamp(isoDate: string): number | null {
  const timestamp = Date.parse(isoDate)

  return Number.isNaN(timestamp) ? null : timestamp
}

function parseIsoDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(0)

  date.setHours(0, 0, 0, 0)
  date.setFullYear(year, month - 1, day)

  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null
}

function toLocalDayKey(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function formatRelativeDate(isoDate: string, now = Date.now()): string {
  const timestamp = parseBlockTimestamp(isoDate)

  if (timestamp === null) return UNKNOWN_DATE_LABEL

  let duration = (timestamp - now) / 1000

  for (const division of DATE_DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return RELATIVE_DATE_FORMATTER.format(Math.round(duration), division.unit)
    }

    duration /= division.amount
  }

  return RELATIVE_DATE_FORMATTER.format(Math.round(duration), 'year')
}

export function formatBlockDate(isoDate: string): string {
  const timestamp = parseBlockTimestamp(isoDate)

  return timestamp === null ? UNKNOWN_DATE_LABEL : CARD_DATE_FORMATTER.format(timestamp)
}

export function getBlockDisplayDate(
  block: Pick<ContentBlock, 'createdAt' | 'createdDate'>
): Date | null {
  if (block.createdDate !== undefined) {
    const override = parseIsoDateOnly(block.createdDate)

    if (override !== null) return override
  }

  const timestamp = parseBlockTimestamp(block.createdAt)

  return timestamp === null ? null : new Date(timestamp)
}

export function getBlockDisplayDateTime(
  block: Pick<ContentBlock, 'createdAt' | 'createdDate'>
): string {
  return block.createdDate !== undefined && parseIsoDateOnly(block.createdDate) !== null
    ? block.createdDate
    : block.createdAt
}

export function formatBlockDisplayDate(
  block: Pick<ContentBlock, 'createdAt' | 'createdDate'>
): string {
  const date = getBlockDisplayDate(block)

  return date === null ? UNKNOWN_DATE_LABEL : CARD_DATE_FORMATTER.format(date)
}

export function toLocalDateInputValue(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value

  if (Number.isNaN(date.getTime())) return ''

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

export function getBlockCreatedDateInputValue(
  block: Pick<ContentBlock, 'createdAt' | 'createdDate'> | null
): string {
  if (block === null) return toLocalDateInputValue(new Date())

  if (block.createdDate !== undefined && parseIsoDateOnly(block.createdDate) !== null) {
    return block.createdDate
  }

  return toLocalDateInputValue(block.createdAt)
}

export function formatMonthHeading(isoDate: string): string {
  const timestamp = parseBlockTimestamp(isoDate)

  return timestamp === null ? UNKNOWN_DATE_LABEL : MONTH_HEADING_FORMATTER.format(timestamp)
}

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function compareCreatedAtDescending(first: number | null, second: number | null): number {
  if (first === null && second === null) return 0
  if (first === null) return 1
  if (second === null) return -1

  return second - first
}

export function groupBlocksByMonth(blocks: ContentBlock[]): BlockMonthGroup[] {
  const sortedBlocks = blocks
    .map((block, index) => {
      const date = getBlockDisplayDate(block)

      return {
        block,
        index,
        date,
        dayKey: date === null ? null : toLocalDayKey(date),
        createdAtTimestamp: parseBlockTimestamp(block.createdAt)
      }
    })
    .sort((first, second) => {
      if (first.dayKey === null || second.dayKey === null) {
        if (first.dayKey !== second.dayKey) return first.dayKey === null ? 1 : -1

        return (
          compareCreatedAtDescending(first.createdAtTimestamp, second.createdAtTimestamp) ||
          first.index - second.index
        )
      }

      return (
        second.dayKey - first.dayKey ||
        compareCreatedAtDescending(first.createdAtTimestamp, second.createdAtTimestamp) ||
        first.index - second.index
      )
    })
  const groups = new Map<string, BlockMonthGroup>()

  for (const { block, date } of sortedBlocks) {
    const key = date === null ? 'unknown' : getMonthKey(date)
    let group = groups.get(key)

    if (!group) {
      group = {
        key,
        heading: date === null ? UNKNOWN_DATE_LABEL : MONTH_HEADING_FORMATTER.format(date),
        blocks: []
      }
      groups.set(key, group)
    }

    group.blocks.push(block)
  }

  return [...groups.values()]
}
