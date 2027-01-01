// One message at a time is in Tab's way: Tab goes from the conversation to one message, through its buttons, links,
// pictures and code, and on to what waits for an answer and Prompt. With every message in the way a hundred of them were
// 200 Tabs between Share and Prompt, on the real app too (1.11.1): a difference on purpose (parity/items/N2.json).
//
// Which one: the one you were on last, else the newest. What makes a message that one: the focus or a press in it, Alt+Up
// and Alt+Down (Transcript.tsx), and Find, the Library's Show in conversation and Reply landing on it (standOn, goTo). A message
// that comes while you are in the conversation moves nothing; once you have left it, the newest is the way in again.
//
// In the page, not in React: a long conversation is not drawn again when the message changes (scripts/lib/long-transcript.mjs).
// The controls of the other messages get tabindex -1 and keep what they had in data-parked. They are hidden from nobody: a
// screen reader reads and presses them as before, and so do the mouse and a finger.
// Always in Tab's way, as they stand after the messages and not in one: a question, a plan or a request that waits for an
// answer, Send again, Listen again and a notice's No thanks.
const CONTROLS = 'a[href], button, input, select, textarea, [tabindex]'
const NATIVE = 'a[href], button, input, select, textarea'

/** A message's rows: its own, and the one its words have when it was sent with files or pictures. Show in conversation measures
 *  by them too (reveal.ts). */
export function rowsOf(row: HTMLElement): HTMLElement[] {
  const words = row.matches('.turn-attached') ? row.nextElementSibling : null
  return words instanceof HTMLElement && messageOf(words) === row ? [row, words] : [row]
}

/** What lies over the conversation's top: the name and Share, with the fade under them (convo.css .convo-head). */
export const HEAD = 60
/** Room for the ring and the edge under it. */
export const FOOT = 4
/** One row of a message, about: with less than this over the lines there is nowhere above them to bring a message to. */
const ROW = 40
/** How much higher the lines stand while Jump to latest shows (composer.css --up: 48 for 6). */
const LIFT = 42
/** Where the conversation's clear sight ends below: at the lines over the message box (composer.css .composer-lines) while any lie
 *  there, else at the box. Find and Show in conversation measure by it too (reveal.ts). `lifted`: where the lines stand with Jump to
 *  latest there, also while it is not: a place found by that stays right when the button comes or goes. */
export function footOf(box: HTMLElement, view: DOMRect, lifted = false) {
  const el = box.closest('.convo')?.querySelector(':scope > .composer-wrap > .composer-lines')
  const lines = el?.getBoundingClientRect()
  if (!el || !lines || lines.height <= 0) return view.bottom
  let top = lines.top
  // Never higher than they may go in a low window (--under, from the window's top).
  if (lifted && !el.parentElement?.previousElementSibling?.matches('.jump-dock')) top = Math.max(top - LIFT, Math.min(top, parseFloat(getComputedStyle(el).getPropertyValue('--under')) || HEAD))
  return top - FOOT - (view.top + HEAD) >= ROW ? Math.min(view.bottom, top) : view.bottom
}
/** Bring the whole message into sight, its words too, by the shortest way; nothing moves when all of it is there. One
 *  taller than the room shows the row that wears the ring, the last (transcript.css). */
export function bringIn(box: HTMLElement, row: HTMLElement) {
  const view = box.getBoundingClientRect(), from = view.top + HEAD, to = footOf(box, view) - FOOT
  const at = rowsOf(row).map((r) => r.getBoundingClientRect())
  const whole = {top: at[0].top, bottom: at[at.length - 1].bottom}
  const {top, bottom} = whole.bottom - whole.top <= to - from ? whole : at[at.length - 1]
  const tall = bottom - top > to - from
  // At the conversation's own start or end, a tall one that fills half the room or more stays: what is beyond it is the
  // conversation's own room, and going there would let go of the end.
  const half = (from + to) / 2
  const start = box.scrollTop <= 1 && top < half, end = box.scrollHeight - box.clientHeight - box.scrollTop <= 1 && bottom > half
  const by = tall ? (top > from ? (start ? 0 : top - from) : bottom < to ? (end ? 0 : bottom - to) : 0) : top < from ? top - from : bottom > to ? bottom - to : 0
  if (Math.abs(by) >= 1) box.scrollTop += by
}
/** The browser can leave a focused control behind a header button or the lines over the message box.
 *  A link beside the buttons can stay where it is: the header's fade lets presses through. */
export function bringOut(box: HTMLElement, control: Element) {
  const view = box.getBoundingClientRect(), foot = footOf(box, view), at = control.getBoundingClientRect()
  const from = view.top + HEAD
  if (at.top < from && at.bottom - at.top <= foot - FOOT - from) {
    for (const button of box.parentElement?.querySelectorAll(':scope > .convo-head > button') ?? []) {
      const r = button.getBoundingClientRect()
      if (at.top < r.bottom && at.bottom > r.top && at.left < r.right && at.right > r.left) {
        box.scrollTop += at.top - from
        return
      }
    }
  }
  if (foot >= view.bottom || at.bottom <= foot - FOOT) return
  const by = Math.min(at.bottom - (foot - FOOT), at.top - from)
  if (by >= 1) box.scrollTop += by
}
/** The same once more when the row has been drawn: a row far off has a guessed height until then (transcript.css .far). */
export function bringInDrawn(box: HTMLElement, row: HTMLElement) {
  requestAnimationFrame(() => {
    if (document.activeElement === row) bringIn(box, row)
  })
}

type Held = {stand: (row: HTMLElement) => void; letGo: () => void}
const held = new WeakMap<Element, Held>()

/** The message a node is in: its [data-key] row. Words sent with files have a row of their own under the files' row. */
function messageOf(node: Node | null): HTMLElement | null {
  const el = node instanceof Element ? node : (node?.parentElement ?? null)
  const turn = el?.closest<HTMLElement>('.turn')
  if (!turn) return null
  if (turn.dataset.key !== undefined) return turn
  const files = turn.previousElementSibling
  return files instanceof HTMLElement && files.matches('.turn-attached[data-key]') && !turn.matches('.turn-ask') ? files : null
}

/** A mark on the row that has the focus, till the focus leaves it for something else in the page. When the whole window loses the focus the
 *  row gets a blur too, but is still the page's active element: the mark stays, and is there when the window is back. */
export function markTillLeft(row: HTMLElement, mark: 'landed' | 'reached') {
  const left = () => {
    if (document.activeElement === row) return
    delete row.dataset[mark]
    row.removeEventListener('blur', left)
    window.removeEventListener('focus', left)
  }
  row.dataset[mark] = ''
  row.addEventListener('blur', left)
  window.addEventListener('focus', left) // the focus may have gone elsewhere while the window was away, with no blur
}

/** Make the message this node is in the one Tab goes to. */
export function standOn(node: Node | null) {
  const row = messageOf(node)
  const box = row?.closest('[data-transcript]')
  if (row && box) held.get(box)?.stand(row)
  // Brought there with the focus (Find, Show in conversation): it stands close over the lines, and says so till the focus leaves it, as
  // one reached by key does (data-reached). A press of the mouse gives a message the focus too, and says nothing (composer.css --fade).
  if (!row || row !== document.activeElement) return
  markTillLeft(row, 'landed')
}

/** Give the message this node is in the focus, where the conversation stands, and make it the one. False: in no message. */
export function goTo(node: Node | null): boolean {
  const row = node?.isConnected ? messageOf(node) : null
  if (!row) return false
  if (!row.hasAttribute('tabindex')) row.tabIndex = -1
  row.focus({preventScroll: true})
  standOn(row) // also where the window has no focus to give
  return true
}

/** The newest message is the one Tab goes to. */
export const standOnNewest = (box: Element) => held.get(box)?.letGo()

/** Keep one message of `box` (the transcript) in Tab's way, until the returned function is called. */
export function oneMessage(box: HTMLElement): () => void {
  const column = box.querySelector('.column')
  if (!column) return () => {}
  let current: HTMLElement | null = null
  let chosen: HTMLElement | null = null
  let last: HTMLElement | null = null
  let missed = false
  let tabbed = false

  const newest = () => {
    // A reply with no words yet has no tabindex: it is a message once it says something.
    for (let e = column.lastElementChild; e; e = e.previousElementSibling) if (e instanceof HTMLElement && e.matches('[data-key][tabindex]')) return e
    return null
  }
  const park = (c: HTMLElement) => {
    const was = c.getAttribute('tabindex')
    if (was === '-1') return
    c.dataset.parked = was ?? ''
    c.setAttribute('tabindex', '-1')
  }
  const unpark = (c: HTMLElement) => {
    const was = c.dataset.parked
    delete c.dataset.parked
    if (was) c.setAttribute('tabindex', was)
    else c.removeAttribute('tabindex')
  }
  // In the conversation, in the menu its message has open (a press or the focus made that message the one), or in Find,
  // which gives the focus back to a message. Asked for every new message, so only the one message is looked through.
  const inside = () =>
    box.contains(document.activeElement) ||
    (!!current && rowsOf(current).some((p) => p.matches('[data-menu]') || !!p.querySelector('[data-menu]'))) ||
    [...(box.parentElement?.children ?? [])].some((e) => e.matches('.find-bar'))
  const sync = () => {
    if (chosen && !box.contains(chosen)) chosen = null
    const to = chosen ?? newest()
    if (to === current) return
    if (current && box.contains(current)) {
      for (const p of rowsOf(current)) p.querySelectorAll<HTMLElement>(CONTROLS).forEach(park)
      current.tabIndex = -1
    }
    current = to
    if (!to) return
    for (const p of rowsOf(to)) p.querySelectorAll<HTMLElement>('[data-parked]').forEach(unpark)
    to.tabIndex = 0
  }
  const parkIn = (el: Element) => {
    const all = [...(el.matches(CONTROLS) ? [el] : []), ...el.querySelectorAll(CONTROLS)]
    for (const c of all) {
      const row = messageOf(c)
      if (row && row !== c && row !== current) park(c as HTMLElement)
    }
  }
  const news = () => {
    const now = newest()
    if (now === last) return
    last = now
    if (inside()) missed = true
    else chosen = null
  }
  const watch = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach((n) => n instanceof Element && parkIn(n))
      // React gives a wide table or code block its tabindex, or takes it back, whenever it is measured.
      else if (r.target instanceof HTMLElement && r.target.dataset.parked !== undefined && r.target.getAttribute('tabindex') !== '-1') {
        if (r.target.matches(CONTROLS) || r.target.matches(NATIVE)) park(r.target)
        else delete r.target.dataset.parked
      } else if (r.target instanceof Element) parkIn(r.target)
    }
    news()
    sync()
    watch.takeRecords() // its own writes
  })
  const write = (f: () => void) => {
    f()
    watch.takeRecords()
  }
  const stand = (row: HTMLElement) =>
    write(() => {
      chosen = row
      sync()
    })
  const letGo = () =>
    write(() => {
      chosen = null
      missed = false
      sync()
    })
  const leave = () => {
    if (missed && document.hasFocus() && !inside()) letGo()
  }
  const focused = (e: FocusEvent) => {
    const row = e.target instanceof Node && box.contains(e.target) ? messageOf(e.target) : null
    if (row) stand(row)
    else left()
    // The browser brings only the row it goes to into sight, after this: a message's words may be left outside.
    if (row && tabbed && e.target === row) bringInDrawn(box, row)
    // The header buttons and the lines over the box can cover a control inside the scroll port.
    else if (tabbed && e.target instanceof Element && e.target !== box && box.contains(e.target)) {
      const control = e.target
      requestAnimationFrame(() => {
        if (document.activeElement === control) bringOut(box, control)
      })
    }
  }
  // The focus moves within the key's own turn.
  const tab = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return
    tabbed = true
    setTimeout(() => (tabbed = false))
  }
  // Looked at a moment later: what is closing (Find, a menu) is gone from the page by then.
  const left = () => setTimeout(leave)
  // Safari gives a pressed button no focus.
  const pressed = (e: MouseEvent) => {
    const c = e.target instanceof Element ? e.target.closest(CONTROLS) : null
    const row = c && messageOf(c)
    if (row) stand(row)
  }
  held.set(box, {stand, letGo})
  last = newest()
  current = last
  parkIn(box)
  if (current) current.tabIndex = 0
  watch.observe(box, {subtree: true, childList: true, attributeFilter: ['tabindex']})
  document.addEventListener('focusin', focused)
  document.addEventListener('keydown', tab)
  box.addEventListener('focusout', left)
  box.addEventListener('click', pressed, true)
  return () => {
    watch.disconnect()
    held.delete(box)
    document.removeEventListener('focusin', focused)
    document.removeEventListener('keydown', tab)
    box.removeEventListener('focusout', left)
    box.removeEventListener('click', pressed, true)
  }
}
