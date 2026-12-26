// The place of one who reads further up, held while the words run into other lines: the panel opens or closes, the window or the panel gets
// another width, the letters another size, the bot list goes away. Safari before 27 holds nothing itself. Chrome, Firefox and Safari from 27 do
// (scroll anchoring), but by the top of the paragraph: when the lines over yours in it break anew, yours moves by them. So in every browser what
// is held here is the first line in full sight under the header, by its first letter. What moves with no line broken anew (a height
// guessed far up, a late picture) is the browser's own to hold, and is not touched.
// The letter and where it stood are kept until the person scrolls, and each new width is reckoned from them. So nothing adds up over
// the frames of the panel's motion, and a panel opened and closed again gives back the very place.
// A person's own hand wins over all this: what a wheel, a finger, a key or the scroll bar moves is taken off first, also in a frame where the
// lines have just broken anew (`placeHand`, `placeScrolled`).
// Held by scripts/lib/place-held.mjs, with Chrome's own anchoring switched off, and on.
import {HAND} from '../chat/scroll-end'
import {HEAD} from './oneMessage'
import {isCentering} from './reveal'

/** `text` and `i`: the letter; none in a row with no words (a picture, a card). `part`: how far down in its row, 0 to 1. `y`: how far under the box's top. */
type Spot = {row: Element; text: Text | null; i: number; part: number; y: number}
/** `shape`: what the lines break by. `stood`: the scroll as we last knew it. `began`: where the letter's paragraph then began (`beginsAt`). */
type Place = {spot: Spot; shape: string; stood: number; began: number | null}
const places = new WeakMap<HTMLElement, Place>()
/** Until when a hand counts on each conversation. */
const hands = new WeakMap<HTMLElement, number>()

const byBrowser = (box: HTMLElement) => getComputedStyle(box).getPropertyValue('overflow-anchor') === 'auto'
const shapeOf = (box: HTMLElement) => `${box.firstElementChild?.getBoundingClientRect().width} ${getComputedStyle(box).getPropertyValue('--text')}`

/** The first of `n` that `is` true of, where every one after it is true too; `n` when none is. */
function first(n: number, is: (i: number) => boolean): number {
  let lo = 0
  let hi = n
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (is(mid)) hi = mid
    else lo = mid + 1
  }
  return lo
}

/** The top of the letter at `i`. A space at a line's end may have no place of its own: then the next letter's, or the last one's. */
function letterTop(text: Text, i: number): number {
  const words = text.data
  let at = i
  while (at < words.length && /\s/.test(words[at])) at++
  if (at === words.length) for (at = i; at > 0 && /\s/.test(words[at]); ) at--
  const range = document.createRange()
  range.setStart(text, at)
  range.setEnd(text, at + 1)
  return range.getBoundingClientRect().top
}

/** The first letter at or under `line` in a message's words. */
function letterAt(words: Element, line: number): {text: Text; i: number} | null {
  const texts: Text[] = []
  const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) if (/\S/.test((walk.currentNode as Text).data)) texts.push(walk.currentNode as Text)
  const text = texts[first(texts.length, (n) => letterTop(texts[n], texts[n].length - 1) >= line)]
  return text ? {text, i: first(text.length - 1, (i) => letterTop(text, i) >= line)} : null
}

function spotIn(box: HTMLElement): Spot | null {
  const view = box.getBoundingClientRect()
  const line = view.top + HEAD
  const rows = box.querySelectorAll('.turn')
  const n = first(rows.length, (i) => rows[i].getBoundingClientRect().bottom > line)
  // The next row too: of this one there may be no more under the line than its bubble's edge.
  for (const row of [rows[n], rows[n + 1]]) {
    if (!row) break
    const r = row.getBoundingClientRect()
    const words = row.querySelector('.bubble-text')
    const letter = words && letterAt(words, line)
    if (words && !letter) continue
    const y = letter ? letterTop(letter.text, letter.i) : Math.max(r.top, line)
    if (y >= view.bottom) break
    return {row, text: letter?.text ?? null, i: letter?.i ?? 0, part: r.height ? (y - r.top) / r.height : 0, y: y - view.top}
  }
  return null
}

/** Where it stands now, under the box's top; null when it is gone. Words written anew: as far down in its row as it was. */
function standsAt(box: HTMLElement, {row, text, i, part}: Spot): number | null {
  if (!row.isConnected) return null
  const top = box.getBoundingClientRect().top
  if (text?.isConnected && i < text.length) return letterTop(text, i) - top
  const r = row.getBoundingClientRect()
  return r.top + part * r.height - top
}

/** How far under the box's top the letter's own run of words begins, or its row where that has none; null when it is gone. */
function beginsAt(box: HTMLElement, {row, text}: Spot): number | null {
  if (!row.isConnected || (text && !text.isConnected)) return null
  return (text ? letterTop(text, 0) : row.getBoundingClientRect().top) - box.getBoundingClientRect().top
}

/** A hand that can move the conversation, either way: a wheel, a finger, a key, a pressed button (`ms` Infinity while it is held). */
export const placeHand = (box: HTMLElement, ms = HAND): void => void hands.set(box, performance.now() + ms)

/** How far a hand has taken them since the place was last known, where the browser holds the place itself: 0 with no hand, null where
 *  nothing says. The scroll does not say it: the browser's own step is in it. But the browser holds the start of the paragraph, so that
 *  moves by the hand alone. With no hand it can move too, where the browser holds by a paragraph over it: so a hand is asked for first. */
function handWent(box: HTMLElement, place: Place): number | null {
  if (performance.now() > (hands.get(box) ?? 0)) return 0
  const begins = beginsAt(box, place.spot)
  if (begins === null || place.began === null) return null
  const went = place.began - begins
  return Math.abs(went) < 1 ? 0 : went
}

/** Here is where they read. */
export function takePlace(box: HTMLElement): void {
  const spot = box.clientHeight ? spotIn(box) : null
  if (spot) places.set(box, {spot, shape: shapeOf(box), stood: box.scrollTop, began: beginsAt(box, spot)})
  else places.delete(box)
}

/** They follow the end, or are on their way there: no place of their own. */
export const dropPlace = (box: HTMLElement): void => void places.delete(box)

/** Something changed size: if the lines broke anew, what they read is put back where it was. Called before the frame is drawn (a
 *  ResizeObserver), so no frame shows it elsewhere. Not while a row is being brought to the middle: that finds its own way (reveal.ts).
 *  Where the browser has moved the page for it already, only what is left is moved here: it is reckoned from where the letter stands now. */
export function holdPlace(box: HTMLElement): void {
  if (!box.clientHeight) return
  const place = places.get(box)
  const shape = shapeOf(box)
  if (place?.shape === shape) return
  const now = place && !isCentering(box) ? standsAt(box, place.spot) : null
  if (!place || now === null) return takePlace(box)
  const by = now - place.spot.y
  if (Math.abs(by) >= 0.5) box.scrollTop += by
  place.shape = shape
  place.stood = box.scrollTop
  place.began = beginsAt(box, place.spot)
}

/** The browser's word of a scroll. Our own step changes nothing. A person's own gives a new place; while the panel moves that word can
 *  come with the lines already broken anew, so their step is first taken off what is held. A conversation that got shorter is moved up
 *  to its end by the browser: that is nobody's step. Where the browser holds a place itself its own step is in the scroll too: there a
 *  person's is told by their hand (`handWent`), and with no hand the letter goes back to where it stood. */
export function placeScrolled(box: HTMLElement): void {
  if (!box.clientHeight) return
  const place = places.get(box)
  if (place) {
    const moved = box.scrollTop - place.stood
    if (place.shape === shapeOf(box)) {
      if (Math.abs(moved) < 1) return
    } else {
      const shorter = moved < 0 && box.scrollTop >= box.scrollHeight - box.clientHeight - 1
      const went = byBrowser(box) ? handWent(box, place) : shorter ? 0 : moved
      if (went !== null) {
        place.spot.y -= went
        holdPlace(box)
        if (Math.abs(went) < 1) return
      }
    }
    // A finger's or a trackpad's swing goes on with no word of a hand: each step of it keeps the hand that began it.
    const until = hands.get(box) ?? 0, now = performance.now()
    if (now <= until) hands.set(box, Math.max(until, now + HAND))
  }
  takePlace(box)
}
