// The pictures and files waiting in a bot's composer, kept in this browser by bot id (IndexedDB:
// their bytes are too big for localStorage), so a reload or a restart finds them in the box, in
// order, beside the words (barkbot.draft.<bot id>). A send or a remove that empties the box forgets
// them. Every call is guarded: a store that cannot be opened keeps nothing and finds nothing.
import type {Picture, WaitingFile} from '../components/Composer'

export type Waiting = {pictures: Picture[]; files: WaitingFile[]}
// A picture is kept as its bytes and its type; its data URL is drawn again from them on read.
type KeptPicture = {name: string; data: string; type?: string}

const DB = 'barkbot.waiting'
const STORE = 'waiting'

let opened: Promise<IDBDatabase | null> | null = null
function db(): Promise<IDBDatabase | null> {
  opened ??= new Promise((done) => {
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => {
        // Another tab (or a test) deleting the store: let it, and open again on the next call.
        req.result.onversionchange = () => {
          req.result.close()
          opened = null
        }
        done(req.result)
      }
      req.onerror = () => done(null)
      req.onblocked = () => done(null)
    } catch {
      done(null)
    }
  })
  return opened
}

async function run<T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const d = await db()
    if (!d) return null
    return await new Promise<T | null>((done) => {
      try {
        const req = ask(d.transaction(STORE, mode).objectStore(STORE))
        req.onsuccess = () => done(req.result)
        req.onerror = () => done(null)
      } catch {
        done(null)
      }
    })
  } catch {
    return null
  }
}

/** Keeps what waits in `botId`'s box now; an empty box forgets what was kept. */
export function keepWaiting(botId: string, {pictures, files}: Waiting) {
  if (!pictures.length && !files.length) return void run('readwrite', (s) => s.delete(botId))
  const kept: KeptPicture[] = pictures.map((p) => ({name: p.name, data: p.data, type: /^data:([^;,]+)/.exec(p.src ?? '')?.[1]}))
  const plain: WaitingFile[] = files.map((f) => ({name: f.name, size: f.size, data: f.data}))
  void run('readwrite', (s) => s.put({pictures: kept, files: plain}, botId))
}

/** What waited in `botId`'s box when it was last kept, or null if nothing did (or the store is shut). */
export async function readWaiting(botId: string): Promise<Waiting | null> {
  const v = (await run('readonly', (s) => s.get(botId))) as {pictures?: unknown; files?: unknown} | null | undefined
  if (!v || !Array.isArray(v.pictures) || !Array.isArray(v.files)) return null
  const pictures: Picture[] = (v.pictures as KeptPicture[])
    .filter((p) => typeof p?.name === 'string' && typeof p.data === 'string')
    .map((p) => ({name: p.name, data: p.data, src: p.type ? `data:${p.type};base64,${p.data}` : undefined}))
  const files = (v.files as WaitingFile[]).filter((f) => typeof f?.name === 'string' && typeof f.size === 'string')
  return pictures.length || files.length ? {pictures, files} : null
}
