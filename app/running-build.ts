// Which commit BarkBot runs, for Settings > Updates (vite.config.ts says when each part is used).
import {execFileSync} from 'node:child_process'

/** `version`: the short commit. `changes`: what the newest changes to the app in it did, one line each, newest
 *  first, 12 at most (changeOf), or null when none has words. */
export type Build = {version: string; changes: string[] | null}

const CHANGES = 12
const LOOK = 50 // how many commits that touch the app are read for them: some may have no words, or the same

/** What a commit did, in words: its subject, without the name of the job it may begin with (`RESULT_ID: …`). Where
 *  the subject is that name alone, the outcome is the first paragraph under it, whole, as it may be wrapped. ''
 *  when the commit has no such words. */
function changeOf(subject: string, body: string): string {
  const own = subject.replace(/^RESULT_ID:\s*\S*\s*/i, '')
  const words = own || body.split(/\n\s*\n/).find((p) => p.trim() && !/^[\w-]+-by:/i.test(p.trim())) || '' // `…-by:` is a trailer
  return words.replace(/\s+/g, ' ').trim()
}

/** The commit checked out here (or in `cwd`), or null when git cannot say (no repository, no git): never a
 *  made-up name. The list is asked of the commit the first call named, so it is always that commit's own, also
 *  when git switches in between. A merge, or a commit that touches nothing under app/, has its name but no line;
 *  a line said twice stands once. */
export function readBuild(cwd = process.cwd()): Build | null {
  const git = (...args: string[]) => execFileSync('git', ['-c', 'log.showSignature=false', 'log', ...args], {cwd, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']})
  try {
    const [version, commit] = git('-1', '--format=%h %H').trim().split(' ')
    if (!version || !commit) return null
    const parts = git(`-${LOOK}`, '--no-merges', '-z', '--format=%s%x00%b', commit, '--', ':(top)app').split('\0') // two for each commit
    const changes = new Set<string>()
    for (let i = 0; i + 1 < parts.length && changes.size < CHANGES; i += 2) {
      const line = changeOf(parts[i], parts[i + 1])
      if (line) changes.add(line)
    }
    return {version, changes: changes.size ? [...changes] : null}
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
