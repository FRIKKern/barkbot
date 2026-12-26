// A reply's blocks, as the transcript draws them (Transcript.tsx Rich) and Share's formatted copy
// writes them (chat/share.ts): paragraphs, headings, rules, quotes, lists, tables and code blocks.
// No imports, so scripts/transcript-fences.test.mjs runs it in Node.

export type Pre = {kind: 'pre'; text: string; lang?: string}
export type Block = {kind: 'p'; text: string} | Pre | {kind: 'h'; level: 1 | 2 | 3 | 4 | 5 | 6; text: string} | {kind: 'hr'} | {kind: 'quote'; text: string} | List | {kind: 'table'; head: string[]; rows: string[][]; align: Align[]}
// A list item holds its words and the lists indented under it ("1. step" then "   - detail");
// a "- [ ] " or "- [x] " item is a task, open or done ("[ ]" anywhere else stays text). A code fence
// indented under an item ("1. Install:" then "   ```sh") is that item's code block, kept in order with its lists.
// A space or a tab follows the marker (CommonMark), as the hover preview (chat/previews.ts) and voice chat
// (chat/speak.ts) read one: before, "-\tmilk" or "1.\tInstall" drew as a paragraph with its marker in it.
// So do spaces or tabs after a task's box, as both of those take the box off: before, "- [x]\tShip" drew a
// bullet with "[x]" in its words and no box, and "- [ ]  Ship" a box with a space before its words.
export type List = {kind: 'ul' | 'ol'; start: number; items: {text: string; lists: (List | Pre)[]; done?: boolean}[]}
const ITEM = {ul: /^\s*[-*+][ \t](.*)$/, ol: /^\s*(\d+)[.)][ \t](.*)$/}
const TASK = /^\[([ xX])\][ \t]+(.*)$/
// A table: "| a | b |" lines, the first with a "|---|---|" line under it; without that line they stay text.
// A rule cell ":---" puts its column left, ":---:" centres it and "---:" puts it right, whatever its words are in. A plain
// "---" sets no side: each cell then stands on the side its own words begin, the left in English and the right in Arabic.
export type Align = 'left' | 'center' | 'right' | undefined
const align = (cell: string): Align => (cell.endsWith(':') ? (cell.startsWith(':') ? 'center' : 'right') : cell.startsWith(':') ? 'left' : undefined)
const ROW = /^\s*\|.*\|\s*$/
const RULE = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/
// A "# " to "###### " line is a heading (seven marks stay text). Spaces or tabs follow the marks (CommonMark),
// as the hover preview and voice chat read them: before, "##\tSetup" drew as a paragraph with its ## in it.
const HEAD = /^\s*(#{1,6})[ \t]+(.*?)\s*$/
// A heading's closing run of # is not its words (CommonMark): "## Title ##" reads "Title", and "### ###" is
// an empty heading. It closes only after a space or tab, so "# C#", "# foo#" and an escaped "\###" keep
// theirs. Before, the run stayed: "## Setup ##" drew, and Share's formatted copy pasted, "Setup ##".
const CLOSING = /(?<![^ \t])#+$/
// A rule is a line of three or more of one mark, -, * or _, with spaces or tabs between them or not (CommonMark):
// "---", "* * *", "___" and "- - -" all draw a line, as the hover preview already reads them (chat/previews.ts).
// Before, only an unbroken --- or *** was a rule: "* * *" and "- - -" drew a bullet with "* *" or "- -" as its
// words, and "___" or "_ _ _" a paragraph of underscores. Read before list items, so "- - -" is no item.
const HR = /^\s*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/
// A run of ">" lines is one quote, each line losing one ">" and the space after it (">text" too);
// ">> inner" keeps "> inner", a quote in the quote. A ">" mid-line stays text.
const QUOTE = /^\s*> ?(.*)$/
// A row parts at its pipes, but not at one inside a `code` span or after a backslash; "\|" shows as "|".
const PIECE = /(`+).+?\1(?!`)|\\.|[^|]|\|/g
const cells = (line: string) => {
  const out = ['']
  for (const [piece] of line.trim().slice(1, -1).matchAll(PIECE)) {
    if (piece === '|') out.push('')
    else out[out.length - 1] += piece
  }
  return out.map((c) => c.replace(/\\\|/g, '|').trim())
}
// A code fence opens on a line of ``` or ~~~ (or more of either) and closes only on a line of its own
// with at least as many of the same mark, as voice chat (chat/speak.ts) and the hover preview
// (chat/previews.ts) close one: a ``` block shown inside a ```` fence, or a ``` line inside a ~~~ fence,
// is code. One with no closing line runs to the reply's end.
// A ``` line with another backtick after its mark opens no fence (CommonMark: a backtick fence's info string holds
// no backtick): "```npm test``` runs the tests." is words with code in them. Before, it opened a block, so its words
// were lost and the rest of the reply drew as code, or it paired with a later fence's opening line. ~~~ may hold `.
const FENCE = /^\s*(`{3,}(?=[^`]*$)|~{3,})/
const closes = (mark: string, line: string) => {
  const end = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1]
  return !!end && end[0] === mark[0] && end.length >= mark.length
}
// A line of only spaces or tabs is a blank line, as an empty one is (CommonMark): before, it was a line of
// words, so "First.\n  \nSecond." drew as one paragraph with a line of spaces in it, and Share's formatted
// copy pasted one <p>; between list items ("- a\n  \n- b") it left the item above an empty line under its words.
// A code block keeps such a line as it is.
const blank = (line: string | undefined) => line !== undefined && /^[ \t]*$/.test(line)
// Paragraphs part at a blank line; a run of "- " or "1. " lines is a list; a code fence keeps its lines.
// A \r\n (or lone \r) line end is a line end as \n is: split on \n alone, a Windows-ended reply kept a \r
// on every line, so no line was blank and no list item or quote matched, and the whole reply drew as one paragraph.
// Kept by its words, the newest KEPT of them: a press on another bot draws that conversation twice (the page being left, then
// its own), and each drawing read every reply again. In the browser only: a server holds nobody's words. What is given back is
// shared, so it is only read.
const KEPT = 1000
const known = new Map<string, Block[]>()
export function blocks(text: string): Block[] {
  if (typeof window === 'undefined') return blocksIn(text)
  const had = known.get(text)
  if (had) return had
  const its = blocksIn(text)
  if (known.size >= KEPT) known.delete(known.keys().next().value!)
  known.set(text, its)
  return its
}
function blocksIn(text: string): Block[] {
  const out: Block[] = []
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let para: {kind: 'p'; text: string} | null = null
  // The open lists, outermost first, with each one's indent; any line but a list item, a blank one or an item's indented line closes them.
  let open: {indent: number; list: List; add: (l: List) => void}[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const kind = FENCE.test(line) ? 'pre' : HEAD.test(line) ? 'h' : HR.test(line) ? 'hr' : QUOTE.test(line) ? 'quote' : ROW.test(line) && RULE.test(lines[i + 1] ?? '') ? 'table' : ITEM.ul.test(line) ? 'ul' : ITEM.ol.test(line) ? 'ol' : blank(line) ? 'gap' : 'p'
    if (kind === 'p') {
      // An indented line under a list item goes on with that item's words, on a line of its own, in the
      // deepest open item it sits further in than; after a blank line it is a paragraph of that item, a blank
      // line before it and its indent gone. Any other line closes the lists.
      const indent = /^\s*/.exec(line)![0].length
      const gap = blank(lines[i - 1])
      const host = indent > 0 && (!gap || line.trim()) ? [...open].reverse().find((o) => o.indent < indent) : undefined
      if (host) {
        host.list.items.at(-1)!.text += `${gap ? '\n\n' : '\n'}${line.trim()}`
        continue
      }
      open = []
      if (para) para.text += `\n${line}`
      else out.push((para = {kind: 'p', text: line}))
      continue
    }
    para = null
    // An indented fence belongs to the deepest open item it sits further in than; the lists under that item close.
    const fence = kind === 'pre' ? /^\s*/.exec(line)![0].length : 0
    const nest = fence > 0 ? [...open].reverse().find((o) => o.indent < fence) : undefined
    if (nest) open = open.slice(0, open.indexOf(nest) + 1)
    else if (kind !== 'ul' && kind !== 'ol' && kind !== 'gap') open = []
    if (kind === 'h') {
      const m = HEAD.exec(line)!
      out.push({kind: 'h', level: m[1].length as 1 | 2 | 3 | 4 | 5 | 6, text: m[2].replace(CLOSING, '').trimEnd()})
    } else if (kind === 'hr') {
      out.push({kind: 'hr'})
    } else if (kind === 'quote') {
      const quoted: string[] = []
      for (; i < lines.length && QUOTE.test(lines[i]); i++) quoted.push(QUOTE.exec(lines[i])![1])
      out.push({kind: 'quote', text: quoted.join('\n')})
      i--
    } else if (kind === 'pre') {
      const mark = FENCE.exec(line)![1]
      const end = lines.findIndex((l, j) => j > i && closes(mark, l))
      const stop = end < 0 ? lines.length : end
      // The fence's first word names the snippet's language ("```ts", "~~~py"); a bare fence names none.
      const lang = /^\s*(?:`{3,}(?!`)|~{3,}(?!~))\s*([^\s`]+)/.exec(line)?.[1]
      // Under an item, its lines lose the fence's indent, so Copy gives "npm i", not "   npm i".
      const lead = new RegExp(`^[ \\t]{0,${fence}}`)
      const pre: Pre = {kind: 'pre', text: lines.slice(i + 1, stop).map((l) => (nest ? l.replace(lead, '') : l)).join('\n'), ...(lang ? {lang} : {})}
      if (nest) nest.list.items.at(-1)!.lists.push(pre)
      else out.push(pre)
      i = stop
    } else if (kind === 'table') {
      const head = cells(line)
      const rule = cells(lines[i + 1]).map(align)
      const rows: string[][] = []
      for (i += 2; i < lines.length && ROW.test(lines[i]); i++) {
        const row = cells(lines[i])
        rows.push(head.map((_, j) => row[j] ?? ''))
      }
      out.push({kind: 'table', head, rows, align: head.map((_, j) => rule[j])})
      i--
    } else if (kind === 'ul' || kind === 'ol') {
      const m = ITEM[kind].exec(line)!
      const task = kind === 'ul' ? TASK.exec(m[1]) : null
      const item: List['items'][number] = task ? {text: task[2], lists: [], done: task[1] !== ' '} : {text: kind === 'ul' ? m[1] : m[2], lists: []}
      const list: List = {kind, start: kind === 'ol' ? Number(m[1]) : 1, items: [item]}
      const indent = /^\s*/.exec(line)![0].length
      while (open.length > 1 && open.at(-1)!.indent > indent) open.pop()
      const top = open.at(-1)
      if (top && top.indent > indent) top.indent = indent
      if (!top) {
        out.push(list)
        open = [{indent, list, add: (l) => out.push(l)}]
      } else if (top.indent < indent) {
        const parent = top.list.items.at(-1)!
        parent.lists.push(list)
        open.push({indent, list, add: (l) => parent.lists.push(l)})
      } else if (top.list.kind === kind) top.list.items.push(item)
      else {
        top.add(list)
        top.list = list
      }
    }
  }
  // An empty reply is one empty paragraph, as it always was (a gate scene may hold one).
  return out.length ? out : [{kind: 'p', text: ''}]
}
