import { Agent, setGlobalDispatcher } from 'undici'

/**
 * Node's built-in fetch has hidden headers/body timeouts. AI Gateway
 * completions can run for several minutes, so raise both to 30 minutes before
 * any fetch call is made in the main process.
 */
export const LONG_FETCH_TIMEOUT_MS = 1_800_000

setGlobalDispatcher(
  new Agent({
    headersTimeout: LONG_FETCH_TIMEOUT_MS,
    bodyTimeout: LONG_FETCH_TIMEOUT_MS
  })
)
