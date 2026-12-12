import type {ZipEntry} from './zip'

// Match the store-only ZIP writer's 32-bit sizes and offsets.
const ZIP_LIMIT = 0xffffffff
const AT_ONCE = 4

type Failure = 'signIn' | 'denied' | 'missing' | 'temporary' | 'other'
type File = {id: string; name: string}
type Result =
  | {tooLarge: true}
  | {tooLarge: false; entries: ZipEntry[]; failures: Partial<Record<Failure, number>>}

function failure(status: number): Failure {
  if (status === 401) return 'signIn'
  if (status === 403) return 'denied'
  if (status === 404) return 'missing'
  if (status === 408 || status === 429 || status >= 500) return 'temporary'
  return 'other'
}

export async function gatherLibraryFiles(files: File[], urlFor: (id: string) => string | null, progress: (done: number) => void): Promise<Result> {
  const got: (ZipEntry | null)[] = files.map(() => null)
  const failures: Partial<Record<Failure, number>> = {}
  const enc = new TextEncoder()
  const stop = new AbortController()
  // 22 bytes for the ZIP end record. Track lengths reported by the server and bytes read.
  let said = 22
  let held = 22
  let next = 0
  let done = 0
  const count = (kind: Failure) => { failures[kind] = (failures[kind] ?? 0) + 1 }
  const worker = async () => {
    while (!stop.signal.aborted && next < files.length) {
      const i = next++
      const {id, name} = files[i]
      try {
        const url = urlFor(id)
        if (!url) {
          count('missing')
          continue
        }
        const response = await fetch(url, {signal: stop.signal})
        if (!response.ok) {
          count(failure(response.status))
          continue
        }
        // A local header and a central record, each with the name.
        const head = 76 + 2 * enc.encode(name).length
        said += head + (Number(response.headers.get('content-length')) || 0)
        if (said > ZIP_LIMIT) return stop.abort()
        const bytes = new Uint8Array(await response.arrayBuffer())
        held += head + bytes.length
        if (held > ZIP_LIMIT) return stop.abort()
        got[i] = {name, bytes}
      } catch {
        if (!stop.signal.aborted) count('temporary')
      } finally {
        if (!stop.signal.aborted) progress(++done)
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(AT_ONCE, files.length)}, worker))
  if (stop.signal.aborted) return {tooLarge: true}
  return {tooLarge: false, entries: got.filter((entry): entry is ZipEntry => entry !== null), failures}
}

export const fileCount = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`

export function libraryDownloadMessage(result: Result, total: number): {text: string; visible: boolean} {
  if (result.tooLarge) return {text: 'Too large to save as one zip (over 4 GB)', visible: true}
  const {entries, failures: {signIn, denied, missing, temporary, other}} = result
  const saved = entries.length
  if (saved === total) return {text: `Download started for ${fileCount(saved)}.`, visible: false}

  const lines = [saved ? `Download started for ${saved} of ${fileCount(total)}.` : 'No files downloaded.']
  if (signIn) lines.push(`Sign in to Barkpark again to download ${fileCount(signIn)}.`)
  if (denied) lines.push(`You don’t have permission to download ${fileCount(denied)}.`)
  if (missing) lines.push(`${fileCount(missing)} ${missing === 1 ? 'is' : 'are'} no longer available.`)
  if (other) lines.push(`Barkpark refused ${fileCount(other)}.`)
  if (temporary) lines.push(`${fileCount(temporary)} could not be fetched right now. Try Download all again.`)
  return {text: lines.join(' '), visible: true}
}
