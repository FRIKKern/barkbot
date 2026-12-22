// What this browser has sent in the last day, one small note per message, by the message's own id (barkbot.went.<id>): the
// conversation, when, and a hash of what it said, never the words. Written before the message goes, whoever sent it (a box,
// the picture viewer, Send again). It answers two questions: has this message been taken (another tab holding the same one
// lets go of it), and could a stored row be some other message's (outbox.ts `sure`). Older than a day it is gone.
type Note = {s: string; at: number; h: string; ok?: 1; old?: 1}
const PREFIX = 'barkbot.went.'
const DAY_MS = 24 * 3600 * 1000
const here = new Map<string, Note>() // blocked or full storage: for the page's life

/** A short hash (cyrb53) of words or a file's data. */
export const hashOf = (data: string) => {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < data.length; i++) {
    const c = data.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
/** What a message says, words and Barkpark's ids for its pictures and files, as one hash: spaces do not count. */
export const bodyOf = (text: string, refs: string[]) => hashOf(JSON.stringify([text.replace(/\s+/g, ' ').trim(), [...refs].sort()]))

const read = (id: string): Note | null => {
  try {
    const n = JSON.parse(window.localStorage.getItem(PREFIX + id) ?? 'null') as Note | null
    if (n && typeof n.at === 'number') return n
  } catch {}
  return here.get(id) ?? null
}
const write = (id: string, n: Note) => {
  here.set(id, n)
  try {
    window.localStorage.setItem(PREFIX + id, JSON.stringify(n))
  } catch {}
}
const all = (): [string, Note][] => {
  const ids = new Set(here.keys())
  try {
    for (const k of Object.keys(window.localStorage)) if (k.startsWith(PREFIX)) ids.add(k.slice(PREFIX.length))
  } catch {}
  return [...ids].flatMap((id): [string, Note][] => { const n = read(id); return n ? [[id, n]] : [] })
}

/** This message is about to go. Its first time counts. */
export function note(id: string, session: string, text: string, refs: string[]) {
  prune()
  const was = read(id)
  write(id, {s: session, at: was?.at ?? Date.now(), h: bodyOf(text, refs)})
}
/** Known for sure not to have gone. */
export function unnote(id: string) {
  here.delete(id)
  try {
    window.localStorage.removeItem(PREFIX + id)
  } catch {}
}
const heard = new Set<(id: string) => void>()
/** Barkpark has it. */
export function took(id: string) {
  write(id, {...(read(id) ?? {s: '', at: Date.now(), h: ''}), ok: 1})
  heard.forEach((f) => f(id))
}
export const onTook = (f: (id: string) => void) => (heard.add(f), () => void heard.delete(f))
export const taken = (id: string) => !!read(id)?.ok
export const noted = (id: string) => !!read(id)
/** How many other messages of this browser said the same in this conversation since `from`: a row may be any of theirs. */
export const others = (id: string, session: string, h: string, from: number) => all().filter(([other, n]) => other !== id && n.s === session && n.h === h && n.at >= from).length
/** The id of a message another tab just heard was taken, from the browser's word of it. */
export const takenIn = (e: Pick<StorageEvent, 'key' | 'newValue'>): string | null => (e.key?.startsWith(PREFIX) && e.newValue?.includes('"ok":1') ? e.key.slice(PREFIX.length) : null)

/** Lets go of notes a day old, and of what an earlier BarkBot kept under barkbot.key.*, words and all: what may have gone
 *  then leaves a hash, so the same words still standing in a box say to look first (`before`). */
export function prune() {
  for (const [id, n] of all()) if (Date.now() - n.at >= DAY_MS) unnote(id)
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (!k.startsWith('barkbot.key.')) continue
      try {
        const e = JSON.parse(window.localStorage.getItem(k) ?? '') as {sessionId?: unknown; content?: unknown; at?: unknown}
        if (typeof e.sessionId === 'string' && typeof e.content === 'string' && typeof e.at === 'number' && Date.now() - e.at < DAY_MS) write(k.slice(12), {s: e.sessionId, at: e.at, h: bodyOf(e.content, []), old: 1})
      } catch {}
      window.localStorage.removeItem(k)
    }
  } catch {}
}
export const before = (session: string | null, text: string) => !!text && all().some(([, n]) => n.old && n.s === session && n.h === bodyOf(text, []))
