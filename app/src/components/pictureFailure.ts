// Why the picture viewer could not show a picture, and what the person can do about it (Viewer.tsx).
// An <img> that fails says only that it failed, so the viewer asks the same address once more with
// fetch (no cache) and reads the status. A lasting answer (gone, no access, not a picture) offers
// nothing to press, since pressing would only fail again; a passing one (the link dropped, Barkpark
// failing just now: our route's 502, a 5xx, 429, 408) offers Try again; 401 asks to sign in again.
// No imports: scripts/picture-failure.test.mjs loads this file in Node as it is.

export type PictureFailure = 'later' | 'signin' | 'denied' | 'gone' | 'unreadable'

/** What the stage says for each failure, and whether Try again is offered. */
export const FAILURE: Record<PictureFailure, {line: string; retry: boolean}> = {
  later: {line: 'This picture could not be loaded just now', retry: true},
  signin: {line: 'Your sign-in has ended. Sign in again to see this picture', retry: true},
  denied: {line: 'You no longer have access to this picture', retry: false},
  gone: {line: 'This picture is no longer there', retry: false},
  unreadable: {line: 'This picture cannot be shown', retry: false},
}

/** The failure a status means; 'offline' is a fetch that got no answer at all. A 2xx means the bytes
 *  came but the browser could not draw them: that is the picture itself, and lasts. */
export function failureOf(status: number | 'offline'): PictureFailure {
  if (status === 'offline') return 'later'
  if (status === 401) return 'signin'
  if (status === 403) return 'denied'
  if (status === 404 || status === 410) return 'gone'
  if (status === 408 || status === 425 || status === 429 || status >= 500) return 'later'
  return 'unreadable'
}

/** A local picture (a blob: or data: address, a picture still in the composer) is not fetched again:
 *  its bytes are in the page, so a failure is the picture itself. */
const local = (src: string) => /^(blob|data):/i.test(src)

/** Asks `src` once more, bypassing the cache, and says why it failed. Never throws. */
export async function probe(src: string, get: typeof fetch = fetch): Promise<PictureFailure> {
  if (local(src)) return 'unreadable'
  try {
    const r = await get(src, {cache: 'no-store', credentials: 'same-origin'})
    // Only the status is wanted: let the body go.
    void r.body?.cancel().catch(() => {})
    return failureOf(r.status)
  } catch {
    return 'later'
  }
}

/** The address Try again loads: `src` with a `retry` number, so neither the browser's image cache nor
 *  an error page it kept can answer it. The route reads only `name`, so the number changes nothing else. */
export function retryUrl(src: string, n: number): string {
  if (local(src)) return src
  const hash = src.indexOf('#')
  const [head, tail] = hash < 0 ? [src, ''] : [src.slice(0, hash), src.slice(hash)]
  const kept = head.replace(/([?&])retry=\d+(&|$)/, (_, a: string, b: string) => (b ? a : '')).replace(/[?&]$/, '')
  return `${kept}${kept.includes('?') ? '&' : '?'}retry=${n}${tail}`
}

/** The text a polite status says for a failure. A live region says nothing when its text does not
 *  change, so the same line said again for a new failure gets a no-break space added or taken off. */
export function sayAgain(was: string, line: string): string {
  return was.replace(/ $/, '') === line ? (was.endsWith(' ') ? line : `${line} `) : line
}
