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

export function formatMonthHeading(isoDate: string): string {
  const timestamp = parseBlockTimestamp(isoDate)

  return timestamp === null ? UNKNOWN_DATE_LABEL : MONTH_HEADING_FORMATTER.format(timestamp)
}

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function groupBlocksByMonth(blocks: ContentBlock[]): BlockMonthGroup[] {
  const sortedBlocks = blocks
    .map((block, index) => ({
      block,
      index,
      timestamp: parseBlockTimestamp(block.createdAt)
    }))
    .sort((first, second) => {
      if (first.timestamp === null && second.timestamp === null) return first.index - second.index
      if (first.timestamp === null) return 1
      if (second.timestamp === null) return -1

      return second.timestamp - first.timestamp || first.index - second.index
    })
  const groups = new Map<string, BlockMonthGroup>()

  for (const { block, timestamp } of sortedBlocks) {
    const date = timestamp === null ? null : new Date(timestamp)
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
