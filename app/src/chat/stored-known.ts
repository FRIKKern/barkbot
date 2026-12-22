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
//
// A message you send waits for them too (routes/index.tsx `waiting`), and on every open of the stream: a drop leaves rows
// to come. For it they are in once none has come for PAUSE_MS (QUIET_MS for the first of a stream that sends them all from the start), and
// MOST_MS after the stream opened whatever comes; a conversation your own message began has none.
export type StoredWord = 'waiting' | 'known' | 'failed'
export const QUIET_MS = 1000
export const PAUSE_MS = 300
export const MOST_MS = 3000

/** `say` hears each new word; `undrawn` tells whether rows heard are still to be drawn; `now` is a clock in ms;
 *  `allIn` hears whether a message may go. */
export function storedRows(say: (word: StoredWord) => void, undrawn: () => boolean, id: string | null, now = () => performance.now(), allIn: (yes: boolean) => void = () => {}) {
  // A bot with no conversation has nothing to wait for, and its first message's conversation nothing stored before it.
  let word: StoredWord = id === null ? 'known' : 'waiting'
  let open = false
  let last = 0 // when the stream opened, or its last row came
  let quiet = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let none = id === null // nothing was stored before this page's own first message
  let some = false // a row has come, on this stream or one it goes on from
  let began = 0 // when the stream opened
  let may = false
  let rest: ReturnType<typeof setTimeout> | undefined
  const go = (yes: boolean) => {
    if (may !== yes) allIn((may = yes))
  }
  const pause = () => {
    clearTimeout(rest)
    const left = none ? 0 : Math.min(last + (some ? PAUSE_MS : QUIET_MS), began + MOST_MS) - now()
    if (left > 0) rest = setTimeout(pause, left)
    else go(true)
  }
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
    clearTimeout(rest)
    go(false)
    if (open) none = false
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
    last = now()
    if (!open || word !== 'waiting') return
    quiet = false
    timer ??= setTimeout(ring, QUIET_MS)
  }
  return {
    /** The conversation that is open now. */
    of: (next: string | null) => {
      if (next === id) return
      stop()
      put(next === null || id === null ? 'known' : 'waiting')
      none = id === null
      some = false
      id = next
    },
    /** A stream that gave up is tried again. */
    trying: () => word === 'failed' && put('waiting'),
    /** A new stream is made: it sends every row anew. */
    anew: () => void (some = false),
    opened: () => {
      if (word === 'failed') put('waiting')
      open = true
      heard()
      began = last
      pause()
    },
    /** A stored row came on this stream. */
    heard: () => {
      heard()
      if (some) return
      some = true
      if (open && !may) pause()
    },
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
