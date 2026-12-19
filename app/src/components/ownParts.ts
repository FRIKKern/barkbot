// Your own message, read into words and code boxes (OwnText.tsx). Lines between a ``` line and its
// closing line show in a reply's code box (CodeBlock.tsx); an unclosed fence stays words. A fence
// closes only on a line of its own with at least as many backticks, as a reply's does
// (components/blocks.ts): a ``` block shown inside a ```` fence is code, and a ```js line opens no
// close. Before, any line starting with ``` closed it, so a ```` fence ended at the ``` block inside
// it and its own closing ```` line opened a new box. No imports, so scripts/own-fences.test.mjs runs it.
export type Part = {kind: 'p'; text: string} | {kind: 'pre'; text: string; lang?: string}

// A ``` line with another backtick after its mark opens no fence, as in a reply (blocks.ts FENCE; CommonMark:
// a backtick fence's info string holds no backtick): "```npm test``` fails with:" is words. Before, it opened
// a box, so its words were lost (only "npm" stayed, as the box's language) and a later ``` block's opening
// line closed it, which left that block's code as words and its closing line unpaired.
const FENCE = /^\s*(`{3,})(?=[^`]*$)/
const closes = (mark: string, line: string) => {
  const end = /^\s*(`{3,})\s*$/.exec(line)?.[1]
  return !!end && end.length >= mark.length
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
    const mark = FENCE.exec(lines[i])?.[1]
    const end = mark ? lines.findIndex((l, k) => k > i && closes(mark, l)) : -1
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
