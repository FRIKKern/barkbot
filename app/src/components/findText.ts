// Offsets on both sides are UTF-16, as in Range and slice. Only a change of length needs a map.
type Change = {from: number; to: number; start: number; end: number}
export function foldText(source: string) {
  const changes: Change[] = []
  let shorter = 0
  // Leave ordinary letters and single spaces in place. Fold a base with all its marks, even
  // when the last mark came from a different inline span. Reserve LF for a paragraph boundary.
  const text = source.replace(/\s{2,}|[^\S ]|\S\p{M}+|[^\x00-\x7f]/gu, (unit, start: number) => {
    const value = /\s/.test(unit) ? (/\n[^\S\n]*\n/.test(unit) ? '\n' : ' ')
      : unit.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    if (unit.length !== value.length) {
      const from = start - shorter
      changes.push({from, to: from + value.length, start, end: start + unit.length})
      shorter += unit.length - value.length
    }
    return value
  }).toLowerCase().replace(/ς/g, 'σ')
  return {text, changes}
}

// The needle is folded once for all the runs. Walk the changes once, rounding outwards
// inside a decomposed letter. Two parts of one syllable still lead to just one stop.
export function* findText({text, changes}: ReturnType<typeof foldText>, needle: string) {
  if (!needle || needle.includes('\n') || /[\ud800-\udfff]/u.test(needle)) return
  let i = 0, last = 0
  const edge = (at: number, right: boolean) => {
    while (i < changes.length && changes[i].to <= at) i++
    const c = changes[i]
    if (c && at >= c.from) return right ? c.end : c.start
    return at + (i ? changes[i - 1].end - changes[i - 1].to : 0) + Number(right)
  }
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
    const start = changes.length ? edge(at, false) : at
    const end = changes.length ? edge(at + needle.length - 1, true) : at + needle.length
    if (start < last) continue
    yield {start, end}
    last = end
  }
}
