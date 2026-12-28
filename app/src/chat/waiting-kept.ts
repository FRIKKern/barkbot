// Pictures and files waiting in a bot's composer, kept in this browser by bot id (IndexedDB
// barkbot-waiting, one record per bot), so a reload or a restart finds them back in the box, in
// order, beside the words drafts.ts keeps. The box holds four at most of 3 MB each, so a record is
// small enough. Sending or removing them forgets them (an empty box keeps nothing), and the rail's
// Draft flag (drafts.ts markWaiting) follows. Those of a message on its way stand here too, under
// the message's own id, until it is taken (outbox.ts). A store that cannot be opened, read or written keeps
// nothing and says nothing: the box then works as before.
import type {Try} from './tries'
import type {Picture, WaitingFile} from '../components/Attachments'
import {place} from './account'
import {markWaiting} from './drafts'
import {hashOf} from './sent-notes'

/** `loose`: its tab had no room to keep that it stands in its box (own-draft.ts). */
type Loose = {loose?: true}
export type Waiting = {pictures: (Picture & Loose)[]; files: (WaitingFile & Loose)[]}

const DB = `barkbot-waiting${place}`
const STORE = 'waiting'
// The notes of tries (readTry) have a database of their own: in one, a read waits for a write before it, and what a box had
// kept would wait for a note. Of what is typed till that is read, nothing is kept.
const TRIES = 'barkbot-tries'
const opened: Record<string, Promise<IDBDatabase | null> | undefined> = {}

function db(name = DB): Promise<IDBDatabase | null> {
  return (opened[name] ??= new Promise<IDBDatabase | null>((ok) => {
    try {
      const r = window.indexedDB.open(name, 1)
      r.onupgradeneeded = () => r.result.createObjectStore(STORE)
      r.onsuccess = () => {
        const d = r.result
        // Another tab (or a check) removing the store is not held up by this page.
        d.onversionchange = () => {
          d.close()
          opened[name] = undefined
        }
        ok(d)
      }
      r.onerror = () => ok(null)
      r.onblocked = () => ok(null)
    } catch {
      ok(null)
    }
  }))
}

const done = (t: IDBTransaction) =>
  new Promise<boolean>((ok) => {
    t.oncomplete = () => ok(true)
    t.onerror = () => ok(false)
    t.onabort = () => ok(false)
  })

// What was kept before pictures and files had ids gets one that every tab reads the same.
const withId = <T extends {id?: string; name: string; data?: string}>(x: T, i: number): T => (x.id ? x : {...x, id: `was-${i}-${hashOf(x.name + (x.data ?? ''))}`})
const clean = (got: unknown): Waiting => {
  const w = got as Partial<Waiting> | null | undefined
  const pics = w?.pictures
  const fs = w?.files
  return {
    pictures: Array.isArray(pics) ? pics.filter((p) => typeof p?.name === 'string' && typeof p?.data === 'string').map(withId) : [],
    files: Array.isArray(fs) ? fs.filter((f) => typeof f?.name === 'string' && typeof f?.size === 'string').map(withId) : [],
  }
}
const some = (w: Waiting) => w.pictures.length > 0 || w.files.length > 0
const read = (s: IDBObjectStore, key: string) =>
  new Promise<Waiting>((ok) => {
    const r = s.get(key)
    r.onsuccess = () => ok(clean(r.result))
    r.onerror = () => ok(clean(null))
  })

/** null: none are kept. undefined: the store cannot be read. */
async function get(key: string): Promise<Waiting | null | undefined> {
  try {
    const d = await db()
    if (!d) return undefined
    return await new Promise((ok) => {
      const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(key)
      r.onsuccess = () => { const w = clean(r.result); ok(some(w) ? w : null) }
      r.onerror = () => ok(undefined)
    })
  } catch {
    return undefined
  }
}

const put = (s: IDBObjectStore, key: string, {pictures, files}: Waiting) => {
  if (some({pictures, files})) s.put({pictures: pictures.map(({id, name, data, src, ref, of, loose}) => ({id, name, data, src, ref, of, loose})), files: files.map(({id, name, size, data, loose}) => ({id, name, size, data, loose}))}, key)
  else s.delete(key)
}
/** One change of the store, whole or not at all; answers whether it was made. */
async function change(f: (s: IDBObjectStore) => void | Promise<void>, name = DB): Promise<boolean> {
  try {
    const d = await db(name)
    if (!d) return false
    const t = d.transaction(STORE, 'readwrite')
    const ended = done(t)
    await f(t.objectStore(STORE))
    return await ended
  } catch {
    return false
  }
}

/** This bot's waiting pictures and files: null when none are kept, undefined when the store cannot be read. */
export const readWaiting = (botId: string): Promise<Waiting | null | undefined> => get(botId)

/** Keeps what waits in this bot's box now; an empty box forgets what was kept. `mine`: every one this page's box has had:
 *  one that is not among them is another tab's, and stays. Answers whether the store did. */
export async function keepWaiting(botId: string, pictures: Picture[], files: WaitingFile[], mine: Set<string>, loose?: true): Promise<boolean> {
  const theirs = <T extends {id?: string}>(all: T[]) => all.filter((x) => !mine.has(x.id ?? ''))
  let any = false
  const ok = await change(async (s) => {
    const w = await read(s, botId)
    const all = {pictures: [...pictures.map((x) => ({...x, loose})), ...theirs(w.pictures)], files: [...files.map((x) => ({...x, loose})), ...theirs(w.files)]}
    any = some(all)
    put(s, botId, all)
  })
  // The rail's Draft mark (drafts.ts useHasWords) reads this flag, not the store.
  if (ok) markWaiting(botId, any)
  return ok
}

/** These are in no tab's box any more (own-draft.ts settle). */
export async function letGoOf(botId: string, ids: string[]): Promise<boolean> {
  const not = <T extends {id?: string; loose?: true}>(all: T[]) => all.filter((x) => x.loose || !ids.includes(x.id ?? ''))
  let any = false
  const ok = await change(async (s) => {
    const w = await read(s, botId), rest = {pictures: not(w.pictures), files: not(w.files)}
    any = some(rest)
    put(s, botId, rest)
  })
  if (ok) markWaiting(botId, any)
  return ok
}

// The same for a message on its way (outbox.ts), by its own id, never a bot's.
const outKey = (id: string) => `out:${id}`
export const readOut = (id: string): Promise<Waiting | null | undefined> => get(outKey(id))
export const forgetOut = (id: string): Promise<boolean> => change((s) => put(s, outKey(id), {pictures: [], files: []}))
export const keepOut = (id: string, pictures: Picture[], files: WaitingFile[]): Promise<boolean> => change((s) => put(s, outKey(id), {pictures, files}))
// What a message's tries have come to (outbox.ts), by its id: no words, only its send key and how it went. Here and not in
// localStorage, of which each tab may read its own copy: a change here is there for every tab as soon as it is made.
const DAY_MS = 24 * 3600 * 1000
/** null: none is kept. undefined: the store cannot be read. */
export async function readTry(id: string): Promise<{sends?: Try[]} | null | undefined> {
  try {
    const d = await db(TRIES)
    if (!d) return undefined
    return await new Promise((ok) => {
      const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(id)
      r.onsuccess = () => ok((r.result as {sends?: Try[]} | undefined) ?? null)
      r.onerror = () => ok(undefined)
    })
  } catch {
    return undefined
  }
}
export const keepTry = (id: string, what: object): Promise<boolean> => change((s) => void s.put({...what, at: Date.now()}, id), TRIES)
/** Lets go of those a day old, as a page opens. */
export const pruneTries = (): Promise<boolean> =>
  change((s) => {
    const r = s.openCursor()
    r.onsuccess = () => {
      const c = r.result
      if (!c) return
      if (!(Date.now() - (c.value as {at?: number}).at! < DAY_MS)) c.delete()
      c.continue()
    }
  }, TRIES)
/** From the bot's box to its message, in one change: they are in one of the two whatever happens. `stay`: in another tab's box too. */
export async function moveOut(botId: string, id: string, pictures: Picture[], files: WaitingFile[], stay = new Set<string>()): Promise<boolean> {
  const gone = new Set([...pictures, ...files].map((x) => x.id).filter((x) => !stay.has(x ?? '')))
  const not = <T extends {id?: string}>(all: T[]) => all.filter((x) => !gone.has(x.id))
  let any = false
  const ok = await change(async (s) => {
    put(s, outKey(id), {pictures, files})
    const w = await read(s, botId)
    const rest = {pictures: not(w.pictures), files: not(w.files)}
    any = some(rest)
    put(s, botId, rest)
  })
  if (ok) markWaiting(botId, any)
  return ok
}
