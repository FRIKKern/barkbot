// Check for updates: the build the server runs, compared with the build this page was loaded from
// (both __BARKBOT_VERSION__, vite.config.ts). A tab left open while a newer BarkBot was deployed runs
// old code; this says so, so the page can offer Reload. Reads nothing from Barkpark.
import {createServerFn} from '@tanstack/react-start'

/** The build the server runs, or null when its build had none. Takes no input. */
export const serverBuild = createServerFn({method: 'GET'}).handler(async (): Promise<string | null> => __BARKBOT_VERSION__ ?? null)

/** current: the server runs this page's build; newer: it runs `build`; unknown: either build has
 *  no name, so nothing can be said; failed: the server could not be asked. */
export type Update = {state: 'current'} | {state: 'newer'; build: string} | {state: 'unknown'} | {state: 'failed'}

/** Ask the server which build it runs and compare it with this page's. Never throws. */
export async function checkForUpdate(): Promise<Update> {
  try {
    const build = await serverBuild()
    if (!build || !__BARKBOT_VERSION__) return {state: 'unknown'}
    return build === __BARKBOT_VERSION__ ? {state: 'current'} : {state: 'newer', build}
  } catch (e) {
    console.warn(`barkbot: could not check for updates (${(e as Error).message})`)
    return {state: 'failed'}
  }
}

/** The line an answer reads, before any Reload button. */
export function updateWords(u: Update): string {
  if (u.state === 'current') return "You're up to date"
  if (u.state === 'newer') return `A newer BarkBot is running (${u.build})`
  if (u.state === 'unknown') return 'This build has no version, so it cannot be compared'
  return 'Could not check for updates just now'
}
