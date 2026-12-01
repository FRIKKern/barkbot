// A reply that lands while BarkBot is in the background shows a desktop notification: the bot's
// name over the reply's first line (an ask the bot halts on: '<bot> is waiting for you'); a click
// brings the tab forward on that bot. Permission is asked once, on the person's first send (never on load). Denied, or no Notification API: nothing happens.
import {oneLine} from './previews'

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

// Shown only while the page is hidden and permission is granted; a click brings the tab forward.
function show(title: string, body: string, onOpen: () => void) {
  const N = api()
  if (!N || N.permission !== 'granted' || typeof document === 'undefined' || !document.hidden) return
  try {
    const n = new N(title, {body})
    n.onclick = () => {
      window.focus()
      n.close()
      onOpen()
    }
  } catch {}
}

/** One reply heard live: the bot's name over the reply's first line. */
export function notifyReply(bot: string, text: string, onOpen: () => void) {
  const first = text.split('\n').map(oneLine).find(Boolean)
  if (first) show(bot, first, onOpen)
}

/** One ask heard live (the bot halts until someone answers): its question, or what it asks to do. */
export function notifyAsk(bot: string, ask: {what: string; questions?: {question: string}[]}, onOpen: () => void) {
  const q = ask.questions?.[0]?.question
  show(`${bot} is waiting for you`, q ? oneLine(q) : `Asks to ${ask.what}`, onOpen)
}
