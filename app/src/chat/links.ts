// Library's links: the web pages the bot's replies in this conversation linked, newest first, each
// once. A reply's [words](url), <url> and bare http(s) URLs count; a link the person typed does not,
// and a GitHub pull request or issue is Open work's (openWork.ts), so it is not repeated here.
import type {Bubble} from './useConversation'
import {isWork} from './openWork'

export type WebLink = {key: string; name: string; href: string; bubble: string}

// One pass, left to right, so a markdown or angle link's URL is not also read as a bare one.
const LINK = /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)|<(https?:\/\/[^\s>]+)>|(https?:\/\/[^\s<>"'`()[\]{}]+)/gi

// Its link words, else host and path ("example.org/a"; "example.com" for the root).
function named(words: string, url: URL) {
  const w = words.trim()
  if (w) return w
  const path = url.pathname === '/' ? '' : url.pathname.replace(/\/$/, '')
  return `${url.host.replace(/^www\./i, '')}${path}`
}

// Later replies first, and within a reply its last link first; one named again keeps its newest place.
export function webLinks(bubbles: Bubble[]): WebLink[] {
  const seen = new Set<string>()
  const out: WebLink[] = []
  for (const b of [...bubbles].reverse()) {
    if (b.role !== 'assistant') continue
    const found = [...b.text.matchAll(LINK)].reverse()
    for (const m of found) {
      // A bare URL's closing sentence mark is the sentence's, not the link's.
      const raw = m[2] ?? m[3] ?? m[4].replace(/[.,;:!?]+$/, '')
      let url: URL
      try {
        url = new URL(raw)
      } catch {
        continue
      }
      if (isWork(url.href)) continue
      if (seen.has(url.href)) continue
      seen.add(url.href)
      out.push({key: `${b.key} l${url.href}`, name: named(m[1] ?? '', url), href: url.href, bubble: b.key})
    }
  }
  return out
}
