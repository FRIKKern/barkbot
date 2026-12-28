// Settings > General > Bots in the rail: the ids of the bots switched off there, kept in this
// browser (localStorage barkbot.hiddenBots). A hidden bot has no tile and no ⌘ digit; a link to it
// (?bot=, ⌘-click) still opens it. A browser that keeps nothing hides for the page's life only, and
// the switch's line says so and offers Try again (chat/kept-list.ts). A choice made in another window comes as a
// storage event, as in chat/mute.ts: this one reads the list again. Before, it went on with the list it was opened with,
// and the next choice here wrote that whole old list over the other window's.
import {useSyncExternalStore} from 'react'
import {keptList, storageIO, type Kept, type KeptNote} from './kept-list'

export const HIDDEN_KEY = 'barkbot.hiddenBots'
const NONE: string[] = []
const NO_NOTES: KeptNote[] = []
const list = keptList(storageIO(HIDDEN_KEY, () => window.localStorage))
let heard = false

function read(): string[] {
  // Node has no window (scripts/voice-homes.test.mjs draws the Voice window there).
  if (!heard && typeof window !== 'undefined') {
    heard = true
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key !== HIDDEN_KEY) return
      list.reload()
    })
  }
  return list.read()
}

/** Show or hide one bot's tile, and keep the choice in this browser. Answers whether this browser
 *  kept it ('saved'), for sure did not ('refused') or may not have ('unsure'); the rail shows the
 *  choice either way. */
export function setHidden(id: string, hide: boolean): Promise<Kept> {
  read()
  return list.set(id, hide)
}

/** Try again on a bot's not-saved line. */
export const hiddenAgain = (id: string) => list.again(id)

/** The hidden bots' ids; none on the server and before the first paint reads them. */
export function useHidden(): string[] {
  return useSyncExternalStore(list.subscribe, read, () => NONE)
}

/** The lines of the bots whose pick this browser did not keep. */
export function useHiddenNotes(): KeptNote[] {
  return useSyncExternalStore(list.subscribe, list.notes, () => NO_NOTES)
}
