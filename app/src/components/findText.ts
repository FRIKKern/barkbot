// A stroke through an operator or arrow can reverse its meaning. Keep it even when
// there is no single character for the result. Letters still lose their accents.
const stroke = /[\u0334-\u0338\u20d2\u20d3\u20e5\u20e6]/
function foldUnit(unit: string) {
  const parts = unit.normalize('NFD')
  if (stroke.test(parts) && /^[\p{Sm}\u2190-\u21ff]/u.test(parts)) {
    return parts.replace(/\p{M}/gu, (mark) => stroke.test(mark) ? mark : '').normalize('NFC')
  }
  // A hyphen can also keep a word on one line. Leave dashes and the minus sign distinct.
  return parts.replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\u2010\u2011]/g, '-')
}

// Offsets on both sides are UTF-16, as in Range and slice. Only a change of length needs a map.
type Change = {from: number; to: number; start: number; end: number}
export function foldText(source: string) {
  const changes: Change[] = []
  let shorter = 0
  // Leave ordinary letters and single spaces in place. Fold a base with all its marks, even
  // when the last mark came from a different inline span. Reserve LF for a paragraph boundary.
  const text = source.replace(/\s{2,}|[^\S ]|\S\p{M}+|[^\x00-\x7f]/gu, (unit, start: number) => {
    const value = /\s/.test(unit) ? (/\n[^\S\n]*\n/.test(unit) ? '\n' : ' ')
      : foldUnit(unit)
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
  for (let next = 0; ; ) {
    const at = text.indexOf(needle, next)
    if (at < 0) return
    next = at + needle.length
    if (stroke.test(text.charAt(next))) {
      next = at + 1 // A partial sign isn't a hit. An overlapping match may still be whole.
      continue
    }
    const start = changes.length ? edge(at, false) : at
    const end = changes.length ? edge(at + needle.length - 1, true) : at + needle.length
    if (start < last) continue
    yield {start, end}
    last = end
  }
}
