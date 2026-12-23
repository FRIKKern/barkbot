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

/** Find has shown a match (FindBar.tsx). `moved`: the conversation was scrolled to it; else it was in sight already. */
export const matchShown = (moved: boolean) => window.dispatchEvent(new CustomEvent<boolean>(MATCH, {detail: moved}))

/** Hear matchShown(); the returned function stops hearing it. */
export function onMatch(fn: (moved: boolean) => void): () => void {
  const heard = (e: Event) => fn((e as CustomEvent<boolean>).detail)
  window.addEventListener(MATCH, heard)
  return () => window.removeEventListener(MATCH, heard)
}

const marks = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()
const centering = new WeakMap<HTMLElement, () => void>()
const scrollKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']

export const cancelCentering = (box: HTMLElement) => centering.get(box)?.()

/** Center a row or match in the transcript, then let its newly visible neighbors lay out. */
export function centerInTranscript(box: HTMLElement, target: HTMLElement | Range, smooth = false) {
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
  let moving = smooth && Math.abs(top - previous) >= 1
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
    if (moving) {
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
  box.scrollTo({top, behavior: moving ? 'smooth' : 'instant'})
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
