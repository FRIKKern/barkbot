// Show in conversation (a Library item's second button, Details.tsx): the item's message, by its
// bubble key, goes to the transcript as a window event; Transcript.tsx finds the row of that key
// (data-key), lets go of the end, and hands it to showRow. The row is scrolled to the middle of the
// transcript (a message higher than the room there: its start under the header), takes the focus (so a screen
// reader reads it) and is outlined for about 1.5 s (data-revealed, styles/details.css). With reduced
// motion: no smooth scroll and no outline.
import {FOOT, HEAD, footOf, rowsOf, standOn} from './oneMessage'

const EVENT = 'barkbot:reveal'
/** Sent just before it, for who is to hear it first. Not `capture`: for an event sent on the window itself Chrome calls the listeners
 *  in the order they were added, capture or not, and the transcript's is there before the panel's. */
const FIRST = 'barkbot:reveal-first'
const MARK_MS = 1500

/** Ask the open transcript to show the message whose bubble key this is. */
export const reveal = (key: string) => [FIRST, EVENT].forEach((name) => window.dispatchEvent(new CustomEvent<string>(name, {detail: key})))

/** Hear reveal(); the returned function stops hearing it. `first`: before those who do not say so, whoever came to the page first:
 *  a phone's sheet goes before the row under it is given the focus (Details.tsx). */
export function onReveal(fn: (key: string) => void, first = false): () => void {
  const name = first ? FIRST : EVENT
  const heard = (e: Event) => fn((e as CustomEvent<string>).detail)
  window.addEventListener(name, heard)
  return () => window.removeEventListener(name, heard)
}

const MATCH = 'barkbot:match'
const CARRIED = 'barkbot:carried-match'

/** Ask before scrolling to a match inherited from another bot, even if the saved row is back already. */
export const mayShowCarriedMatch = () => window.dispatchEvent(new Event(CARRIED, {cancelable: true}))

/** Find has shown a match (FindBar.tsx). `moved`: the conversation was scrolled to it; else it was in sight already. True when that
 *  stopped a jump on its way: the match may then be out of sight after all (centerInTranscript's `late`). */
export const matchShown = (moved: boolean): boolean => !window.dispatchEvent(new CustomEvent<boolean>(MATCH, {detail: moved, cancelable: true}))

/** Hear matchShown(), and answer whether a jump was stopped; the returned function stops hearing it. */
export function onMatch(fn: (moved: boolean) => boolean, keptPlace = false): () => void {
  const heard = (e: Event) => void (fn((e as CustomEvent<boolean>).detail) && e.preventDefault())
  const stay = (e: Event) => e.preventDefault()
  if (keptPlace) window.addEventListener(CARRIED, stay)
  window.addEventListener(MATCH, heard)
  return () => {
    window.removeEventListener(CARRIED, stay)
    window.removeEventListener(MATCH, heard)
  }
}

// A second jump in the same transcript takes the outline with it, even while the first timer is running.
const unmark = new WeakMap<HTMLElement, () => void>()
const centering = new WeakMap<HTMLElement, () => boolean>()
/** How long after the press `late` may still move the conversation, in ms: later its person is reading. */
const LATE_MS = 1500
/** How far the place goes up before that is somebody's own scroll, in px (chat/scroll-end.ts's TURN). */
const UP = 4
const scrollKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']

function onNavigation(box: HTMLElement, cancel: () => void, signal: AbortSignal) {
  for (const type of ['wheel', 'touchstart', 'pointerdown']) box.addEventListener(type, cancel, {capture: true, passive: true, signal})
  box.addEventListener('keydown', (e) => {
    if (!scrollKeys.includes(e.key)) return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]')) return
    cancel()
  }, {capture: true, signal})
}

// One opening of Find can span several matches. A scroll event may arrive after the next correction.
const watching = new WeakMap<HTMLElement, {last: number; moved: boolean; cancel: () => void; resume?: () => boolean}>()
export function watchCentering(box: HTMLElement, resume?: () => boolean) {
  watching.get(box)?.cancel()
  const controller = new AbortController(), {signal} = controller
  const watch = {last: box.scrollTop, moved: false, cancel: () => controller.abort(), resume}
  watching.set(box, watch)
  signal.addEventListener('abort', () => watching.delete(box))
  onNavigation(box, watch.cancel, signal)
  if (!resume) box.addEventListener('scroll', () => { if (box.scrollTop !== watch.last) watch.cancel() }, {signal})
  return {cancel: watch.cancel, moved: () => !signal.aborted && watch.moved && box.scrollTop === watch.last}
}

export function finishFind(box: HTMLElement | null, missed: boolean) {
  const watch = box && watching.get(box)
  if (!box || !watch?.resume) return false
  watch.cancel()
  return missed && watch.resume()
}
// Jump to latest, Show in conversation and a send take over even between two matches.
export function cancelCentering(box: HTMLElement) {
  watching.get(box)?.cancel()
  return centering.get(box)?.()
}

/** The bar's foot, 96 down (convo.css .find-bar: 60 and 36), and a little air: a match higher up can lie behind it, which until now was
 *  taken for in sight. The first message starts lower than this when the conversation is at its top, so every match can be shown. */
const UNDER_BAR = 100

// While you were away may still list other bots. A match beside it needs no extra room.
function cardAcross(box: HTMLElement, match: DOMRect) {
  const card = box.ownerDocument?.querySelector('.away')?.getBoundingClientRect()
  return card && match.left < card.right && match.right > card.left ? card : null
}

/** Whether a match stands in sight as far as the page knows, with room for the bar over it and the composer under it, and above the
 *  lines over the message box while any lie there. */
export function inSight(box: HTMLElement, target: HTMLElement | Range) {
  const r = target.getBoundingClientRect(), view = box.getBoundingClientRect()
  return r.top >= Math.max(view.top + UNDER_BAR, cardAcross(box, r)?.bottom ?? 0) && r.bottom <= Math.min(view.bottom - 80, footOf(box, view) - FOOT)
}

/** Center a row or match in the transcript, then let its newly visible neighbors lay out.
 *  `late`: a jump has just been stopped with the target in sight, as far as the page knew. On a busy machine the browser's smooth
 *  scroll is further on than that, and the page hears of it some frames later. So nothing moves before the conversation stands
 *  still; a target out of sight by then is centered, and `late` is told. A person who scrolls by hand or by key meanwhile is left alone, and
 *  so is one whose place goes up, as a screen reader's does: a jump only goes down. After LATE_MS nothing moves any more: an answer
 *  being written can keep the conversation from standing still for long.
 *  What it returns lets go of it, and answers whether `late` was still to come: a match asked for by then needs a late look of its own.
 *  `over`: called once, as the way there is over, or is let go of. */
export function centerInTranscript(box: HTMLElement, target: HTMLElement | Range, smooth = false, late?: () => void, over?: () => void) {
  centering.get(box)?.()
  const node = target instanceof Range ? target.commonAncestorContainer : target
  const message = !(target instanceof Range) && target.matches('[data-key]') ? target : null // showRow's; Find's is a Range or a mark
  const topOfTarget = () => {
    const r = target.getBoundingClientRect(), view = box.getBoundingClientRect(), foot = footOf(box, view, true)
    const head = [...(box.parentElement?.children ?? [])].some((e) => e.matches('.find-bar')) ? UNDER_BAR : HEAD
    let down = (box.clientHeight - r.height) / 2
    // In a low window the middle can lie behind the lines over the message box: then it stands just above them, but never under the
    // header, nor under Find's bar while that is open. Measured with Jump to latest there: it comes and goes with the end, and takes the lines with it.
    if (foot < view.bottom) down = Math.min(down, Math.max(head, foot - view.top - FOOT - r.height))
    // The middle itself can be behind the card. Move a Find match below it when the whole match fits.
    if (!message) {
      const card = cardAcross(box, r)
      if (card && card.bottom + FOOT + r.height <= foot - FOOT) down = Math.max(down, card.bottom + FOOT - view.top)
    }
    // A message higher than the room between the two shows its start: its middle says neither which one it is nor where it begins.
    // Sent with pictures or files, its words are a row of their own under them, and count.
    if (message && rowsOf(message).reduce((high, row) => high + row.getBoundingClientRect().height, 0) > foot - view.top - FOOT - head) down = head
    const top = box.scrollTop + r.top - view.top - down
    return Math.max(0, Math.min(top, box.scrollHeight - box.clientHeight))
  }
  const top = topOfTarget()
  let previous = box.scrollTop
  let lastMove = performance.now()
  let waits = !!late
  let same = 0
  const pressed = lastMove
  let far = previous // the furthest down it has been, and how tall and wide the conversation then was
  let tall = box.scrollHeight
  let wide = box.clientWidth
  let turned = false // whether it was laid out shorter, or of another width, a frame ago
  let moving = smooth && !waits && Math.abs(top - previous) >= 1
  const move = (top: number) => {
    const watch = watching.get(box)
    if (watch && !watch.resume && box.scrollTop !== watch.last) watch.cancel()
    box.scrollTo({top, behavior: moving ? 'smooth' : 'instant'})
    if (watch && box.scrollTop !== watch.last) {
      watch.moved = true
      watch.last = box.scrollTop
    }
  }
  let stable = 0
  let settleFrames = 0
  let frame = 0
  const listeners = new AbortController()
  const finish = () => {
    cancelAnimationFrame(frame)
    listeners.abort()
    centering.delete(box)
    over?.()
  }
  const cancel = () => {
    if (centering.get(box) !== cancel) return false
    finish()
    if (moving && box.isConnected) box.scrollTo({top: box.scrollTop, behavior: 'instant'})
    return waits
  }
  const settle = (now: number) => {
    if (!box.isConnected || !box.contains(node)) return void cancel()
    if (waits) {
      // Time alone will not do, as one slow frame can take it all; nor frames alone, as they can come faster than the news.
      const position = box.scrollTop
      if (now - pressed > LATE_MS) return finish()
      // Words above that turn out shorter, or a column of another width, make the browser itself go up: that is nobody's scroll.
      // Reading the height here can itself lay the page out, and the browser then moves the place only after this frame: so the next one counts too.
      const turns = box.scrollHeight < tall || box.clientWidth !== wide
      if (turns || turned) far = position
      turned = turns
      if (position <= far - UP) return finish()
      far = Math.max(far, position)
      tall = box.scrollHeight
      wide = box.clientWidth
      if (position === previous) same++
      else {
        same = 0
        lastMove = now
      }
      previous = position
      if (same >= 3 && now - lastMove >= 150) {
        if (inSight(box, target)) return finish()
        waits = false
        move(topOfTarget())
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
        move(next)
        stable = 0
      } else stable++
      if (++settleFrames >= 12 || stable >= 3) return finish()
    }
    frame = requestAnimationFrame(settle)
  }
  const {signal} = listeners
  centering.set(box, cancel)
  onNavigation(box, cancel, signal)
  box.addEventListener('scrollend', () => {
    if (!moving) return
    moving = false
    stable = 0
  }, {signal})
  if (!waits) move(top)
  frame = requestAnimationFrame(settle)
  return cancel
}

/** Scroll `row` to the middle of `box`, or a tall one's start to under the header, focus it, and mark it briefly. `over`: the scroll is over, or was let go of. */
export function showRow(box: HTMLElement, row: HTMLElement, over?: () => void) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  centerInTranscript(box, row, !still, undefined, over)
  if (!row.hasAttribute('tabindex')) row.tabIndex = -1
  row.focus({preventScroll: true})
  standOn(row) // also where the window has no focus to give
  unmark.get(box)?.()
  if (still) return
  row.dataset.revealed = ''
  const clear = () => {
    delete row.dataset.revealed
    unmark.delete(box)
  }
  const timer = setTimeout(clear, MARK_MS)
  unmark.set(box, () => {
    clearTimeout(timer)
    clear()
  })
}
