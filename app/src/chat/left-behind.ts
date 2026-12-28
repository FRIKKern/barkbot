// What a closed tab left for a bot (a draft of its own, or a message that was not sent) stands in no box till that bot is opened (draft-kept.ts).
// Its tile in the rail says Draft from the moment the tab is gone, not only once this page is loaded again.
import {place} from './account'
import {leftBehind} from './drafts'
import {waitingFor} from './outbox'

const AGAIN_MS = [250, 1000, 3000] // a page that says it goes has its lock for a moment more
const LEFT = 'barkbot.left'
/** This page goes: no storage event tells the others that its lock is let go of. */
const sayLeft = () => {
  try {
    window.localStorage.setItem(LEFT, String(Date.now()))
    window.localStorage.removeItem(LEFT)
  } catch {} // no room: they look when they are next in front
}
/** Whether what another tab wrote may change which bots something is left for: a page has gone, or something left was taken. */
const mayLeave = (e: StorageEvent) => !e.key || (e.key === LEFT ? !!e.newValue : e.newValue === null && ['own', 'out'].some((x) => e.key!.startsWith(`barkbot${place}.${x}.`)))

/** Looked for now, as another tab goes, and as this one comes to the front: a tab that crashed says nothing. `opened`: the bot whose box is in view, so its
 *  tile says nothing. Answers what ends it. */
export function watchLeft(opened: string): () => void {
  let on = true, timers: ReturnType<typeof setTimeout>[] = []
  const look = () => void waitingFor().then((ids) => on && leftBehind(ids.filter((id) => id !== opened)))
  const soon = () => {
    if (!on) return
    timers.forEach(clearTimeout)
    timers = AGAIN_MS.map((ms) => setTimeout(look, ms))
    look()
  }
  const heard = (e: StorageEvent) => void (mayLeave(e) && soon())
  soon()
  window.addEventListener('storage', heard)
  window.addEventListener('focus', soon)
  window.addEventListener('pagehide', sayLeft)
  document.addEventListener('visibilitychange', soon)
  return () => {
    on = false
    timers.forEach(clearTimeout)
    window.removeEventListener('storage', heard)
    window.removeEventListener('focus', soon)
    window.removeEventListener('pagehide', sayLeft)
    document.removeEventListener('visibilitychange', soon)
  }
}
