// Why the picture viewer could not show a picture, and what the person can do about it (Viewer.tsx).
// An <img> that fails says only that it failed, so the viewer asks the same address once more with
// fetch (no cache) and checks the answer. A lasting answer (gone, no access, not a picture) offers
// nothing to press, since pressing would only fail again; a passing one (the link dropped, Barkpark
// failing just now: our route's 502, a 5xx, 429, 408) offers Try again. Our route passes Barkpark's own
// 401 and 403 through as they are (routes/api/chat.$id.attachments.$aid.ts). There is no sign-in to send
// anyone to: BarkBot asks Barkpark with the host's own token (server/barkpark.ts), so a 401 is no access,
// like 403, as the text reader reads it too (TextFile.tsx).
// No imports: scripts/picture-failure.test.mjs loads this file in Node as it is.

export type PictureFailure = 'later' | 'denied' | 'gone' | 'unreadable'

/** What the stage says for each failure, and whether Try again is offered. */
export const FAILURE: Record<PictureFailure, {line: string; retry: boolean}> = {
  later: {line: 'This picture could not be loaded just now', retry: true},
  denied: {line: 'You no longer have access to this picture', retry: false},
  gone: {line: 'This picture is no longer there', retry: false},
  unreadable: {line: 'This picture cannot be shown', retry: false},
}

/** The failure a status means. A successful answer only falls through here if it cannot be drawn. */
export function failureOf(status: number | 'offline'): PictureFailure {
  if (status === 'offline') return 'later'
  if (status === 401 || status === 403) return 'denied'
  if (status === 404 || status === 410) return 'gone'
  if (status === 408 || status === 425 || status === 429 || status >= 500) return 'later'
  return 'unreadable'
}

/** The viewer's failure after a load of picture `of` failed, while `shown` is the picture on the stage.
 *  A failure for a picture no longer shown (a Try again that failed after a step to another) leaves the
 *  stage as it is; one for the shown picture starts its line, or keeps the one it has. */
export function failedAfter(was: {src: string; why: PictureFailure | null} | null, of: string, shown: string | null): {src: string; why: PictureFailure | null} | null {
  if (of !== shown) return was
  return was?.src === of ? was : {src: of, why: null}
}

/** A local picture (a blob: or data: address, a picture still in the composer) is not fetched again:
 *  its bytes are in the page, so a failure is the picture itself. */
const local = (src: string) => /^(blob|data):/i.test(src)

/** Asks `src` once more, bypassing the cache, and says why it failed. Never throws. */
export async function probe(src: string, get: typeof fetch = fetch): Promise<PictureFailure> {
  if (local(src)) return 'unreadable'
  try {
    const r = await get(src, {cache: 'no-store', credentials: 'same-origin'})
    // The link may already be back. Only blame the picture if these new bytes also fail to draw.
    if (r.ok && r.headers.get('content-type')?.startsWith('image/')) {
      const bytes = await r.blob() // a dropped transfer still goes to the outer catch
      try {
        const bitmap = await createImageBitmap(bytes)
        bitmap.close()
        return 'later'
      } catch {
        return 'unreadable'
      }
    }
    // For an error or a different kind of file the status is enough.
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

const lost = new Map<string, Set<(as: string) => void>>()

/** A picture of the page's own that could not be loaded (a tile, Cards.tsx) waits here for `src`: `show` is given the address it has come
 *  by. Nobody asks for it meanwhile. Call the returned function to wait no more. */
export function whenBack(src: string, show: (as: string) => void): () => void {
  const all = lost.get(src) ?? new Set<(as: string) => void>()
  lost.set(src, all.add(show))
  return () => {
    all.delete(show)
    if (!all.size && lost.get(src) === all) lost.delete(src)
  }
}

/** The viewer has loaded the picture `src`, by the address `as` (the same, or Try again's). */
export function cameBack(src: string, as: string) {
  for (const show of [...(lost.get(src) ?? [])]) show(as)
}

/** The text a polite status says for a failure. A live region says nothing when its text does not
 *  change, so the same line said again for a new failure gets a no-break space added or taken off. */
export function sayAgain(was: string, line: string): string {
  return was.replace(/ $/, '') === line ? (was.endsWith(' ') ? line : `${line} `) : line
}
