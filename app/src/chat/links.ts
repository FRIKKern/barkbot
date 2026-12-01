// Library's links: the web pages the bot's replies in this conversation linked (a bare http(s) URL,
// <https://...>, or [words](url)), newest first, each once. Named by the link's words, else by host
// and path. GitHub pull requests and issues are Open work's (openWork.ts), so they are not repeated
// here; a link the person typed is not the bot's.
import type {Bubble} from './useConversation'
import {isOpenWork} from './openWork'

// `at`: the index of the reply in `bubbles` the link's newest place is in.
export type WebLink = {key: string; name: string; href: string; at: number}

const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|<(https?:\/\/[^\s<>]+)>|(https?:\/\/[^\s<>"'`]+)/gi

// A bare URL ends before a sentence's closing punctuation, and before a ")" or "]" it did not open.
function trimBare(url: string) {
  let u = url.replace(/[.,;:!?*_]+$/, '')
  for (const [open, close] of [['(', ')'], ['[', ']']]) {
    while (u.endsWith(close) && u.split(open).length < u.split(close).length) u = u.slice(0, -1).replace(/[.,;:!?*_]+$/, '')
  }
  return u
}

// Host and path, without www., a lone trailing slash, query or fragment: example.org/a.
function hostPath(url: URL) {
  return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/$/, '')}`
}

export function webLinks(bubbles: Bubble[]): WebLink[] {
  const seen = new Set<string>()
  const out: WebLink[] = []
  for (let at = bubbles.length - 1; at >= 0; at--) {
    const b = bubbles[at]
    if (b.role !== 'assistant' || !b.text) continue
    const found = [...b.text.matchAll(LINK)].map((m) => ({words: m[1]?.replace(/[*_`]/g, '').trim(), raw: m[2] ?? m[3] ?? trimBare(m[4])}))
    for (const {words, raw} of found.reverse()) {
      let url: URL
      try {
        url = new URL(raw)
      } catch {
        continue
      }
      if ((url.protocol !== 'https:' && url.protocol !== 'http:') || isOpenWork(url.href)) continue
      if (seen.has(url.href)) continue
      seen.add(url.href)
      out.push({key: url.href, name: words || hostPath(url), href: url.href, at})
    }
  }
  return out
}
