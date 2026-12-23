// Show in conversation (a Library item's second button, Details.tsx): the item's message, by its
// bubble key, goes to the transcript as a window event; Transcript.tsx finds the row of that key
// (data-key), lets go of the end, and hands it to showRow. The row is scrolled to the middle of the
// transcript, takes the focus (so a screen reader reads it) and is outlined for about 1.5 s
// (data-revealed, styles/details.css). With reduced motion: no smooth scroll and no outline.
import {standOn} from './oneMessage'

const EVENT = 'barkbot:reveal'
const MARK_MS = 1500

/** Ask the open transcript to show the message whose bubble key this is. */
export const reveal = (key: string) => window.dispatchEvent(new CustomEvent<string>(EVENT, {detail: key}))

/** Hear reveal(); the returned function stops hearing it. */
export function onReveal(fn: (key: string) => void): () => void {
  const heard = (e: Event) => fn((e as CustomEvent<string>).detail)
  window.addEventListener(EVENT, heard)
  return () => window.removeEventListener(EVENT, heard)
}

const MATCH = 'barkbot:match'

/** Find has shown a match (FindBar.tsx). `moved`: the conversation was scrolled to it; else it was in sight already. True when that
 *  stopped a jump on its way: the match may then be out of sight after all (centerInTranscript's `late`). */
export const matchShown = (moved: boolean): boolean => !window.dispatchEvent(new CustomEvent<boolean>(MATCH, {detail: moved, cancelable: true}))

/** Hear matchShown(), and answer whether a jump was stopped; the returned function stops hearing it. */
export function onMatch(fn: (moved: boolean) => boolean): () => void {
  const heard = (e: Event) => void (fn((e as CustomEvent<boolean>).detail) && e.preventDefault())
  window.addEventListener(MATCH, heard)
  return () => window.removeEventListener(MATCH, heard)
}

const marks = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()
const centering = new WeakMap<HTMLElement, () => void>()
const scrollKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']

export const cancelCentering = (box: HTMLElement) => centering.get(box)?.()

/** Whether a match stands in sight as far as the page knows, with room for the bar over it and the composer under it. */
export function inSight(box: HTMLElement, target: HTMLElement | Range) {
  const r = target.getBoundingClientRect(), view = box.getBoundingClientRect()
  return r.top >= view.top + 60 && r.bottom <= view.bottom - 80
}

/** Center a row or match in the transcript, then let its newly visible neighbors lay out.
 *  `late`: a jump has just been stopped with the target in sight, as far as the page knew. On a busy machine the browser's smooth
 *  scroll is further on than that, and the page hears of it some frames later. So nothing moves before the conversation stands
 *  still; a target out of sight by then is centered, and `late` is told. A person who scrolls by hand or by key meanwhile is left alone. */
export function centerInTranscript(box: HTMLElement, target: HTMLElement | Range, smooth = false, late?: () => void) {
  cancelCentering(box)
  const node = target instanceof Range ? target.commonAncestorContainer : target
  const topOfTarget = () => {
    const r = target.getBoundingClientRect()
    const top = box.scrollTop + r.top - box.getBoundingClientRect().top - (box.clientHeight - r.height) / 2
    return Math.max(0, Math.min(top, box.scrollHeight - box.clientHeight))
  }
  const top = topOfTarget()
  let previous = box.scrollTop
  let lastMove = performance.now()
  let waits = !!late
  let same = 0
  let moving = smooth && !waits && Math.abs(top - previous) >= 1
  let stable = 0
  let settleFrames = 0
  let frame = 0
  const listeners = new AbortController()
  const finish = () => {
    cancelAnimationFrame(frame)
    listeners.abort()
    centering.delete(box)
  }
  const cancel = () => {
    if (centering.get(box) !== cancel) return
    finish()
    if (moving && box.isConnected) box.scrollTo({top: box.scrollTop, behavior: 'instant'})
  }
  const settle = (now: number) => {
    if (!box.isConnected || !box.contains(node)) return cancel()
    if (waits) {
      // Time alone will not do, as one slow frame can take it all; nor frames alone, as they can come faster than the news.
      const position = box.scrollTop
      if (position === previous) same++
      else {
        same = 0
        lastMove = now
      }
      previous = position
      if (same >= 3 && now - lastMove >= 150) {
        if (inSight(box, target)) return finish()
        waits = false
        box.scrollTo({top: topOfTarget(), behavior: 'instant'})
        late?.()
      }
    } else if (moving) {
      // A pause also covers a scroll that clamps or a browser without scrollend.
      const position = box.scrollTop
      if (position !== previous) lastMove = now
      previous = position
      if (now - lastMove >= 80) moving = false
    } else {
      const next = topOfTarget()
      if (Math.abs(next - box.scrollTop) >= 1) {
        box.scrollTo({top: next, behavior: 'instant'})
        stable = 0
      } else stable++
      if (++settleFrames >= 12 || stable >= 3) return finish()
    }
    frame = requestAnimationFrame(settle)
  }
  const {signal} = listeners
  centering.set(box, cancel)
  for (const type of ['wheel', 'touchstart', 'pointerdown']) box.addEventListener(type, cancel, {capture: true, passive: true, signal})
  box.addEventListener('keydown', (e) => {
    if (!scrollKeys.includes(e.key)) return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]')) return
    cancel()
  }, {capture: true, signal})
  box.addEventListener('scrollend', () => {
    if (!moving) return
    moving = false
    stable = 0
  }, {signal})
  if (!waits) box.scrollTo({top, behavior: moving ? 'smooth' : 'instant'})
  frame = requestAnimationFrame(settle)
  return cancel
}

/** Scroll `row` to the middle of `box`, focus it, and mark it briefly. */
export function showRow(box: HTMLElement, row: HTMLElement) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  centerInTranscript(box, row, !still)
  if (!row.hasAttribute('tabindex')) row.tabIndex = -1
  row.focus({preventScroll: true})
  standOn(row) // also where the window has no focus to give
  if (still) return
  clearTimeout(marks.get(row))
  row.dataset.revealed = ''
  marks.set(
    row,
    setTimeout(() => {
      delete row.dataset.revealed
      marks.delete(row)
    }, MARK_MS),
  )
}
