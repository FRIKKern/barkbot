// Whether the page may say that a conversation holds nothing (the Library's empty words, Details.tsx). Barkpark sends its
// stored rows as the stream opens, and no mark at their end. One word for the open conversation:
//
//   waiting ─► known   its stream is open, every row heard is drawn, and no row has come for a second. Once, for good: no
//                      drop, replay or new answer takes it back while the conversation is open.
//   waiting ─► failed  the stream gave up. Nothing is said here of what was never read; the conversation's line says it.
//   failed  ─► waiting the stream is tried again (Listen again, or the browser back online).
//
// The clock runs only while the stream is open, and is the only thing it waits for, so with an open stream it always ends. A pause of more than a second among the
// rows is taken for their end: the empty words may then show for a moment, until the row with the file comes.
export type StoredWord = 'waiting' | 'known' | 'failed'
export const QUIET_MS = 1000

/** `say` hears each new word; `undrawn` tells whether rows heard are still to be drawn; `now` is a clock in ms. */
export function storedRows(say: (word: StoredWord) => void, undrawn: () => boolean, id: string | null, now = () => performance.now()) {
  // Only a conversation just made for this first message is known to start empty.
  let word: StoredWord = id === null ? 'known' : 'waiting'
  const first = (next: string | null, existing = false): StoredWord | undefined => {
    if (next === id) return
    return next === null || (id === null && !existing) ? 'known' : 'waiting'
  }
  let open = false
  let last = 0 // when the stream opened, or its last row came
  let quiet = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const put = (next: StoredWord) => {
    if (word === next) return
    word = next
    say(next)
  }
  const settle = () => {
    if (word === 'waiting' && quiet && !undrawn()) put('known')
  }
  const stop = () => {
    clearTimeout(timer)
    timer = undefined
    open = quiet = false
  }
  // One clock: when it rings early, rows came meanwhile, and it is set for what is left.
  const ring = () => {
    const left = last + QUIET_MS - now()
    timer = left > 0 ? setTimeout(ring, left) : undefined
    quiet = !timer
    settle()
  }
  const heard = () => {
    if (!open || word !== 'waiting') return
    last = now()
    quiet = false
    timer ??= setTimeout(ring, QUIET_MS)
  }
  return {
    first,
    /** The conversation that is open now. */
    of: (next: string | null, existing = false) => {
      const start = first(next, existing)
      if (!start) return
      stop()
      put(start)
      id = next
    },
    /** A stream that gave up is tried again. */
    trying: () => word === 'failed' && put('waiting'),
    opened: () => {
      if (word === 'failed') put('waiting')
      open = true
      heard()
    },
    /** A stored row came on this stream. */
    heard,
    /** Rows were drawn. */
    drawn: settle,
    /** The stream dropped, or is left: what has come is not known to be all. */
    dropped: stop,
    gaveUp: () => {
      stop()
      if (word === 'waiting') put('failed')
    },
  }
}
