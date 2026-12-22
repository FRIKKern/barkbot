// Whether a conversation's stored rows are all here and drawn, so the page may say it holds nothing (the Library's empty
// line, Details.tsx). Barkpark sends no mark at their end. One word for each conversation:
//
//   waiting ─► known    the newest row stored when it was opened has been heard and drawn, and the stream has been quiet
//                       for 250 ms; or, where that row could not be read (null), quiet alone. Once, for good: a drop, a
//                       replay or a new answer never takes it back while the conversation is open.
//   waiting ─► failed   the stream gave up. Nothing is said of what was never read; the conversation's own line says it.
//   failed  ─► waiting  Listen again, or the browser back online.
export type StoredWord = 'waiting' | 'known' | 'failed'
export const QUIET_MS = 250

export function storedRows(say: (word: StoredWord) => void, start: StoredWord = 'waiting') {
  let word = start
  let newest: number | null | undefined // the newest stored row at opening: undefined until read, null: not to be read
  let top = 0 // the highest row heard
  let quiet = false
  let undrawn = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const put = (next: StoredWord) => {
    if (word === 'known' || word === next) return
    word = next
    say(next)
  }
  const settle = () => {
    if (word === 'waiting' && quiet && !undrawn && newest !== undefined && (newest === null || top >= newest)) put('known')
  }
  const stop = () => {
    clearTimeout(timer)
    quiet = false
  }
  const hush = () => {
    stop()
    if (word === 'waiting') timer = setTimeout(() => ((quiet = true), settle()), QUIET_MS)
  }
  return {
    /** The stream opened. */
    opened: () => (put('waiting'), hush()),
    /** A stored row came. */
    heard: (seq: number) => ((top = Math.max(top, seq)), hush()),
    /** Rows heard are still to be drawn, or none is. */
    left: (some: boolean) => ((undrawn = some), settle()),
    /** The newest stored row as the page read it; the first answer stands, as it is the one at opening. */
    newest: (seq: number | null | undefined) => {
      if (newest === undefined) newest = seq
      settle()
    },
    /** The stream dropped, and will be opened again. */
    dropped: stop,
    gaveUp: () => (stop(), put('failed')),
    again: () => put('waiting'),
    /** Another conversation. */
    reset: () => {
      stop()
      newest = undefined
      top = 0
      undrawn = false
      if (word === 'waiting') return
      word = 'waiting'
      say(word)
    },
  }
}
