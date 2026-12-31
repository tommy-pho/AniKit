import type { LyricsTranslateInput } from '../renderer/src/types/lyricsGateway'
import { parseLyricsStanzas } from '../renderer/src/utils/lyrics'

export const LYRICS_SPLIT_LINE_THRESHOLD = 60

function formatGatewayChunk(stanzas: ReturnType<typeof parseLyricsStanzas>): string {
  return stanzas.map((stanza) => [...stanza.labels, ...stanza.lines].join('\n')).join('\n\n')
}

/**
 * Long songs are translated as two requests. Splits happen only at stanza
 * boundaries so each returned block still maps by index to the original
 * stanzas. A single stanza above the threshold stays in one request.
 */
export function splitLyricsForGateway(input: LyricsTranslateInput): LyricsTranslateInput[] {
  const stanzas = parseLyricsStanzas(input.source)
  const lineCount = stanzas.reduce((total, stanza) => total + stanza.lines.length, 0)

  if (lineCount <= LYRICS_SPLIT_LINE_THRESHOLD || stanzas.length < 2) return [input]

  let runningLines = 0
  let bestSplitAt = 1
  let bestDistance = Number.POSITIVE_INFINITY

  for (let splitAt = 1; splitAt < stanzas.length; splitAt += 1) {
    runningLines += stanzas[splitAt - 1].lines.length
    const distance = Math.abs(runningLines * 2 - lineCount)
    if (distance < bestDistance) {
      bestDistance = distance
      bestSplitAt = splitAt
    }
  }

  const firstHalf = stanzas.slice(0, bestSplitAt)
  const secondHalf = stanzas.slice(bestSplitAt)
  if (firstHalf.length === 0 || secondHalf.length === 0) return [input]

  return [
    { ...input, source: formatGatewayChunk(firstHalf) },
    { ...input, source: formatGatewayChunk(secondHalf) }
  ]
}
