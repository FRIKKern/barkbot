import type {ZipEntry} from './zip'

// Library's Download all holds every file it fetched in memory, then copies them once more into the
// ZIP's Blob, so the batch is capped at what a browser tab can spare twice over: 256 MiB of file
// bytes, counted as each body is read (a server's Content-Length can stop it earlier). Bytes of a file
// that fails part-way are let go and count no more. The cap also keeps every ZIP far under the 4 GB
// its 32-bit sizes allow (zip.ts). Writing the ZIP straight to disk as it arrives would lift the cap,
// but it needs a save picker opened before the first fetch, a ZIP written in order with its CRCs
// after each entry, and zip64 past 4 GB, so the batch stays in memory for now.
export const ZIP_BUDGET = 256 * 1024 * 1024
const AT_ONCE = 4
// The status line names this many files per reason, then "and N more"; MISSING.txt names them all.
const NAMED = 2
export const MISSING = 'MISSING.txt'

type Failure = 'signIn' | 'denied' | 'missing' | 'temporary' | 'other'
type File = {id: string; name: string; saveAs?: string}
type Missed = {name: string; why: Failure; place?: string}
type Result = {tooLarge: true} | {tooLarge: false; entries: ZipEntry[]; saved: number; missed: Missed[]}

function failure(status: number): Failure {
  if (status === 401) return 'signIn'
  if (status === 403) return 'denied'
  // 410 Gone is a file that is no longer there, as a 404 is (components/pictureFailure.ts, chat/version.ts).
  if (status === 404 || status === 410) return 'missing'
  // 425 Too Early asks for the request again later, as 408 and 429 do (components/pictureFailure.ts).
  if (status === 408 || status === 425 || status === 429 || status >= 500) return 'temporary'
  return 'other'
}

// A name as an entry of the ZIP: composed (NFC), with no path separator, no `..` and no control
// character, C0, DEL or C1 (U+0080 to U+009F: NEXT LINE is a line break, and CSI a terminal escape), so
// every entry unpacks as one file beside the others. A name that is a lone `.` (the folder itself when
// unpacked, so its file was lost) or nothing at all reads 'file'.
function entryName(name: string): string {
  const clean = name
    .normalize('NFC')
    .replace(/[\p{Cc}/\\]/gu, '-')
    .replace(/\.{2,}/g, '-')
  return clean && clean !== '.' ? clean : 'file'
}

const sameAs = (name: string) => name.toLowerCase()

// Unique ZIP names, as case-insensitive filesystems (macOS, Windows) compare them: a file keeps its
// own name when no earlier file or reserved name has it in any case, else it reads "name (2).ext",
// the first number no name already takes.
export function zipNames(names: string[], reserved: string[] = []): string[] {
  const cleaned = names.map(entryName)
  const taken = new Set(reserved.map(sameAs))
  const own = cleaned.map((name) => {
    if (taken.has(sameAs(name))) return null
    taken.add(sameAs(name))
    return name
  })
  return own.map((name, i) => {
    if (name !== null) return name
    const full = cleaned[i]
    const dot = full.lastIndexOf('.')
    const [stem, ext] = dot > 0 ? [full.slice(0, dot), full.slice(dot)] : [full, '']
    let k = 2
    while (taken.has(sameAs(`${stem} (${k})${ext}`))) k++
    const numbered = `${stem} (${k})${ext}`
    taken.add(sameAs(numbered))
    return numbered
  })
}

const REASON: Record<Failure, string> = {
  signIn: 'Sign in to Barkpark again, then try Download all again.',
  denied: 'You don’t have permission to download this file.',
  missing: 'This file is no longer available.',
  other: 'Barkpark refused this file.',
  temporary: 'Could not be fetched right now. Try Download all again.',
}

export async function gatherLibraryFiles(
  files: File[],
  urlFor: (id: string) => string | null,
  progress: (done: number) => void,
  budget = ZIP_BUDGET,
  filter?: string,
): Promise<Result> {
  const got: (Uint8Array | null)[] = files.map(() => null)
  const why: (Failure | null)[] = files.map(() => null)
  const stop = new AbortController()
  // Bytes the servers said they would send, and bytes read and kept.
  let said = 0
  let held = 0
  let next = 0
  let done = 0
  const over = () => {
    stop.abort()
    throw new Error('Too large')
  }
  // A body read chunk by chunk, so the cap holds while it arrives. Stopping cancels every body in flight.
  const read = async (response: Response): Promise<Uint8Array> => {
    const reader = response.body?.getReader()
    if (!reader) return new Uint8Array(0)
    const cancel = () => void reader.cancel().catch(() => {})
    stop.signal.addEventListener('abort', cancel)
    const chunks: Uint8Array[] = []
    let size = 0
    try {
      for (;;) {
        const {done: end, value} = await reader.read()
        if (stop.signal.aborted) throw new Error('Stopped')
        if (end) break
        chunks.push(value)
        size += value.length
        held += value.length
        if (held > budget) over()
      }
    } catch (error) {
      held -= size
      throw error
    } finally {
      stop.signal.removeEventListener('abort', cancel)
    }
    if (chunks.length === 1) return chunks[0]
    const bytes = new Uint8Array(size)
    let at = 0
    for (const chunk of chunks) {
      bytes.set(chunk, at)
      at += chunk.length
    }
    return bytes
  }
  const worker = async () => {
    while (!stop.signal.aborted && next < files.length) {
      const i = next++
      let claim = 0
      try {
        const url = urlFor(files[i].id)
        if (!url) {
          why[i] = 'missing'
          continue
        }
        const response = await fetch(url, {signal: stop.signal})
        if (!response.ok) {
          why[i] = failure(response.status)
          void response.body?.cancel().catch(() => {})
          continue
        }
        claim = Number(response.headers.get('content-length')) || 0
        said += claim
        if (said > budget) over()
        got[i] = await read(response)
      } catch {
        said -= claim
        if (!stop.signal.aborted) why[i] = 'temporary'
      } finally {
        if (!stop.signal.aborted) progress(++done)
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(AT_ONCE, files.length)}, worker))
  if (stop.signal.aborted) return {tooLarge: true}

  const missed: Missed[] = []
  const kept: ZipEntry[] = []
  // Count equal Library labels across the whole selection, including copies that made it into the ZIP.
  // A separate accent reads like one built into the letter. Keep the original spelling in both reports.
  const labels = files.map(({name}) => name.normalize('NFC'))
  const totals = new Map<string, number>()
  for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + 1)
  const seen = new Map<string, number>()
  files.forEach(({name, saveAs}, i) => {
    const label = labels[i]
    const at = (seen.get(label) ?? 0) + 1
    seen.set(label, at)
    const failed = why[i]
    const bytes = got[i]
    if (failed) {
      const miss: Missed = {name, why: failed}
      const total = totals.get(label)!
      if (total > 1) miss.place = ` (${at} of ${total} in Library order)`
      missed.push(miss)
    } else if (bytes) kept.push({name: saveAs ?? name, bytes})
  })
  if (kept.length === 0) return {tooLarge: false, entries: [], saved: 0, missed}
  const names = zipNames(kept.map((entry) => entry.name), missed.length ? [MISSING] : [])
  const entries: ZipEntry[] = kept.map((entry, i) => ({name: names[i], bytes: entry.bytes}))
  const lines = missed.map(({name, why, place = ''}) => `${JSON.stringify(name)}${place}: ${filter ? REASON[why].replace('Download all again.', `Download all again under ${filter}.`) : REASON[why]}`)
  if (missed.length) entries.push({name: MISSING, bytes: new TextEncoder().encode(`${filter ? `Library filter: ${filter}\n` : ''}These files from the Library are not in this ZIP:\n\n${lines.join('\n')}\n`)})
  return {tooLarge: false, entries, saved: kept.length, missed}
}

export const fileCount = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`

// The first names, then how many more: “a.txt”, “b.txt” and 3 more.
function someNames(names: Missed[]): string {
  const shown = names.slice(0, NAMED).map(({name, place = ''}) => `“${name}”${place}`).join(', ')
  return names.length > NAMED ? `${shown} and ${names.length - NAMED} more` : shown
}

export const TOO_LARGE =
  'Too large to save as one ZIP: Download all builds the ZIP in this tab’s memory, so it stops at 256 MiB of files. Show only Pictures or Files to download fewer at once, or open files one by one.'

export function libraryDownloadMessage(result: Result, total: number, retry = 'Try Download all again.'): {text: string; visible: boolean} {
  if (result.tooLarge) return {text: TOO_LARGE, visible: true}
  const {saved, missed} = result
  if (saved === total) return {text: `Download started for ${fileCount(saved)}.`, visible: false}

  const named = (kind: Failure) => missed.filter((m) => m.why === kind)
  const [signIn, denied, missing, other, temporary] = (['signIn', 'denied', 'missing', 'other', 'temporary'] as const).map(named)
  const lines = [saved ? `Download started for ${saved} of ${fileCount(total)}.` : 'No files downloaded.']
  if (signIn.length) lines.push(`Sign in to Barkpark again to download ${someNames(signIn)}.`)
  if (denied.length) lines.push(`You don’t have permission to download ${someNames(denied)}.`)
  if (missing.length) lines.push(`${someNames(missing)} ${missing.length === 1 ? 'is' : 'are'} no longer available.`)
  if (other.length) lines.push(`Barkpark refused ${someNames(other)}.`)
  if (temporary.length) lines.push(`${someNames(temporary)} could not be fetched right now. ${retry}`)
  if (saved && missed.length) lines.push(`See ${MISSING} in the ZIP for details.`)
  return {text: lines.join(' '), visible: true}
}

// What each bot's Download all is doing and what it last said, kept for as long as this page is open and not in the panel that
// asked (components/Details.tsx): another bot picked makes the panel anew while the files are still on their way, and with it
// went how far it was, that it was on at all, and how it ended. Written by a press only, so the server's is always empty.
type Getting = {done: number; of: number}
const getting = new Map<string, Getting>()
const notes = new Map<string, string>()
const read = new Set<string>()
let told = {event: 0, text: ''}
const ears = new Set<() => void>()
const tell = () => ears.forEach((hear) => hear())

export function hearDownloads(hear: () => void): () => void {
  ears.add(hear)
  return () => void ears.delete(hear)
}
/** How far this bot's download is; undefined while none is on. */
export const gettingOf = (bot: string): Getting | undefined => getting.get(bot)
/** The line under this bot's Library about its last download, if it had one to show. */
export const noteOf = (bot: string): string | undefined => notes.get(bot)
/** The last thing any download said, for a screen reader; `event` counts, so the same words again are news again. */
export const lastTold = () => told

export function setGetting(bot: string, now: Getting | null) {
  if (now) getting.set(bot, now)
  else getting.delete(bot)
  tell()
}
export function sayDownload(bot: string, text: string, visible: boolean) {
  told = {event: told.event + 1, text}
  read.delete(bot)
  if (visible) notes.set(bot, text)
  else notes.delete(bot)
  tell()
}
/** This bot's line has been on show. */
export function noteRead(bot: string) {
  if (notes.has(bot)) read.add(bot)
}
/** This bot is the open one now: the others' lines that have been on show go, as they always did with their panel. One that nobody has seen waits. */
export function dropRead(open: string) {
  for (const bot of read) {
    if (bot === open) continue
    notes.delete(bot)
    read.delete(bot)
  }
}
