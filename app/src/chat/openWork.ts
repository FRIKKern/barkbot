// Open work (Activity, Q3 first half): the GitHub pull requests and issues the bot's replies in
// this conversation linked or cited, newest first, each once. Its state (open, merged) is not read yet.
import type {Bubble} from './useConversation'

export type OpenWork = {key: string; label: string; href: string}

// http or https, www. or not, the host in any case: each opens the same pull request or issue, and
// the row's href below is always the https://github.com/ form.
const WORK = /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/(pull|issues)\/(\d+)/gi

// Later replies first, and within a reply its last link first; one named again keeps its newest
// place only. The bot's replies only: a link the person typed is not the bot's work. An issue's
// label says "issue" so it never reads like a pull request.
export function openWork(bubbles: Bubble[]): OpenWork[] {
  const seen = new Set<string>()
  const out: OpenWork[] = []
  for (const b of [...bubbles].reverse()) {
    if (b.role !== 'assistant') continue
    for (const m of [...b.text.matchAll(WORK)].reverse()) {
      const [, owner, repo, kindRaw, n] = m
      const issue = kindRaw.toLowerCase() === 'issues'
      const num = Number(n)
      const key = `${owner}/${repo}${issue ? '/issues' : ''}#${num}`.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        key,
        label: `${owner}/${repo} ${issue ? 'issue ' : ''}#${num}`,
        href: `https://github.com/${owner}/${repo}/${issue ? 'issues' : 'pull'}/${num}`,
      })
    }
  }
  return out
}
