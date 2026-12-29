// Your own message, read into words and code boxes (OwnText.tsx). Lines between a ``` line and its
// closing line show in a reply's code box (CodeBlock.tsx); an unclosed fence stays words. A fence
// closes only on a line of its own with at least as many backticks, as a reply's does
// (components/blocks.ts): a ``` block shown inside a ```` fence is code, and a ```js line opens no
// close. Before, any line starting with ``` closed it, so a ```` fence ended at the ``` block inside
// it and its own closing ```` line opened a new box. No imports, so scripts/own-fences.test.mjs runs it.
export type Part = {kind: 'p'; text: string} | {kind: 'pre'; text: string; lang?: string}

// A bare address as in Transcript.tsx MARK, including balanced (...) and [...] in a path. In your
// own words a backtick stays visible too, but outside the link. Only prose goes through here.
const ADDRESS = /(https?:\/\/)((?:[^\s<>()[\]`\u2014\u2026\u201c-\u201e\u00ab\u00bb\u060c\u061b\u061f\u06d4\u3001\u3002\u3008-\u3011\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]|\([^\s<>()`]*\)|\[(?:[^\s<>[\]`]|\[[^\s<>[\]`]*\])*\])+)/gi
const SENTENCE = /[.,;:!?'"\u2018\u2019]+$/
type Span = {kind: 'text' | 'link'; text: string}

export function ownSpans(text: string): Span[] {
  const spans: Span[] = []
  let at = 0
  for (const m of text.matchAll(ADDRESS)) {
    const before = text.slice(at, m.index)
    // As in chat/links.ts, take off only a matching closer. An unpaired final _ belongs to the URL.
    // Read the opener backwards once. A space after a long run used to make us try every suffix.
    let i = before.length
    while (i && (before[i - 1] === '"' || before[i - 1] === "'")) i--
    const marks: string[] = []
    while (i && '*_~'.includes(before[i - 1])) marks.push(before[--i])
    const close = marks.join('')
    const cut = m[2].replace(SENTENCE, '')
    const body = close && cut.endsWith(close) ? cut.slice(0, -close.length).replace(SENTENCE, '') : cut
    if (!body) continue
    const url = m[1] + body
    if (before) spans.push({kind: 'text', text: before})
    spans.push({kind: 'link', text: url})
    // Start the next literal at the end of the link, so it gets every mark we took off.
    at = m.index + url.length
  }
  if (at < text.length) spans.push({kind: 'text', text: text.slice(at)})
  return spans
}

// A ``` line with another backtick after its mark opens no fence, as in a reply (blocks.ts FENCE; CommonMark:
// a backtick fence's info string holds no backtick): "```npm test``` fails with:" is words. Before, it opened
// a box, so its words were lost (only "npm" stayed, as the box's language) and a later ``` block's opening
// line closed it, which left that block's code as words and its closing line unpaired.
const FENCE = /^\s*(`{3,})(?=[^`]*$)/
const closes = (mark: string, line: string) => {
  const end = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1]
  return !!end && end.startsWith(mark)
}
export function fenceEnd(lines: string[], i: number, tildes = false) {
  const mark = FENCE.exec(lines[i])?.[1] ?? (tildes ? /^\s*(~{3,})(?=[^~]*$)/.exec(lines[i])?.[1] : undefined)
  return mark ? lines.findIndex((l, k) => k > i && closes(mark, l)) : -1
}

// A \r\n (or lone \r) line end is a line end as \n is, as in a reply (blocks.ts). Split on \n alone, a
// Windows-ended message kept a \r on every line, so its code box's Copy gave each line a \r and the words
// before the fence ended in one; an old-Mac \r-ended message was one line, so its fence opened no code box.
export function ownParts(text: string): Part[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const out: Part[] = []
  let words: string[] = []
  const flush = () => {
    if (words.length) out.push({kind: 'p', text: words.join('\n')})
    words = []
  }
  for (let i = 0; i < lines.length; i++) {
    const end = fenceEnd(lines, i)
    if (end < 0) {
      words.push(lines[i])
      continue
    }
    flush()
    // The fence's first word names the snippet's language ("```ts", "````md"), as in a reply; a bare fence names none.
    const lang = /^\s*`{3,}(?!`)\s*([^\s`]+)/.exec(lines[i])?.[1]
    out.push({kind: 'pre', text: lines.slice(i + 1, end).join('\n'), ...(lang ? {lang} : {})})
    i = end
  }
  flush()
  return out
}
