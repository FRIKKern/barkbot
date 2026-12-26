// The keyboard's ring is for the keyboard. When something closes (a menu, a small window, an editor) its code gives the
// focus back to the control it opened from, so the next Tab goes on from there. After Escape the browser counts that focus
// as the keyboard's and the control draws its ring, also for somebody who opened the thing with the mouse. The real app
// (1.11.1) draws none then, so what a mouse or a finger opened gives the focus back with no ring (base.css [data-no-ring]).
// The ring comes with the first key that works the control, and with the first that moves the focus, as ever. What the
// keyboard opened is not touched. What else shows where the keyboard is goes by the same mark: the small labels (tips.tsx),
// the bot's picture (details.css), its name (base.css) and a message's actions (transcript.css).
// Nor is what the mouse opened, once the person walks in it with Tab or the arrows: from there on the keyboard is what they
// use, and the control has its ring as soon as the focus is back. A press with the mouse ends that walk.
//
// Whoever opens a thing keeps openedByHand() from that moment, and calls hush() right after giving the focus back.

const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable=false])'
const BARE = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'])
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

let hand = false // what a person used last was a mouse, a pen or a finger, not a key
let came = false // and so it was when the focus came where it is
let walked = false // since the last press by hand, Tab or an arrow was used to get about
let quiet: HTMLElement | null = null // the control that has the focus and shows no ring

const loud = () => {
  quiet?.removeAttribute('data-no-ring')
  quiet?.removeEventListener('blur', left)
  quiet = null
}
// The window may lose the focus with the control still its own: it has it back, as quiet, when the window is used again.
function left() {
  if (document.activeElement !== quiet) loud()
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => {
    hand = true
    walked = false
  }, true)
  // A press that no pointer made: a key's, or a screen reader's.
  window.addEventListener('click', (e) => {
    if (e.detail === 0 && !(e as PointerEvent).pointerType) hand = false
  }, true)
  window.addEventListener('focusin', () => void (came = hand), true)
  window.addEventListener('keydown', (e) => {
    if (BARE.has(e.key)) return
    hand = false
    // Tab leaves a field too; an arrow moves about in its words.
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) walked = true
    // Escape closes and goes nowhere, a shortcut is not about the control, and in a field a key is a letter.
    if (e.key === 'Escape' || e.metaKey || e.ctrlKey || (e.target instanceof Element && e.target.closest(FIELD))) return
    if (ARROWS.has(e.key)) walked = true
    came = false
    loud()
  }, true)
}

/** Whether a mouse, a pen or a finger opens what opens now. */
export const openedByHand = (): boolean => hand

/** Whether the focus came where it is by a mouse, a pen or a finger, or was given back there without a ring. */
export const cameByHand = (): boolean => came

/** Right after the focus is given back: the control that has it now shows no ring, if what closed was opened by hand
 *  and the person did not walk about by the keyboard since. */
export function hush(byHand: boolean): void {
  const el = document.activeElement
  if (!byHand || walked || !(el instanceof HTMLElement) || el === document.body) return
  if (el !== quiet) {
    loud()
    quiet = el
    el.setAttribute('data-no-ring', '')
    el.addEventListener('blur', left)
  }
  came = true
}
