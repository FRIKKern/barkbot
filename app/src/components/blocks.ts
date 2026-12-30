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
// An item's words that come after its code or a list in it are a paragraph (More) in their place among those: before,
// they were put to its first words, so "1. Stop it:", a code block and "   Then start it:" read the code last.
export type More = {kind: 'p'; text: string}
export type List = {kind: 'ul' | 'ol'; start: number; items: {text: string; lists: (List | Pre | More)[]; done?: boolean}[]}
const ITEM = {ul: /^\s*[-*+][ \t](.*)$/, ol: /^\s*(\d+)[.)][ \t](.*)$/}
const TASK = /^\[([ xX])\][ \t]+(.*)$/
// A table: "| a | b |" lines, the first with a "|---|---|" line under it; without that line they stay text.
// A rule cell ":---:" centres its column and "---:" puts it right; "---" and ":---" leave it left.
export type Align = 'center' | 'right' | undefined
const align = (cell: string): Align => (/-:$/.test(cell) ? (cell.startsWith(':') ? 'center' : 'right') : undefined)
const ROW = /^\s*\|.*\|\s*$/
const RULE = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/
// `rows` holds the cells a row has, none past the header's last. A row may have fewer than the header: who draws a table
// (Transcript.tsx Rich, chat/share.ts) asks here for the row as it is drawn.
const EMPTY = 32
/** `row` in a table `width` columns wide, with an empty cell under each of the header's others. One that lacks more than EMPTY
 *  has a single empty cell after its own, `across` them all (a browser lets a cell go over 1,000 columns at most). */
export const filled = (row: string[], width: number): {cells: string[]; across?: number} => {
  const lacks = width - row.length
  return lacks > EMPTY ? {cells: [...row, ''], across: Math.min(lacks, 1000)} : {cells: [...row, ...Array.from({length: lacks}, () => '')]}
}
// A "# " to "###### " line is a heading (seven marks stay text). Spaces or tabs follow the marks (CommonMark),
// as the hover preview and voice chat read them: before, "##\tSetup" drew as a paragraph with its ## in it.
// The words are taken to the line's end, (?!.), and the spaces after them come off where they are read (blocks, below).
const HEAD = /^\s*(#{1,6})[ \t]+(?![ \t])(.*)(?!.)\s*$/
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
const cells = (line: string) => {
  const row = line.trim().slice(1, -1)
  const marks = [...row.matchAll(/\\?`+|\\.|\|/g)]
  // The old (`+).+?\1(?!`) tried shorter openers by searching the row again. Index the
  // nearest later run with at least n ticks for each n, spending one entry per tick.
  const next: number[] = [0]
  const end: number[] = []
  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i][0]
    if (!mark.endsWith('`')) continue
    // An escape takes the first tick off an opener only. A closer can end a longer run.
    const escaped = mark.startsWith('\\')
    const ticks = mark.length - Number(escaped)
    const open = ticks - Number(escaped)
    const width = Math.min(open, next.length - 1)
    // If two copies and a character fit in the opener itself, it consumes only itself.
    if (width && 2 * width >= open) end[i] = next[width]
    for (let n = 1; n <= ticks; n++) next[n] = i
  }
  const out: string[] = []
  let start = 0
  for (let i = 0; i < marks.length; i++) {
    if (end[i] !== undefined) i = end[i]
    else if (marks[i][0] === '|') {
      out.push(row.slice(start, marks[i].index))
      start = marks[i].index + 1
    }
  }
  out.push(row.slice(start))
  return out.map((c) => c.replace(/\\\|/g, '|').trim())
}
// Transcript and Library take the same cells, including the header and only the columns it shows.
export function tableAt(lines: string[], i: number) {
  if (!ROW.test(lines[i]) || !RULE.test(lines[i + 1] ?? '')) return
  const head = cells(lines[i])
  const rows: string[][] = []
  for (i += 2; i < lines.length && ROW.test(lines[i]); i++) rows.push(cells(lines[i]).slice(0, head.length))
  return {head, rows, next: i}
}
// A code fence opens on a line of ``` or ~~~ (or more of either) and closes only on a line of its own
// with at least as many of the same mark, as voice chat (chat/speak.ts) and the hover preview
// (chat/previews.ts) close one: a ``` block shown inside a ```` fence, or a ``` line inside a ~~~ fence,
// is code. One with no closing line runs to the reply's end.
// A ``` line with another backtick after its mark opens no fence (CommonMark: a backtick fence's info string holds
// no backtick): "```npm test``` runs the tests." is words with code in them. Before, it opened a block, so its words
// were lost and the rest of the reply drew as code, or it paired with a later fence's opening line. ~~~ may hold `.
const FENCE = /^\s*(`{3,}(?=[^`]*$)|~{3,})/
// Four spaces or a tab put a line of marks inside a flush-left example. An indented
// opener or an item's own fence keeps its list's closing rules.
export const closes = (mark: string, line: string, opening?: string) => {
  if (opening?.[0] === mark[0] && !/^ {0,3}[`~]/.test(line)) return false
  const end = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1]
  return !!end && end[0] === mark[0] && end.length >= mark.length
}
// The fence's first word names the snippet's language ("```ts", "~~~py"); a bare fence names none.
const LANG = /^\s*(?:`{3,}(?!`)|~{3,}(?!~))\s*([^\s`]+)/
// A line of only spaces or tabs is a blank line, as an empty one is (CommonMark): before, it was a line of
// words, so "First.\n  \nSecond." drew as one paragraph with a line of spaces in it, and Share's formatted
// copy pasted one <p>; between list items ("- a\n  \n- b") it left the item above an empty line under its words.
// A code block keeps such a line as it is.
const blank = (line: string | undefined) => line !== undefined && /^[ \t]*$/.test(line)
/** The code block a list item opens on its own line ("- ```sh", "1. ```"), or null. `at` gives a line, none past the end; the item
 *  is line `i`. `open`: the fence as written; the code is the lines from `i + 1` to before `stop`, each losing up to `lead` spaces;
 *  `next`: the first line after the block. Voice chat (chat/speak.ts) asks here too. Before, "```sh" was the item's words and the
 *  closing line opened a block of its own, so the rest of the reply drew as code, and voice chat left it out.
 *  Code with no closing line ends where the item does (CommonMark), at a line no further in than its marker. A bot may also write the
 *  code with no indent at all: that is taken if it begins on the next line and closes before another item or fence. An item that only
 *  shows the mark ("- ```" in a list of marks) has no code and keeps its words. */
export function itemCode(at: (line: number) => string | undefined, i: number) {
  const line = at(i) ?? ''
  const open = (ITEM.ul.exec(line)?.[1] ?? ITEM.ol.exec(line)?.[2] ?? '').trimStart()
  const mark = FENCE.exec(open)?.[1]
  if (!mark) return null
  const lead = line.length - open.length
  const indentOf = (l: string) => /^\s*/.exec(l)![0].length
  const indent = indentOf(line)
  let inside = false // a line of code further in than the marker
  let loose = false // code with no indent
  let j = i + 1
  for (let l = at(j); l !== undefined; l = at(++j)) {
    const deeper = indentOf(l) > indent
    if (closes(mark, l)) return inside || loose || deeper ? {open, stop: j, next: j + 1, lead: loose ? 0 : lead} : null
    if (blank(l)) continue
    if (deeper && !loose) inside = true
    else if (inside || (!loose && j > i + 1) || FENCE.test(l) || ITEM.ul.test(l) || ITEM.ol.test(l)) break
    else loose = true
  }
  if (!inside) return null
  while (blank(at(j - 1))) j--
  return {open, stop: j, next: j, lead}
}
// Paragraphs part at a blank line; a run of "- " or "1. " lines is a list; a code fence keeps its lines.
// A \r\n (or lone \r) line end is a line end as \n is: split on \n alone, a Windows-ended reply kept a \r
// on every line, so no line was blank and no list item or quote matched, and the whole reply drew as one paragraph.
export function blocks(text: string): Block[] {
  const out: Block[] = []
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let para: {kind: 'p'; text: string} | null = null
  // The open lists, outermost first, with each one's indent; any line but a list item, a blank one or an item's indented line closes them.
  let open: {indent: number; list: List; add: (l: List) => void}[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const table = tableAt(lines, i)
    const kind = FENCE.test(line) ? 'pre' : HEAD.test(line) ? 'h' : HR.test(line) ? 'hr' : QUOTE.test(line) ? 'quote' : table ? 'table' : ITEM.ul.test(line) ? 'ul' : ITEM.ol.test(line) ? 'ol' : blank(line) ? 'gap' : 'p'
    if (kind === 'p') {
      // An indented line under a list item goes on with that item's words, on a line of its own, in the
      // deepest open item it sits further in than; after a blank line it is a paragraph of that item, a blank
      // line before it and its indent gone. It closes the lists under that item, so a "- c" after it is not put
      // to a list above it. Any other line closes all the lists.
      const indent = /^\s*/.exec(line)![0].length
      const gap = blank(lines[i - 1])
      const host = indent > 0 && (!gap || line.trim()) ? [...open].reverse().find((o) => o.indent < indent) : undefined
      if (host) {
        open = open.slice(0, open.indexOf(host) + 1)
        const item = host.list.items.at(-1)!
        const last = item.lists.at(-1)
        if (last && last.kind !== 'p') item.lists.push({kind: 'p', text: line.trim()})
        else (last ?? item).text += `${gap ? '\n\n' : '\n'}${line.trim()}`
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
      out.push({kind: 'h', level: m[1].length as 1 | 2 | 3 | 4 | 5 | 6, text: m[2].trimEnd().replace(CLOSING, '').trimEnd()})
    } else if (kind === 'hr') {
      out.push({kind: 'hr'})
    } else if (kind === 'quote') {
      const quoted: string[] = []
      for (; i < lines.length && QUOTE.test(lines[i]); i++) quoted.push(QUOTE.exec(lines[i])![1])
      out.push({kind: 'quote', text: quoted.join('\n')})
      i--
    } else if (kind === 'pre') {
      const mark = FENCE.exec(line)![1]
      let stop = i + 1
      while (stop < lines.length && !closes(mark, lines[stop], line)) stop++
      const lang = LANG.exec(line)?.[1]
      // Under an item, its lines lose the fence's indent, so Copy gives "npm i", not "   npm i".
      const lead = new RegExp(`^[ \\t]{0,${fence}}`)
      const pre: Pre = {kind: 'pre', text: lines.slice(i + 1, stop).map((l) => (nest ? l.replace(lead, '') : l)).join('\n'), ...(lang ? {lang} : {})}
      if (nest) nest.list.items.at(-1)!.lists.push(pre)
      else out.push(pre)
      i = stop
    } else if (table) {
      const {head, rows} = table
      const rule = cells(lines[i + 1]).map(align)
      out.push({kind: 'table', head, rows, align: head.map((_, j) => rule[j])})
      i = table.next - 1
    } else if (kind === 'ul' || kind === 'ol') {
      const m = ITEM[kind].exec(line)!
      const task = kind === 'ul' ? TASK.exec(m[1]) : null
      const item: List['items'][number] = task ? {text: task[2], lists: [], done: task[1] !== ' '} : {text: kind === 'ul' ? m[1] : m[2], lists: []}
      const code = itemCode((j) => lines[j], i)
      if (code) {
        const lead = new RegExp(`^[ \\t]{0,${code.lead}}`)
        const lang = LANG.exec(code.open)?.[1]
        item.text = ''
        item.lists.push({kind: 'pre', text: lines.slice(i + 1, code.stop).map((l) => l.replace(lead, '')).join('\n'), ...(lang ? {lang} : {})})
        i = code.next - 1
      }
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
