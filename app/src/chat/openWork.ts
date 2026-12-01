// Open work (Activity, Q3 first half): the GitHub pull requests and issues the bot's replies in
// this conversation linked or cited, newest first, each once. Its state (open, merged) is not read yet.
import type {Bubble} from './useConversation'

export type OpenWork = {key: string; label: string; href: string}

// http or https, www. or not, the host in any case: each opens the same pull request or issue, and
// the row's href below is always the https://github.com/ form.
const WORK = /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/(pull|issues)\/(\d+)/gi

// Whether a whole URL is one of Open work's pull requests or issues (Library's links leave those to it).
const WHOLE = new RegExp(`^${WORK.source}(?:[/?#].*)?$`, 'i')
export const isOpenWork = (url: string) => WHOLE.test(url)

// GitHub's short form, owner/repo#123, as the bot writes in summaries. Not inside a word, a path or
// a URL, and not a bare #123 (no repo to open it in).
const REF = /(?<![\w./:@#-])([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)#(\d+)(?![\w-])/g

// Later replies first, and within a reply its last link or ref first; one named again keeps its
// newest place only. The bot's replies only: a link the person typed is not the bot's work. An
// issue's label says "issue" so it never reads like a pull request. A short ref does not say which
// it is, so its href is /issues/ (GitHub forwards a pull request's number there). GitHub numbers a
// repository's issues and pull requests from one counter, so the key is repository and number alone:
// /issues/12, /pull/12 and #12 there are one row, labelled and linked as its newest place says.
export function openWork(bubbles: Bubble[]): OpenWork[] {
  const seen = new Set<string>()
  const out: OpenWork[] = []
  for (const b of [...bubbles].reverse()) {
    if (b.role !== 'assistant') continue
    const found = [
      ...[...b.text.matchAll(WORK)].map((m) => ({at: m.index ?? 0, owner: m[1], repo: m[2], kind: m[3].toLowerCase(), n: m[4]})),
      ...[...b.text.matchAll(REF)].map((m) => ({at: m.index ?? 0, owner: m[1], repo: m[2], kind: 'ref', n: m[3]})),
    ].sort((x, y) => y.at - x.at)
    for (const {owner, repo, kind, n} of found) {
      const num = Number(n)
      const key = `${owner}/${repo}#${num}`.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      if (kind === 'ref') {
        out.push({key, label: `${owner}/${repo} #${num}`, href: `https://github.com/${owner}/${repo}/issues/${num}`})
        continue
      }
      const issue = kind === 'issues'
      out.push({
        key,
        label: `${owner}/${repo} ${issue ? 'issue ' : ''}#${num}`,
        href: `https://github.com/${owner}/${repo}/${issue ? 'issues' : 'pull'}/${num}`,
      })
    }
  }
  return out
}
