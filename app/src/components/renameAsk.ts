// Rename on a bot tile's menu (TileMenu.tsx) asks for that bot's Bot name field in the details
// panel (Shell.tsx). For a bot that is not open, a pick comes first, and its page can take a while
// to load: the ask waits for it, across the remount of the pick, so it is kept here, not in a view.
//
// While it waits the person may go on elsewhere: Tab to the rail, ⌘K to Go to bot, a click in the
// Find bar, Escape. Then the page that comes must not pull the focus into Bot name and select its
// text under their hands (WCAG 3.2.2, 2.4.3: no change of context they did not ask for; not captured
// on the oracle, whose tile menu is ours). So a key pressed or a pointer pressed after the ask
// marks it moved, and a moved ask is dropped when its page comes: the pick stands, the panel and the
// focus stay as the person left them, and Rename again asks anew.
//
// One ask at a time: a newer Rename replaces the older one (its listeners go with it), and an ask
// gives the focus once. A pick that ends on another bot drops it, as before.

// A key that only changes another key, or a key held down: not a move of the person's own.
const ONLY_HELD = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'OS'])

type Ask = {id: string; moved: boolean; stop: () => void}
let ask: Ask | undefined

/** Drops the ask that waits, if any, and stops listening for its moves. */
export function dropRename(): void {
  ask?.stop()
  ask = undefined
}

/** Rename asked for bot `id`'s Bot name. `on`: where the person's keys and pointer are heard (the window). */
export function askRename(id: string, on: EventTarget): void {
  dropRename()
  const a: Ask = {id, moved: false, stop: () => {}}
  const key = (e: Event) => {
    const k = e as KeyboardEvent
    if (k.repeat || ONLY_HELD.has(k.key)) return
    a.moved = true
  }
  const press = () => {
    a.moved = true
  }
  // Caught on the way down, so a key or press something else takes (a menu, a dialog) still counts.
  on.addEventListener('keydown', key, true)
  on.addEventListener('pointerdown', press, true)
  a.stop = () => {
    on.removeEventListener('keydown', key, true)
    on.removeEventListener('pointerdown', press, true)
  }
  ask = a
}

/**
 * What the open page does with the ask once it is `active`'s own (not `between` picks):
 * - 'none'  no ask, or it waits for a pick still loading
 * - 'drop'  it was for another bot, or the person went on elsewhere meanwhile: forgotten
 * - 'open'  it is this bot's and the panel is closed: open it, the ask kept
 * - 'focus' it is this bot's and the panel is open: give Bot name the focus, once; the ask is spent
 */
export function takeRename(active: string, between: boolean, panelOpen: boolean): 'none' | 'drop' | 'open' | 'focus' {
  if (!ask || between) return 'none'
  if (ask.id !== active || ask.moved) {
    dropRename()
    return 'drop'
  }
  if (!panelOpen) return 'open'
  dropRename()
  return 'focus'
}

/** Whether `field` can take the focus now: in the page and under no inert layer (a modal on top, a closed panel). */
export function canTakeFocus(field: {isConnected: boolean; closest: (s: string) => unknown} | null | undefined): boolean {
  return !!field && field.isConnected && !field.closest('[inert]')
}
