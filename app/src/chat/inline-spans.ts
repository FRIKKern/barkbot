const STEP = /[^*\\`]+|\\(?:[\\*`]|(?![\\*`]))|`[^`]+`|`(?![^`]*`)|(?<!\w)\*(?=[^*\s])[^*\n]+(?<!\s)\*(?:(?![\w*])|(?=\*\*(?!\*)))/y // one step inside MARK's **: each place has one way on
const WORDS = /!?\[(?:[^\[\]\\\r\n]|\\[^\r\n]|\[(?:[^\[\]\\\r\n]|\\[^\r\n])*\](?!\())*/y // a link's words in MARK, up to where they stop
// As in text.split(MARK), odd entries are complete marks. Without ``, ** or \[ MARK is enough.
export function inlineSpans(text: string, mark: RegExp): string[] {
  if (!/``|\*\*|\\\[/.test(text)) return text.split(mark)
  const last = new Map<number, number>()
  const next = new Map<number, number>()
  for (const run of text.matchAll(/`+/g)) {
    const width = run[0].length
    const at = last.get(width)
    if (at !== undefined) next.set(at, run.index + width)
    last.set(width, run.index)
  }

  // Let MARK see the same `...` unit inside **strong** even when the chip uses
  // wider marks or contains literal ticks. Keep every offset and slice the original.
  let closing = 0
  const input = !text.includes('``') || !text.includes('**') ? text : text.replace(/`+/g, (run, at: number) => {
    if (at < closing) return at + run.length === closing ? '.'.repeat(run.length - 1) + '`' : '.'.repeat(run.length)
    const end = next.get(at)
    if (end === undefined) return '.'.repeat(run.length) // literal ticks inside bold
    let before = at
    while (text[before - 1] === '\\') before--
    if ((at - before) % 2) return run
    closing = end
    return '`' + '.'.repeat(run.length - 1)
  })

  // A run wins only at its own start. A mark starting earlier (an escape, a
  // link, **strong**) keeps its turn. A suffix left by an escape has no entry.
  const scan = new RegExp('`+|\\*\\*(?=\\S)(?!\\*\\*)|!?\\[|' + mark.source, mark.flags + 'g')
  const link = new RegExp(mark.source, mark.flags + 'y')
  const dead = new Set<number>() // where a ** that never closed has been: a later ** that comes here never closes either
  let read = 0 // a link's words were read to here: if no address followed them, no [ before this has one
  const parts: string[] = []
  let kept = 0
  for (let m = scan.exec(text); m; m = scan.exec(text)) {
    if (m[0][0] === '`') {
      const end = next.get(m.index)
      if (end === undefined) continue
      scan.lastIndex = end
    } else if (m[0] === '**') {
      let p = scan.lastIndex
      for (STEP.lastIndex = p; !dead.has(p) && STEP.test(input); p = STEP.lastIndex) dead.add(p)
      if (!input.startsWith('**', p) || /\s/.test(input[p - 1])) {
        scan.lastIndex = m.index + 1 // the second star can open ** in ***Note:**
        continue
      }
      scan.lastIndex = p + 2
    } else if (m[0] === '[' || m[0] === '![') {
      if (scan.lastIndex <= read) continue
      link.lastIndex = WORDS.lastIndex = m.index
      read = m.index + WORDS.exec(text)![0].length
      if (!link.test(text)) continue
      scan.lastIndex = link.lastIndex
    }
    parts.push(text.slice(kept, m.index), text.slice(m.index, scan.lastIndex))
    kept = scan.lastIndex
  }
  parts.push(text.slice(kept))
  return parts
}

// Only for a paired span. A soft break counts as one space before padding comes off.
export function codeText(span: string) {
  let width = 1
  while (span[width] === '`') width++
  const body = span.slice(width, -width).replace(/\r\n?|\n/g, ' ')
  return body.startsWith(' ') && body.endsWith(' ') && /[^ ]/.test(body) ? body.slice(1, -1) : body
}
