// A box that changes its height moves there instead of jumping, as recorded on Grok Bot 1.2.3 (not measured again since):
//   the message box   44 -> 136 as a file waits, 44 -> 96 as a line is added, back as it is sent: 300 ms on a spring,
//                     its corners with it (fixtures/oracle-1.2.3/traces/2026-11-19-file-waiting-2.json, -ask-choice.json)
//   a question        178 -> 96 as it is answered: 300 ms on the panel's curve (2026-11-19-choose-b.json)
// Only the drawing moves: the words, the caret and what a press does are there from the first frame. With reduced motion the
// box is at its new height at once.
import {caretIn, caretInSight} from './caretInSight.ts'

export const SPRING = 'linear(0 0%, 0.01588 2%, 0.05618 4%, 0.11201 6%, 0.1768 8%, 0.2458 10%, 0.31562 12%, 0.38392 14%, 0.44914 16%, 0.51029 18%, 0.56683 20%, 0.61852 22%, 0.66534 24%, 0.70743 26%, 0.74501 28%, 0.77838 30%, 0.80788 32%, 0.83383 34%, 0.85658 36%, 0.87645 38%, 0.89376 40%, 0.92183 44%, 0.94282 48%, 0.95838 52%, 0.96984 56%, 0.97823 60%, 0.98435 64%, 0.98878 68%, 0.99198 72%, 0.99594 80%, 0.99829 90%, 1 100%)'
export const PANEL = 'cubic-bezier(0.2, 0, 0, 1)'
export const MS = 300

type Look = {height: number; width: number; corner: string; rows: string; window: number}
const still = () => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches
const look = (el: HTMLElement): Look => {
  const {height, width} = el.getBoundingClientRect()
  const {borderTopLeftRadius: corner, gridTemplateRows: rows} = getComputedStyle(el)
  return {height, width, corner, rows, window: globalThis.innerHeight}
}

/** Moves `el` from `from` to the height it has now; null where nothing moves. What does not fit is cut meanwhile, at the
 *  bottom, or with `foot` at the top: the last line and the buttons then stand where they will stand. For that its rows keep
 *  the height they end with, also where the stylesheet gives one what is left over: words and waiting files that scroll by
 *  themselves let a row shrink with the box, and lay half out of it. */
export function moveFrom(el: HTMLElement | null | undefined, from: {height: number; corner?: string}, easing: string, foot = false): Animation | null {
  if (!el || typeof el.animate !== 'function' || still()) return null
  const to = look(el)
  if (Math.abs(to.height - from.height) < 1) return null
  const cut = {overflow: 'clip', ...(foot && {alignContent: 'end', gridAutoRows: 'max-content', ...(to.rows && {gridTemplateRows: to.rows})})}
  try {
    return el.animate([
      {height: `${from.height}px`, ...(from.corner && {borderRadius: from.corner}), ...cut},
      {height: `${to.height}px`, ...(from.corner && {borderRadius: to.corner}), ...cut},
    ], {duration: MS, easing})
  } catch {
    return null // a browser that does not know the curve: at once, as before
  }
}

/** The least height of the box, its foot where it is, that shows the last line of the words, and the caret where that stands higher up. */
function wordsNeed(el: HTMLElement, words: HTMLElement, its: DOMRect): number {
  const css = getComputedStyle(el), last = its.bottom - parseFloat(getComputedStyle(words).lineHeight)
  const top = Math.min(last, Math.max(its.top, caretIn(words)?.top ?? last))
  return el.getBoundingClientRect().bottom - top + parseFloat(css.paddingTop) + parseFloat(css.borderTopWidth)
}

// A kept draft comes into the box just after the page: that is no change a person made, so it does not move.
const SETTLED = 1000

/** The message box's own: call what it gives each time the box has been drawn. A change on the way goes on from where the
 *  box is drawn. It grows from no less than its words need: those that stood beside the buttons and now stand over them were out of
 *  sight till it was high enough, so a person who wrote saw them blink. A window made wider, narrower, higher or lower (a long draft's box is part of its height) is followed at once. */
export function boxMoves(): (el: HTMLElement | null, words?: HTMLElement | null) => void {
  let was: Look | null = null
  let room = 0
  let run: Animation | null = null
  const began = performance.now()
  return (el, words) => {
    if (!el || typeof el.animate !== 'function') return
    const going = run && run.playState !== 'finished' && run.playState !== 'idle' ? run : null
    const from = going ? look(el) : was, at = going?.currentTime ?? null, aim = was
    // When it began, by the page's clock; one that has not been drawn yet begins now.
    const now = globalThis.document?.timeline?.currentTime ?? null
    const start = going?.startTime ?? (now === null || at === null ? null : Number(now) - Number(at))
    run?.cancel()
    was = look(el)
    // Another row of files can shorten Prompt even when the window and the box stay the same height.
    let least = 0
    if (words?.firstChild) {
      const its = words.getBoundingClientRect()
      if (its.height < room && document.activeElement === words && getSelection()?.isCollapsed) caretInSight(words, room - its.height)
      room = its.height
      least = Math.min(was.height, wordsNeed(el, words, its))
    } else room = 0
    const hidden = !!from && from.height < least - 1 // a rounded height is no reason to begin anew
    if (going && !hidden && aim?.height === was.height && aim.width === was.width && aim.rows === was.rows) { // drawn again on its way there: it goes on
      going.play()
      // Set to where it was, it would wait for the next frame to go on, and a page drawn in every frame (a fast answer) would
      // hold it still. Set to when it began, it loses nothing.
      if (start === null) going.currentTime = at
      else going.startTime = start
      return
    }
    run = null
    if (from && from.width === was.width && from.window === was.window && performance.now() - began > SETTLED) run = moveFrom(el, hidden ? {...from, height: least} : from, SPRING, true)
  }
}
