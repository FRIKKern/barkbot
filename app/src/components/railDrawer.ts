// The phone's rail drawer and the keyboard (Shell.tsx railOpen, styles/phone.css: under 600 the rail
// is a drawer the Bots button opens). No oracle state was captured under 720, so none of this is the
// oracle's; it is the dialog pattern a drawer over a dimmed backdrop is held to. Deviation, if a phone
// state is ever captured: «WCAG 2.4.3» (focus order) and «WCAG 2.4.11» (focus not obscured).
//
//   Bots ─open─► the rail's own Tab stop (the open bot's tile) takes the focus
//   Tab out of the drawer into the conversation behind it ─► the drawer closes, so the focus is not
//     left under it (the Bots button sits under the drawer's left edge)
//   a pick in the drawer ─► the picked bot's page puts the focus on its own Bots button; the page is
//     made anew for each bot (routes/index.tsx Home key={botId}), so the button the pick came from is gone
//
// Before: the focus stayed on Bots with the drawer a Shift+Tab away, Tab went on into the conversation
// under the backdrop, and a pick dropped the focus on the page's body.

type Focusable = {focus: (options?: FocusOptions) => void}
type Root = {querySelector: (selector: string) => Focusable | null}
type Place = {closest: (selector: string) => unknown}

/** Where the focus goes when the drawer opens: the rail's roving Tab stop (Rail.tsx `stop`, the open
 *  bot's tile, or the first in the rail's order when the open one has no tile), else its first tile. */
export function drawerStart(rail: Root | null | undefined): Focusable | null {
  if (!rail) return null
  return rail.querySelector('.rail-tile[tabindex="0"]:not(.rail-me)') ?? rail.querySelector('.rail-tile:not(.rail-me)')
}

/** A focus leaving the drawer closes it only when it lands in what the drawer covers: the conversation,
 *  the details panel or the bot's own page (BotPage.tsx). A menu or dialog opened from the rail (a tile's menu, the account menu, New Bot)
 *  sits at the page's end, outside the rail, and keeps the drawer open under it; a focus going out of
 *  the window (no new place) keeps it open too. */
export function leftDrawer(to: Place | null | undefined): boolean {
  return !!to && typeof to.closest === 'function' && !!to.closest('main.convo, aside.details, .bot-page')
}

// A pick from the open drawer, by the bot it picked. One page at a time: each pick sets it (a pick that
// is not from the drawer clears it), and each Shell that mounts takes it, so a page opened another way
// (⌘K, the While you were away card) clears it and a later page for that bot does not take the focus.
let picked: string | null = null

/** Each pick says whether it came from the open drawer. */
export function notePick(id: string, fromDrawer: boolean): void {
  picked = fromDrawer ? id : null
}

/** A Shell that mounts for bot `id`: true when the pick that opened it came from the drawer. Cleared either way. */
export function takePick(id: string): boolean {
  const was = picked
  picked = null
  return was !== null && was === id
}

// The keyboard in the list, at any width: the page is made anew for each bot, and the tile the focus stood on goes with the
// old one. Enter on a bot dropped the focus on the page's body, and Up and Down walked the list no longer. So the page that
// goes says which bot's tile the keyboard was on, and the page that takes its place gives that bot's tile the focus, if
// nothing else there has it. Read as the old page goes, not at the pick: who went on to the next tile, or out of the list,
// while the bot loaded stays where they went. A mouse's press shows no focus (:focus-visible), and gets none back.
let stood: string | null = null
const MAIN = '' // the Main Bot's tile stands alone, over the list, and names no bot

/** The page goes. `at`: what has the focus. The page that comes is drawn in the same go, so the note is for that one alone. */
export function leaveTile(at: Element | null): void {
  const tile = at?.closest('.rail-tile:not(.rail-me)')
  stood = tile?.matches(':focus-visible') ? (tile.closest<HTMLElement>('[data-bot]')?.dataset.bot ?? MAIN) : null
  queueMicrotask(() => {
    stood = null
  })
}

/** The page that came: the tile to give the focus, once. The open bot's, if that bot has none any more (a hidden one that was left). */
export function backToTile(rail: Element | null | undefined): HTMLElement | null {
  const id = stood
  stood = null
  if (id === null || !rail) return null
  const own = id === MAIN ? rail.querySelector<HTMLElement>('.rail-main .rail-tile') : [...rail.querySelectorAll<HTMLElement>('[data-bot]')].find((d) => d.dataset.bot === id)?.querySelector<HTMLElement>('.rail-tile')
  return own ?? rail.querySelector<HTMLElement>('.rail-tile[tabindex="0"]:not(.rail-me)')
}
