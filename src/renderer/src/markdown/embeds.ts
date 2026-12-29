const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const YOUTUBE_WATCH_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const YOUTUBE_SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be'])
const YOUTUBE_EMBED_HOSTS = new Set(['www.youtube.com', 'www.youtube-nocookie.com'])
const YOUTUBE_EMBED_PATH = /^\/embed\/([A-Za-z0-9_-]{11})$/

function hasUnsafeUrlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)

    if (code <= 0x20 || code === 0x7f) return true
  }

  return false
}

function parseHttpUrl(raw: string): URL | null {
  const value = raw.trim()

  if (value === '' || hasUnsafeUrlCharacters(value)) return null

  try {
    const url = new URL(value)

    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.hostname === '') {
      return null
    }

    return url
  } catch {
    return null
  }
}

/**
 * Converts only YouTube watch URLs and youtu.be links to the privacy-enhanced
 * embed URL. Shorts, embeds, playlists, and arbitrary URLs are rejected.
 */
export function getYouTubeEmbedUrl(raw: string): string | null {
  const url = parseHttpUrl(raw)

  if (url === null) return null

  const host = url.hostname.toLowerCase()
  let videoId: string | null = null

  if (YOUTUBE_SHORT_HOSTS.has(host)) {
    const segments = url.pathname.split('/').filter(Boolean)

    if (segments.length === 1) videoId = segments[0]
  } else if (YOUTUBE_WATCH_HOSTS.has(host) && url.pathname === '/watch') {
    videoId = url.searchParams.get('v')
  }

  if (videoId === null || !YOUTUBE_VIDEO_ID.test(videoId)) return null

  return `https://www.youtube-nocookie.com/embed/${videoId}`
}

export function getWebmEmbedUrl(raw: string): string | null {
  return parseHttpUrl(raw) === null ? null : raw.trim()
}

export function isAllowedYouTubeEmbedUrl(raw: string): boolean {
  const url = parseHttpUrl(raw)

  if (
    url === null ||
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    url.search !== '' ||
    url.hash !== ''
  ) {
    return false
  }

  return (
    YOUTUBE_EMBED_HOSTS.has(url.hostname.toLowerCase()) && YOUTUBE_EMBED_PATH.test(url.pathname)
  )
}

export function isAllowedWebmEmbedUrl(raw: string): boolean {
  return parseHttpUrl(raw) !== null
}
