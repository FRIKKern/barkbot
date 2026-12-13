// Activity > Notifications > Desktop alerts for this bot: the ids of the bots switched off there,
// kept in this browser (localStorage barkbot.mutedBots). A muted bot's replies and asks raise no
// desktop notification (routes/index.tsx skips notifyReply and notifyAsk for it); every other bot's
// still do. Settings' Notifications switch stays the master one. A browser that keeps nothing
// mutes for the page's life only, and the switch's line says so and offers Try again
// (chat/kept-list.ts). A change made in another tab comes as a storage event: this tab reads the
// list again and tells its subscribers, so the switch and the alerts follow at once.
import {useSyncExternalStore} from 'react'
import {keptList, storageIO, type Kept, type KeptNote} from './kept-list'

export const MUTED_KEY = 'barkbot.mutedBots'
const NONE: string[] = []
const NO_NOTES: KeptNote[] = []
const list = keptList(storageIO(MUTED_KEY, () => window.localStorage))
let heard = false

function read(): string[] {
  if (!heard) {
    heard = true
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key !== MUTED_KEY) return
      list.reload()
    })
  }
  return list.read()
}

/** Whether this bot's desktop alerts are off in this browser. */
export const isMuted = (id: string) => read().includes(id)

/** Turn one bot's desktop alerts off or on, and keep the choice in this browser. Answers whether
 *  this browser kept it ('saved'), for sure did not ('refused') or may not have ('unsure'); the
 *  switch shows the choice either way. */
export function setMuted(id: string, mute: boolean): Promise<Kept> {
  read()
  return list.set(id, mute)
}

/** Try again on a bot's not-saved line. */
export const muteAgain = (id: string) => list.again(id)

/** The muted bots' ids; none on the server and before the first paint reads them. */
export function useMuted(): string[] {
  return useSyncExternalStore(list.subscribe, read, () => NONE)
}

/** The lines of the bots whose pick this browser did not keep. */
export function useMuteNotes(): KeptNote[] {
  return useSyncExternalStore(list.subscribe, list.notes, () => NO_NOTES)
}
