// Which commit BarkBot runs, for Settings > Updates (vite.config.ts says when each part is used).
import {execFileSync} from 'node:child_process'

/** `version`: the short commit. `changes`: the subjects of the 12 newest commits in it, newest first (each is
 *  already one plain outcome line), or null when none has words. */
export type Build = {version: string; changes: string[] | null}

/** The commit checked out here (or in `cwd`), or null when git cannot say (no repository, no git): never a
 *  made-up name. One git call reads both parts, so the list is always that commit's own. */
export function readBuild(cwd = process.cwd()): Build | null {
  try {
    const out = execFileSync('git', ['-c', 'log.showSignature=false', 'log', '-12', '--format=%h%x00%s'], {cwd, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']})
    const rows = out.split('\n').filter(Boolean).map((l) => l.split('\0'))
    const version = rows[0]?.[0]
    if (!version) return null
    const changes = rows.map(([, subject]) => subject).filter((s) => s?.trim())
    return {version, changes: changes.length ? changes : null}
  } catch {
    return null
  }
}

/** `read`, asked again at most once per `ms` however often the answer is wanted, so requests cannot each start
 *  a git process. A timer ends the hold, so the answer never changes in the middle of one drawing. A read that
 *  fails after one that worked (git busy, a switch half done) keeps the last answer. */
export function holdBuild(read: () => Build | null, ms = 1000): () => Build | null {
  let last: Build | null = null
  let held = false
  return () => {
    if (held) return last
    last = read() ?? last
    held = true
    setTimeout(() => (held = false), ms).unref()
    return last
  }
}
