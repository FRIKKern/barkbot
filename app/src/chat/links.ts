// Library's web links: the pages the bot's replies in this conversation linked, as a bare https URL,
// <https://...> or [words](url). Named by the link's words, else by host and path. The pull requests,
// issues and commits Open work lists (openWork.ts) are left out, so a link never shows twice.
import {isWork} from './openWork'

export type WebLink = {key: string; name: string; href: string}

// [words](url), then <url>, then a bare url. A bare one ends before a space, a bracket or a quote, and
// its trailing sentence marks are not part of it. Both a [words](url) address and a bare one keep a
// balanced (...) inside them, as in wiki/Foo_(bar); a ) with no ( of its own in the address closes
// the text around it, so (see https://example.com/a) leaves it out.
const LINK =
  /\[([^\]\n]*)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)|<(https?:\/\/[^\s>]+)>|(https?:\/\/(?:[^\s<>()[\]"'`]|\([^\s<>()[\]"'`]*\))+)/gi

// One message's links in the order written. A markdown link's words lose their emphasis marks.
// Library (Details.tsx) takes them from the bot's replies only and keeps each link's newest place.
export function linksIn(text: string): WebLink[] {
  const out: WebLink[] = []
  for (const m of text.matchAll(LINK)) {
    const raw = m[2] ?? m[3] ?? m[4].replace(/[.,;:!?]+$/, '')
    if (isWork(raw)) continue
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      continue
    }
    const words = (m[1] ?? '').replace(/[*_`~]/g, '').trim()
    const place = `${url.host.replace(/^www\./i, '')}${url.pathname.replace(/\/+$/, '')}`
    out.push({key: url.href, name: words || place, href: url.href})
  }
  return out
}
