// A reply that lands while BarkBot is in the background shows a desktop notification: the bot's
// name over the reply's first line (an ask the bot halts on: '<bot> is waiting for you'); a click
// brings the tab forward on that bot. Permission is asked once, on the person's first send (never on load). Denied, or no Notification API: nothing happens.
import {oneLine, plainText} from './previews'

// Read when called, not at load: the API may be missing (an older browser, a server render).
const api = () => (typeof Notification === 'undefined' ? null : Notification)

let asked = false

/** Asks for permission once per page, from a send (a press or Enter: browsers want a gesture). */
export function askToNotify() {
  const N = api()
  if (asked || !N || N.permission !== 'default') return
  asked = true
  try {
    // An older Safari answers by callback and returns nothing: either way the answer is not needed here.
    void Promise.resolve(N.requestPermission()).catch(() => {})
  } catch {}
}

// The open notification of each bot, by tag. A newer one of the same tag replaces the older (the
// browser does that); the page coming back to the front closes them all: a hidden tab shown again,
// or a window that stayed visible behind another app taking the focus back.
const openNotes = new Map<string, Notification>()
let watching = false

function closeAll() {
  for (const n of openNotes.values()) {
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

// Shown only while the page is away and permission is granted; a click brings the tab forward.
// Away is a hidden page, or (unfocused set) a window without focus: the rail's Unread rule.
function show(bot: string, title: string, body: string, onOpen: () => void, unfocused = false) {
  const N = api()
  if (!N || N.permission !== 'granted' || typeof document === 'undefined') return
  if (!document.hidden && !(unfocused && !document.hasFocus())) return
  closeOnReturn()
  const tag = `barkbot:${bot}`
  try {
    const n = new N(title, {body, tag})
    openNotes.set(tag, n)
    n.onclick = () => {
      window.focus()
      n.close()
      onOpen()
    }
    n.onclose = () => {
      if (openNotes.get(tag) === n) openNotes.delete(tag)
    }
  } catch {}
}

/** One reply heard live: the bot's name over the reply's first line of plain words (a reply that
 *  opens with a code fence: its first code line). Shown on a hidden page, or a
 *  visible one whose window lacks focus (BarkBot behind another app). */
export function notifyReply(bot: string, text: string, onOpen: () => void) {
  const first = plainText(text).split('\n').map(oneLine).find(Boolean)
  if (first) show(bot, bot, first, onOpen, true)
}

/** One ask heard live (the bot halts until someone answers): its question, or what it asks to do.
 *  Shown when away as a reply is: a hidden page, or a visible one whose window lacks focus. */
export function notifyAsk(bot: string, ask: {what: string; questions?: {question: string}[]}, onOpen: () => void) {
  const q = ask.questions?.[0]?.question
  show(bot, `${bot} is waiting for you`, q ? oneLine(q) : `Asks to ${ask.what}`, onOpen, true)
}

/** A bot that is not open halting to ask (the fleet says blocked): '<bot> is waiting for you'.
 *  Shown when away as a reply is; the page calls it once per wait. */
export function notifyWaiting(bot: string, onOpen: () => void) {
  show(bot, `${bot} is waiting for you`, 'It stopped to ask you something.', onOpen, true)
}
