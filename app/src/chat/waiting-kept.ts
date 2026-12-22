// Pictures and files waiting in a bot's composer, kept in this browser by bot id (IndexedDB
// barkbot-waiting, one record per bot), so a reload or a restart finds them back in the box, in
// order, beside the words drafts.ts keeps. The box holds four at most of 3 MB each, so a record is
// small enough. Sending or removing them forgets them (an empty box keeps nothing), and the rail's
// Draft flag (drafts.ts markWaiting) follows. Those of a message on its way stand here too, under
// the message's own id, until it is taken (outbox.ts). A store that cannot be opened, read or written keeps
// nothing and says nothing: the box then works as before.
import type {Picture, WaitingFile} from '../components/Attachments'
import {markWaiting} from './drafts'

export type Waiting = {pictures: Picture[]; files: WaitingFile[]}

const DB = 'barkbot-waiting'
const STORE = 'waiting'
let opened: Promise<IDBDatabase | null> | null = null

function db(): Promise<IDBDatabase | null> {
  return (opened ??= new Promise<IDBDatabase | null>((ok) => {
    try {
      const r = window.indexedDB.open(DB, 1)
      r.onupgradeneeded = () => r.result.createObjectStore(STORE)
      r.onsuccess = () => {
        const d = r.result
        // Another tab (or a check) removing the store is not held up by this page.
        d.onversionchange = () => {
          d.close()
          opened = null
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
  new Promise<void>((ok) => {
    t.oncomplete = () => ok()
    t.onerror = () => ok()
    t.onabort = () => ok()
  })

async function get(key: string): Promise<Waiting | null> {
  try {
    const d = await db()
    if (!d) return null
    const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    const got = await new Promise<unknown>((ok) => {
      r.onsuccess = () => ok(r.result)
      r.onerror = () => ok(null)
    })
    const w = got as Partial<Waiting> | null | undefined
    const pics = w?.pictures
    const fs = w?.files
    const pictures = Array.isArray(pics) ? pics.filter((p) => typeof p?.name === 'string' && typeof p?.data === 'string') : []
    const files = Array.isArray(fs) ? fs.filter((f) => typeof f?.name === 'string' && typeof f?.size === 'string') : []
    return pictures.length || files.length ? {pictures, files} : null
  } catch {
    return null
  }
}

/** Keeps them under `key`, none forgets it; answers whether there were any, or null when the store cannot be written. */
async function put(key: string, pictures: Picture[], files: WaitingFile[]): Promise<boolean | null> {
  try {
    const d = await db()
    if (!d) return null
    const t = d.transaction(STORE, 'readwrite')
    const s = t.objectStore(STORE)
    const any = pictures.length > 0 || files.length > 0
    if (any) s.put({pictures: pictures.map(({name, data, src}) => ({name, data, src})), files: files.map(({name, size, data}) => ({name, size, data}))}, key)
    else s.delete(key)
    await done(t)
    return any
  } catch {
    return null
  }
}

/** This bot's waiting pictures and files, or null when none are kept or the store cannot be read. */
export const readWaiting = (botId: string): Promise<Waiting | null> => get(botId)

/** Keeps what waits in this bot's box now; an empty box forgets what was kept. */
export async function keepWaiting(botId: string, pictures: Picture[], files: WaitingFile[]): Promise<void> {
  const any = await put(botId, pictures, files)
  // The rail's Draft mark (drafts.ts useHasWords) reads this flag, not the store.
  if (any !== null) markWaiting(botId, any)
}

// The same for a message on its way (outbox.ts), by its own id, never a bot's.
const outKey = (id: string) => `out:${id}`
export const readOut = (id: string): Promise<Waiting | null> => get(outKey(id))
export const keepOut = (id: string, pictures: Picture[], files: WaitingFile[]): Promise<unknown> => put(outKey(id), pictures, files)
export const forgetOut = (id: string): Promise<unknown> => put(outKey(id), [], [])
