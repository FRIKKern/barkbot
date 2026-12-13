// Check for updates: the build the server runs, compared with the build this page was loaded from
// (both __BARKBOT_VERSION__, vite.config.ts). A tab left open while a newer BarkBot was deployed runs
// old code; this says so, so the page can offer Reload. Reads nothing from Barkpark.
//
// The server answers GET /api/version (routes/api/version.ts) with {build}. A check that fails says
// which kind of failure it was, so the line can say whether pressing again can help:
//   offline, unavailable (no answer, a timeout, 408, 429, 5xx, an answer that is not the version)
//                                      for now: Check for updates again
//   unauthorized (401)                 the sign-in in front of BarkBot ended: sign in again
//   forbidden (403)                    refused for good: pressing again does not help
//   not-found (404)                    the server has no version check, so it runs another build: Reload

/** The address the check asks. */
export const VERSION_PATH = '/api/version'
/** How long a check waits for the server before it says the server did not answer. */
export const CHECK_MS = 10_000

export type Failure = 'offline' | 'unavailable' | 'unauthorized' | 'forbidden' | 'not-found'

/** current: the server runs this page's build; newer: it runs `build`; unknown: either build has
 *  no name, so nothing can be said; failed: the server could not be asked, and why. */
export type Update = {state: 'current'} | {state: 'newer'; build: string} | {state: 'unknown'} | {state: 'failed'; why: Failure}

/** What an HTTP status that is not ok says about the check: lasting (401, 403, 404, other 4xx) or for now. */
export function failureOf(status: number): Failure {
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 404 || status === 410) return 'not-found'
  return 'unavailable'
}

/** Ask the server which build it runs and compare it with this page's (`ours`). Never throws. */
export async function checkForUpdate(ours: string | null = __BARKBOT_VERSION__, get: typeof fetch = fetch): Promise<Update> {
  let res: Response
  try {
    res = await get(VERSION_PATH, {cache: 'no-store', credentials: 'same-origin', headers: {accept: 'application/json'}, signal: AbortSignal.timeout(CHECK_MS)})
  } catch (e) {
    console.warn(`barkbot: could not check for updates (${(e as Error).message})`)
    return {state: 'failed', why: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'unavailable'}
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {})
    console.warn(`barkbot: could not check for updates (HTTP ${res.status})`)
    return {state: 'failed', why: failureOf(res.status)}
  }
  let build: unknown
  try {
    ;({build} = (await res.json()) as {build?: unknown})
  } catch {
    // A 200 that is not the version (a proxy's page in front of BarkBot): nothing lasting is known.
    console.warn('barkbot: could not check for updates (the answer was not the version)')
    return {state: 'failed', why: 'unavailable'}
  }
  if (build !== null && typeof build !== 'string') return {state: 'failed', why: 'unavailable'}
  if (!build || !ours) return {state: 'unknown'}
  return build === ours ? {state: 'current'} : {state: 'newer', build}
}

/** The line an answer reads, before any Reload or Sign in again button. */
export function updateWords(u: Update): string {
  if (u.state === 'current') return "You're up to date"
  if (u.state === 'newer') return `A newer BarkBot is running (${u.build})`
  if (u.state === 'unknown') return 'This build has no version, so it cannot be compared'
  if (u.why === 'offline') return "You're offline. Check for updates again when you're back online"
  if (u.why === 'unavailable') return "BarkBot's server did not answer just now. Check for updates again in a moment"
  if (u.why === 'unauthorized') return 'Your sign-in has ended, so updates could not be checked. Sign in again'
  if (u.why === 'forbidden') return "BarkBot's server refused the update check (403). Checking again will not help; ask whoever runs it for access"
  return "BarkBot's server has no update check (404), so it runs another build. Reload to load it"
}
