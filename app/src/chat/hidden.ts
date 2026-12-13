// Settings > General > Bots in the rail: the ids of the bots switched off there, kept in this
// browser (localStorage barkbot.hiddenBots). A hidden bot has no tile and no ⌘ digit; a link to it
// (?bot=, ⌘-click) still opens it. A browser that keeps nothing hides for the page's life only, and
// the switch's line says so and offers Try again (chat/kept-list.ts).
import {useSyncExternalStore} from 'react'
import {keptList, storageIO, type Kept, type KeptNote} from './kept-list'

export const HIDDEN_KEY = 'barkbot.hiddenBots'
const NONE: string[] = []
const NO_NOTES: KeptNote[] = []
const list = keptList(storageIO(HIDDEN_KEY, () => window.localStorage))

/** Show or hide one bot's tile, and keep the choice in this browser. Answers whether this browser
 *  kept it ('saved'), for sure did not ('refused') or may not have ('unsure'); the rail shows the
 *  choice either way. */
export const setHidden = (id: string, hide: boolean): Promise<Kept> => list.set(id, hide)

/** Try again on a bot's not-saved line. */
export const hiddenAgain = (id: string) => list.again(id)

/** The hidden bots' ids; none on the server and before the first paint reads them. */
export function useHidden(): string[] {
  return useSyncExternalStore(list.subscribe, list.read, () => NONE)
}

/** The lines of the bots whose pick this browser did not keep. */
export function useHiddenNotes(): KeptNote[] {
  return useSyncExternalStore(list.subscribe, list.notes, () => NO_NOTES)
}
