// A line cut to its first `max` characters as a reader sees them (graphemes): a flag, a family, a
// skin tone or a keycap counts as one and is kept whole or left out whole, never split into a lone
// letter box or half a pair. No imports, so it runs in Node (scripts/whole-cuts.test.mjs).
const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'})

/** The first `max` graphemes of `text`, and whether anything was left out. */
export function firstGraphemes(text: string, max: number): {text: string; cut: boolean} {
  // Every grapheme is one UTF-16 unit or more, so a string this short has `max` or fewer.
  if (text.length <= max) return {text, cut: false}
  let count = 0
  for (const {index} of graphemes.segment(text)) {
    if (count === max) return {text: text.slice(0, index), cut: true}
    count++
  }
  return {text, cut: false}
}
