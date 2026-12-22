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

/** Make the message this node is in the one Tab goes to. */
export function standOn(node: Node | null) {
  const row = messageOf(node)
  const box = row?.closest('[data-transcript]')
  if (row && box) held.get(box)?.stand(row)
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

  const newest = () => {
    // A reply with no words yet has no tabindex: it is a message once it says something.
    for (let e = column.lastElementChild; e; e = e.previousElementSibling) if (e instanceof HTMLElement && e.matches('[data-key][tabindex]')) return e
    return null
  }
  const parts = (row: HTMLElement) => {
    const words = row.matches('.turn-attached') ? row.nextElementSibling : null
    return words && messageOf(words) === row ? [row, words] : [row]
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
    (!!current && parts(current).some((p) => p.matches('[data-menu]') || !!p.querySelector('[data-menu]'))) ||
    [...(box.parentElement?.children ?? [])].some((e) => e.matches('.find-bar'))
  const sync = () => {
    if (chosen && !box.contains(chosen)) chosen = null
    const to = chosen ?? newest()
    if (to === current) return
    if (current && box.contains(current)) {
      for (const p of parts(current)) p.querySelectorAll<HTMLElement>(CONTROLS).forEach(park)
      current.tabIndex = -1
    }
    current = to
    if (!to) return
    for (const p of parts(to)) p.querySelectorAll<HTMLElement>('[data-parked]').forEach(unpark)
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
  box.addEventListener('focusout', left)
  box.addEventListener('click', pressed, true)
  return () => {
    watch.disconnect()
    held.delete(box)
    document.removeEventListener('focusin', focused)
    box.removeEventListener('focusout', left)
    box.removeEventListener('click', pressed, true)
  }
}
