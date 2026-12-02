// Pictures and files waiting in a bot's composer, kept in this browser (IndexedDB) by bot id, so a
// reload or a restart finds them back in the box beside the unsent words (routes/index.tsx Home).
// At most four, as the box takes; sending or removing them forgets them. Every call is in try/catch:
// a store that cannot be opened keeps nothing, and the box works as before.
import type {Picture, WaitingFile} from '../components/Attachments'

export type Waiting = {pictures: Picture[]; files: WaitingFile[]}

const DB = 'barkbot.waiting'
const STORE = 'waiting'
const MAX = 4 // Barkpark takes four a message, pictures and files together

let opened: Promise<IDBDatabase | null> | null = null
function open(): Promise<IDBDatabase | null> {
  if (opened) return opened
  opened = new Promise((ok) => {
    try {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => r.result.createObjectStore(STORE)
      r.onsuccess = () => {
        // Another page deleting or upgrading the store: let it, and open it again on the next call.
        r.result.onversionchange = () => {
          r.result.close()
          opened = null
        }
        ok(r.result)
      }
      r.onerror = () => ok(null)
      r.onblocked = () => ok(null)
    } catch {
      ok(null)
    }
  })
  return opened
}

// One request on the store; its result, or undefined when anything fails. Calls run in the order made.
async function run(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
  try {
    const db = await open()
    if (!db) return undefined
    return await new Promise((ok) => {
      try {
        const r = act(db.transaction(STORE, mode).objectStore(STORE))
        r.onsuccess = () => ok(r.result)
        r.onerror = () => ok(undefined)
      } catch {
        ok(undefined)
      }
    })
  } catch {
    return undefined
  }
}

/** What waits for this bot, in order; nothing when none is kept or the store cannot be read. */
export async function getWaiting(botId: string): Promise<Waiting> {
  const v = (await run('readonly', (s) => s.get(botId))) as Partial<Waiting> | undefined
  const p: unknown = v?.pictures
  const f: unknown = v?.files
  const pictures = Array.isArray(p) ? (p as Picture[]).filter((x) => typeof x?.name === 'string' && typeof x?.data === 'string') : []
  const files = Array.isArray(f) ? (f as WaitingFile[]).filter((x) => typeof x?.name === 'string' && typeof x?.size === 'string') : []
  return {pictures: pictures.slice(0, MAX), files: files.slice(0, Math.max(0, MAX - pictures.length))}
}

/** Keeps what waits for this bot now; an empty box forgets it. */
export async function putWaiting(botId: string, {pictures, files}: Waiting): Promise<void> {
  if (!pictures.length && !files.length) return clearWaiting(botId)
  const p = pictures.slice(0, MAX)
  await run('readwrite', (s) => s.put({pictures: p, files: files.slice(0, MAX - p.length)}, botId))
}

/** Forgets what waited for this bot. */
export async function clearWaiting(botId: string): Promise<void> {
  await run('readwrite', (s) => s.delete(botId))
}
