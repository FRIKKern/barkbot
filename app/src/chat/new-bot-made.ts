// A bot whose Create is answered when its person has closed New Bot and gone on to another bot. It is not opened: the page and the
// focus stay where the person is. It is in the rail at once, and a line in the conversation there says that it was made.
// Whoever is at the same place still, or has New Bot open on that Create, is taken to the new bot.
// Kept here, above the part of the page that is made anew for each bot, for the page's life. Nothing is written on the server.
import {say} from '../components/said'
import type {ChatBot} from './api'
import {sentNow, type Sent} from './new-bot-draft'

/** A Create with no answer yet: where its person was, or was on the way to, and what New Bot says of it. */
type Press = {at: string; sent: Sent}
/** A bot made and not opened, and when, by this page's own clock. */
type Made = {bot: ChatBot; when: number}

const presses = new Set<Press>()
let target: string | null = null
let made: Made[] | null = null
let line: {on: string; names: string[]; note: {line: string}} | null = null
const told = new Set<() => void>()
const tell = () => told.forEach((f) => f())

export function hearMade(f: () => void): () => void {
  told.add(f)
  return () => void told.delete(f)
}

/** The open bot's page says which bot is picked and not up yet: such a pick may wait, and the address does not name it. A line told at another bot is over. */
export function heading(open: string, to: string | null): () => void {
  target = to
  if (line && to === null && line.on !== open) line = null
  return () => void (target = null)
}

// The address names a picked bot at once, before its page is read; with none it is the first in the rail.
const here = (first: string) => target ?? (new URLSearchParams(window.location.search).get('bot') || first)

/** Create is pressed. `first`: the first bot in the rail. */
export function pressed(first: string): Press {
  const press = {at: here(first), sent: sentNow()}
  presses.add(press)
  return press
}

/** Create is answered, whatever the answer. */
export const answered = (press: Press) => void presses.delete(press)

/** The bot is made: has its person gone on? Then it is said, and it is not to be opened. */
export function wentOn(press: Press, first: string, bot: ChatBot): boolean {
  const at = here(first)
  if (at === press.at || (sentNow() === press.sent && document.querySelector('.dialog.new-bot'))) {
    // The page takes them to it, they do not go: for another Create that is on its way they are where they were.
    for (const p of presses) if (p.at === at) p.at = bot.id
    return false
  }
  made = [...(made ?? []), {bot, when: performance.now()}]
  const names = [...(line?.on === at ? line.names : []), bot.name]
  // Each name set apart, so that one in Arabic or Hebrew does not turn the words round it.
  const all = names.map((n) => `“\u2068${n}\u2069”`).join(' and ')
  line = {on: at, names, note: {line: names.length > 1 ? `${all} were made. They are with your other bots.` : `${all} was made. It is with your other bots.`}}
  tell()
  // The line is a status in the conversation, and is heard there. Under Settings, a picture or the bot's page the conversation is out of reach: said over it.
  if (document.querySelector('.transcript')?.closest('[inert]')) void say(line.note.line)
  return true
}

/** The address names another bot than the one that is open (`on`): the same line says so there, till another bot is opened or a message is sent. */
export function openInstead(on: string, name: string, why?: 'unread' | 'gone'): void {
  // Not read: the page's own line for bots that could not be read says to reload (api.ts NOT_READ).
  const other = why === 'unread' ? 'could not be read just now' : 'is not among your bots'
  line = {on, names: [], note: {line: `The bot you asked for ${other}, so “\u2068${name}\u2069” is open instead.`}}
  tell()
}

/** The line, at the bot where it was told. */
export const madeLine = (botId: string): {line: string} | null => (line?.on === botId ? line.note : null)

/** The next message is sent: the line has been there long enough. */
export function madeSeen(): void {
  if (!line) return
  line = null
  tell()
}

/** The bots made and not opened, null when there are none. */
export const madeHere = (): Made[] | null => made

/** The list as read, and last in it the bots made since that read began (`readAt`; null: the server's, as the page was loaded). */
export function withMade(bots: ChatBot[], since: Made[], readAt: number | null): ChatBot[] {
  const more = since.filter(({bot, when}) => (readAt === null || when > readAt) && !bots.some((b) => b.id === bot.id)).map(({bot}) => bot)
  return more.length ? [...bots, ...more] : bots
}
