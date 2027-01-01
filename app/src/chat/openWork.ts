// Open work (Activity, Q3 first half): the GitHub pull requests, issues and commits the bot's replies in
// this conversation linked or cited, newest first, each once. Its state (open, merged) is not read yet.
import type {Bubble} from './useConversation'

// `bubble`: the key of the reply whose link the row keeps (its newest place), for Show in conversation.
export type OpenWork = {key: string; label: string; href: string; kind: 'pull' | 'issue' | 'commit'; bubble: string}

// http or https, www. or not, the host in any case: each opens the same pull request or issue, and
// the row's href below is always the https://github.com/ form.
const WORK = /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/(pull|issues)\/(\d+)/gi

// A commit the bot pushed and linked: .../owner/repo/commit/<7 to 40 hex>. A commit inside a pull
// request's page is /pull/12/commits/<sha>, which this does not match: WORK keeps it that pull's row.
const COMMIT = /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/commit\/([0-9a-f]{7,40})(?![0-9a-z])/gi

// GitHub's short form, owner/repo#123, as the bot writes in summaries. Not inside a word, a path or
// a URL, and not a bare #123 (no repo to open it in). An _ run around it is emphasis, as a * is
// (_acme/app#11_, __acme/app#12__: GitHub owner names hold no _), unless a letter or digit sits past
// it, which joins it to a word (my_acme/app#4, acme/app#4_x). Before, _ counted as a word letter, so
// an italic ref listed nothing.
const REF = /(?<![A-Za-z0-9./:@#-]_*)([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)#(\d+)(?!_*[A-Za-z0-9-])/g

// A URL's own text, blanked before REF reads a reply (same length, so every find keeps its place): its
// look-behind keeps a ref out of a URL's path, but not out of a query or a ~ folder, so
// https://example.com/?repo=acme/app#4 or https://example.edu/~acme/app#4 listed acme/app #4, an
// issue the reply never named. A URL runs to white space or < > within its own table cell.
const URL_TEXT = /https?:\/\/[^\s<>]+/gi
// As in blocks.ts, a header and rule start a table. Give each divider one space so a URL in the
// first cell cannot hide a ref in the next. Pipes in code, escaped pipes and ordinary URLs stay put.
const ROW = /^\s*\|.*\|\s*$/
const RULE = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/
const PIECE = /(`+).+?\1(?!`)|\\.|\|/g
function outsideUrls(text: string) {
  if (text.includes('|') && /https?:\/\//i.test(text)) {
    const lines = text.split(/(\r\n?|\n)/) // keep the line ends so offsets still match the full links
    let table = false
    for (let i = 0; i < lines.length; i += 2) {
      table = ROW.test(lines[i]) && (table || RULE.test(lines[i + 2] ?? ''))
      if (table) lines[i] = lines[i].replace(PIECE, (part) => part === '|' ? ' ' : part)
    }
    text = lines.join('')
  }
  return text.replace(URL_TEXT, (url) => ' '.repeat(url.length))
}

// Whether a link is one Open work lists (a pull request, issue or commit), so Library (links.ts)
// does not list it again.
export const isWork = (url: string) => new RegExp(`^(?:${WORK.source})`, 'i').test(url) || new RegExp(`^(?:${COMMIT.source})`, 'i').test(url)

// Later replies first, and within a reply its last link or ref first; one named again keeps its
// newest place only. The bot's replies only: a link the person typed is not the bot's work. An
// issue's label says "issue" so it never reads like a pull request. A short ref does not say which
// it is, so its href is /issues/ (GitHub forwards a pull request's number there). GitHub numbers a
// repository's issues and pull requests from one counter, so the key is repository and number alone:
// /issues/12, /pull/12 and #12 there are one row, labelled and linked as its newest place says.
// A reply's finds, read once per bubble: a bubble keeps its identity until it changes, and the
// details panel reads Open work on every change (2,000 rows; its rule comes back with task-181819113d8ac05f).
type Found = {at: number; owner: string; repo: string; kind: string; n: string}
const read = new WeakMap<Bubble, Found[]>()
function foundIn(b: Bubble): Found[] {
  const had = read.get(b)
  if (had) return had
  const found = [
    ...[...b.text.matchAll(WORK)].map((m) => ({at: m.index ?? 0, owner: m[1], repo: m[2], kind: m[3].toLowerCase(), n: m[4]})),
    ...[...b.text.matchAll(COMMIT)].map((m) => ({at: m.index ?? 0, owner: m[1], repo: m[2], kind: 'commit', n: m[3].toLowerCase()})),
    ...[...outsideUrls(b.text).matchAll(REF)].map((m) => ({at: m.index ?? 0, owner: m[1], repo: m[2], kind: 'ref', n: m[3]})),
  ].sort((x, y) => y.at - x.at)
  read.set(b, found)
  return found
}

export function openWork(bubbles: Bubble[]): OpenWork[] {
  const seen = new Set<string>()
  const out: OpenWork[] = []
  for (const b of [...bubbles].reverse()) {
    if (b.role !== 'assistant') continue
    for (const {owner, repo, kind, n} of foundIn(b)) {
      // A commit reads owner/repo @abc1234 (its first seven), once per repository and commit.
      if (kind === 'commit') {
        const short = n.slice(0, 7)
        const key = `${owner}/${repo}@${short}`.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        out.push({key, label: `${owner}/${repo} @${short}`, href: `https://github.com/${owner}/${repo}/commit/${n}`, kind: 'commit', bubble: b.key})
        continue
      }
      // The number as written, leading zeros left out (/pull/012 is #12). Not Number(n): past 2^53 it
      // rounds, so /pull/99999999999999999999 read and linked #100000000000000000000, another number.
      const num = n.replace(/^0+(?=\d)/, '')
      const key = `${owner}/${repo}#${num}`.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      if (kind === 'ref') {
        out.push({key, label: `${owner}/${repo} #${num}`, href: `https://github.com/${owner}/${repo}/issues/${num}`, kind: 'issue', bubble: b.key})
        continue
      }
      const issue = kind === 'issues'
      out.push({
        key,
        label: `${owner}/${repo} ${issue ? 'issue ' : ''}#${num}`,
        href: `https://github.com/${owner}/${repo}/${issue ? 'issues' : 'pull'}/${num}`,
        kind: issue ? 'issue' : 'pull',
        bubble: b.key,
      })
    }
  }
  return out
}
