// A reply that lands while BarkBot is in the background shows a desktop notification: the bot's
// name over the reply's first line (an ask the bot halts on: '<bot> is waiting for you'); a click
// brings the tab forward on that bot. Permission is asked once, on the person's first send or on switching Desktop notifications on in Settings (never on load). Denied, or no Notification API: nothing happens, and Settings and the bot's own row say which.
import {useEffect, useRef, useState} from 'react'
import {oneLine, plainLine, plainText} from './previews'

// Read when called, not at load: the API may be missing (an older browser, a server render).
const api = () => (typeof Notification === 'undefined' ? null : Notification)

let asked = false

// Most browsers on a phone have the API and can answer granted, yet `new Notification` throws a TypeError there: they show one only
// from a service worker, and BarkBot has none. The first such throw says so, for this page only; one that is shown after all takes it back.
let cannot = false
const told = new Set<() => void>()
const setCannot = (now: boolean) => {
  cannot = now
  told.forEach((f) => f())
}

/** The browser's answer so far: granted, denied or default (not asked, or the prompt dismissed); none when it cannot show a
 *  notification from this page (no API, or its constructor threw a TypeError); null on the server. */
export const notifyPermission = (): NotificationPermission | 'none' | null => (typeof window === 'undefined' ? null : cannot ? 'none' : (api()?.permission ?? 'none'))

/** The browser's answer, read again when the window takes the focus back, the permission changes or a notification cannot be shown;
 *  the second item reads it again at once (after an ask settles). */
export function useNotifyPermission(): [NotificationPermission | 'none' | null, () => void] {
  const [perm, setPerm] = useState(notifyPermission)
  useEffect(() => {
    const read = () => setPerm(notifyPermission())
    let gone = false
    let status: PermissionStatus | null = null
    window.addEventListener('focus', read)
    told.add(read)
    read() // a change after the first drawing and before this was heard by nobody
    navigator.permissions?.query({name: 'notifications'}).then(
      (s) => {
        if (gone) return
        status = s
        s.addEventListener('change', read)
      },
      () => {},
    )
    return () => {
      gone = true
      window.removeEventListener('focus', read)
      told.delete(read)
      status?.removeEventListener('change', read)
    }
  }, [])
  return [perm, () => setPerm(notifyPermission())]
}

/** Asks for permission once per page, from a gesture (a send, or Desktop notifications switched on in
 *  Settings: browsers want one). Settles once the browser has answered (at once when nothing is asked). */
export function askToNotify(): Promise<void> {
  const N = api()
  if (asked || !N || N.permission !== 'default') return Promise.resolve()
  asked = true
  try {
    // An older Safari answers by callback and returns nothing: the answer is read from permission after.
    return Promise.resolve(N.requestPermission()).then(
      () => {},
      () => {},
    )
  } catch {
    return Promise.resolve()
  }
}

// The open notification of each bot, by tag (the bot's id: two bots may share a name). A newer one of the same tag replaces the older (the
// browser does that); the page coming back to the front closes them all: a hidden tab shown again,
// or a window that stayed visible behind another app taking the focus back.
type Kind = 'reply' | 'ask' | 'waiting'
const openNotes = new Map<string, {n: Notification; kind: Kind}>()
const checking = new Map<string, {kind: Kind}>()
let watching = false

// The bot has the answer. Cancel a notice still checking the other tabs too. On the open
// bot the card knows when its own ask is over, even if the fleet is a question behind.
export function closeWaiting(id: string, fleetOnly = false) {
  const tag = `barkbot:${id}`
  const over = (kind?: Kind) => kind === 'waiting' || (!fleetOnly && kind === 'ask')
  if (over(checking.get(tag)?.kind)) checking.delete(tag)
  const note = openNotes.get(tag)
  if (!note || !over(note.kind)) return
  openNotes.delete(tag)
  try { note.n.close() } catch {}
}

function closeAll() {
  checking.clear()
  for (const {n} of openNotes.values()) {
    try {
      n.close()
    } catch {}
  }
  openNotes.clear()
}

function closeOnReturn() {
  if (watching) return
  watching = true
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) closeAll()
  })
  window.addEventListener('focus', closeAll)
}

// BarkBot open in two tabs: the one behind told of each reply being read in the one in front. So the tab that has the focus holds a
// Web Lock of its own that names the bot it shows, and a tab that is away says nothing of a bot that another tab shows with the focus.
// Of any other bot it tells: the tab in front says nothing of a reply in a bot it does not show. The browser lets go of a lock when its tab closes or dies, so none is left to keep a notification back.
// Without Web Locks every tab tells, as before.
const FRONT = 'barkbot.front '
const own = `${FRONT}${Math.random()} `
const locks = () => (typeof navigator === 'undefined' ? undefined : navigator.locks)

/** Says to the other tabs that this one has the focus and shows bot `botId`, for as long as it does. */
export function useFront(botId: string) {
  // One channel across bot picks. A pick hints that an open reply may have been read.
  // Check the lock again, and leave a replacement that arrived during the check alone.
  const front = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    let channel: BroadcastChannel
    try {
      if (typeof window === 'undefined' || !locks() || typeof BroadcastChannel === 'undefined') return
      channel = new BroadcastChannel('barkbot.reply-read')
    } catch { return }
    front.current = channel
    channel.onmessage = async ({data: id}) => {
      if (typeof id !== 'string') return
      const tag = `barkbot:${id}`
      const note = openNotes.get(tag)
      if (note?.kind !== 'reply' || !(await otherInFront(id)) || openNotes.get(tag) !== note) return
      openNotes.delete(tag)
      try { note.n.close() } catch {}
    }
    return () => {
      front.current = null
      channel.close()
    }
  }, [])

  useEffect(() => {
    let leave: (() => void) | null = null
    const back = () => {
      leave?.()
      leave = null
    }
    const look = () => {
      if (document.hidden || !document.hasFocus()) return back()
      if (leave) return
      const held = new Promise<void>((ok) => (leave = ok))
      const release = leave
      locks()?.request(own + botId, () => {
        // The tab may have left and come back while the request was queued.
        if (leave === release && !document.hidden && document.hasFocus()) {
          try { front.current?.postMessage(botId) } catch {}
        }
        return held
      }).catch(() => {})
    }
    look()
    window.addEventListener('focus', look)
    window.addEventListener('blur', back)
    document.addEventListener('visibilitychange', look)
    return () => {
      back()
      window.removeEventListener('focus', look)
      window.removeEventListener('blur', back)
      document.removeEventListener('visibilitychange', look)
    }
  }, [botId])
}

export const otherInFront = async (id: string): Promise<boolean> => {
  try {
    return !!(await locks()?.query())?.held?.some((l) => l.name?.startsWith(FRONT) && !l.name.startsWith(own) && l.name.endsWith(` ${id}`))
  } catch {
    return false
  }
}

// Shown only while the page is away, no other BarkBot tab shows this bot with the focus, and permission is granted; a click brings the tab forward.
// Away is a hidden page or a window without focus: the rail's Unread rule.
async function show(id: string, title: string, body: string, onOpen: () => void, kind: Kind) {
  const N = api()
  if (!N || N.permission !== 'granted' || typeof document === 'undefined') return
  const here = () => !document.hidden && document.hasFocus()
  if (here()) return
  closeOnReturn()
  const tag = `barkbot:${id}`
  const pending = kind === 'reply' ? null : {kind}
  if (pending) checking.set(tag, pending)
  const seen = await otherInFront(id)
  if (pending) {
    if (checking.get(tag) !== pending) return
    checking.delete(tag)
  }
  if (seen || here()) return
  let made = false // once it is, what fails says nothing of the browser
  try {
    const n = new N(title, {body, tag})
    made = true
    setCannot(false)
    openNotes.set(tag, {n, kind})
    n.onclick = () => {
      window.focus()
      n.close()
      onOpen()
    }
    n.onclose = () => {
      if (openNotes.get(tag)?.n === n) openNotes.delete(tag)
    }
  } catch (e) { if (!made && e instanceof TypeError) setCannot(true) }
}

// The open bot, while its page hears its replies live and tells of them itself: from the first one heard until its stream drops
// or its page goes. A turn the page came into the middle of (you came back to the bot, or a reload) is not heard so: its answer comes as a
// stored row, which nothing told of. Then the read at the turn's end tells, as it does for a bot that is not open (routes/index.tsx).
const live = new Set<string>()
export const hearsLive = (id: string) => void live.add(id)
export const hearsNoMore = (id: string) => void live.delete(id)
export const heardLive = (id: string) => live.has(id)

/** One reply heard live: the bot's name over the reply's first line of plain words (a reply that
 *  opens with a code fence: its first code line). Shown on a hidden page, or a
 *  visible one whose window lacks focus (BarkBot behind another app). */
export function notifyReply(id: string, bot: string, text: string, onOpen: () => void) {
  const first = plainText(text).split('\n').map(oneLine).find(Boolean)
  if (first) show(id, bot, first, onOpen, 'reply')
}

/** One ask heard live (the bot halts until someone answers): its question, or what it asks to do,
 *  in plain words (no stars or backtick marks). Shown when away as a reply is: a hidden page, or a visible one whose window lacks focus. */
export function notifyAsk(id: string, bot: string, ask: {what: string; questions?: {question: string}[]}, onOpen: () => void) {
  const q = ask.questions?.[0]?.question
  show(id, `${bot} is waiting for you`, q ? plainLine(q) : `Asks to ${plainLine(ask.what)}`, onOpen, 'ask')
}

/** The fleet says a bot starts waiting, and its conversation has no question to show yet. One
 *  '<bot> is waiting for you', shown when away as a reply is; a click opens that bot. */
export function notifyWaiting(id: string, bot: string, onOpen: () => void) {
  show(id, `${bot} is waiting for you`, '', onOpen, 'waiting')
}
