// Which rows of a long conversation are built in this drawing (Transcript.tsx). All of them at once was one long task before
// anything stood there, though the page opens at its end and the window holds a few. So the last ones are built first, and the
// rest right after, some at each step, the nearest first. A row once built stays: where rows are still to come there is a gap,
// and nothing that stands is taken away and put back. Below LITTLE rows to build nothing is put off.
//
//   rows come ─► the last ones ─► painted ─► STEP more ─► painted ─► … ─► all
//                                    └─ somebody needs them (Find, a key up, a jump, print) ─► all, at once
//
// scripts/rows-first.test.mjs runs it in Node; scripts/lib/rows-first.mjs counts on the page.

/** So few rows to build are built at once, as before. */
export const LITTLE = 60
/** Built at each step after the first. */
export const STEP = 120
/** How long the words of a bot that is being gone to wait for the rest, in ms: its own page is about to take their place. */
export const PASSING_MS = 3000

/** The rows to build first: more than the window holds of the lowest there are, one line of the smallest letters (30 with the gap). */
export const firstRows = (high: number) => Math.max(40, Math.ceil(high / 30) + 8)

/** The keys of the rows that stand after this drawing, or null when that is all of them. `stand`: those that stood after the one
 *  before. The last `first` are built, or from `from` on where that is higher up, and `more` of the rest, from the end. */
export function rowsNow(rows: readonly {key: string}[], stand: ReadonlySet<string>, first: number, from = Infinity, more = 0): Set<string> | null {
  let left = 0
  for (const r of rows) if (!stand.has(r.key)) left++
  if (left <= Math.max(LITTLE, first, more)) return null
  const now = new Set<string>()
  for (const [i, r] of rows.entries()) {
    if (i < from && i < rows.length - first) {
      if (!stand.has(r.key)) continue
    } else if (!stand.has(r.key)) left--
    now.add(r.key)
  }
  for (let i = rows.length - 1; i >= 0 && more > 0; i--) {
    if (now.has(rows[i].key)) continue
    now.add(rows[i].key)
    left--
    more--
  }
  return left > 0 ? now : null
}

let finding = false
/** Find's bar is open, or closed. While it is open all rows are built at once: its count and its current match go by all of them. */
export const findOpened = (open: boolean) => void (finding = open)
export const findIsOpen = () => finding

const EVENT = 'barkbot:all-rows'
/** Somebody is about to read all the rows on the page (Find): those not built yet are, before this returns. */
export const allRows = () => void window.dispatchEvent(new Event(EVENT))

/** `build` is called for whoever reads the whole conversation, Find and paper, until the returned function is called. */
export function onAllRows(build: () => void): () => void {
  const reads = [EVENT, 'beforeprint']
  for (const what of reads) window.addEventListener(what, build)
  return () => {
    for (const what of reads) window.removeEventListener(what, build)
  }
}

/** Runs `f` when what stands now has been painted: the frame after next, or in a hidden tab, which paints nothing, a moment later. */
export function painted(f: () => void): () => void {
  if (document.hidden) {
    const t = setTimeout(f, 16)
    return () => clearTimeout(t)
  }
  let id: number = requestAnimationFrame(() => (id = requestAnimationFrame(f)))
  return () => cancelAnimationFrame(id)
}
