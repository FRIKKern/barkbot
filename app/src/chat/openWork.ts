// Open work (Activity, Q3 first half): the GitHub pull requests the bot's replies in this
// conversation linked, newest first, each once. Its state (open, merged) is not read yet.
import type {Bubble} from './useConversation'

export type OpenWork = {key: string; label: string; href: string}

// http or https, www. or not, the host in any case: each opens the same pull request, and the
// row's href below is always the https://github.com/ form.
const PULL = /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/pull\/(\d+)/gi

// Later replies first, and within a reply its last link first; a pull request named again keeps
// its newest place only. The bot's replies only: a link the person typed is not the bot's work.
export function openWork(bubbles: Bubble[]): OpenWork[] {
  const seen = new Set<string>()
  const out: OpenWork[] = []
  for (const b of [...bubbles].reverse()) {
    if (b.role !== 'assistant') continue
    for (const m of [...b.text.matchAll(PULL)].reverse()) {
      const [, owner, repo, n] = m
      const key = `${owner}/${repo}#${Number(n)}`.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push({key, label: `${owner}/${repo} #${Number(n)}`, href: `https://github.com/${owner}/${repo}/pull/${Number(n)}`})
    }
  }
  return out
}
