// "Removed <name>" over the message box is two rows at most, and one in a low window, where the lines have little room under the header and
// Find's bar: a longer name ends in "…", so that Undo after it is always whole. CSS can not end words that way in front of a button on
// the same row, so the name is measured, and cut, before the browser shows it.

const LOW = 500 // composer.css: under this the lines may have to scroll
export const rowsFor = (high: number) => (high < LOW ? 1 : 2)

/** The most of `name` that `fits`, ending in "…" if that is not all of it. Never half a letter or half an emoji. */
export function shortName(name: string, fits: (name: string) => boolean): string {
  if (fits(name)) return name
  const letters = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter().segment(name), (x) => x.segment) : Array.from(name)
  const cut = (n: number) => `${letters.slice(0, n).join('').trimEnd()}…`
  let some = 0, more = letters.length
  while (more - some > 1) {
    const n = (some + more) >> 1
    if (fits(cut(n))) some = n
    else more = n
  }
  return cut(some)
}

/** Writes as much of `name` in `el` as its line (`row`) has room for in `rows` rows. */
export function putName(el: HTMLElement, row: HTMLElement, name: string, rows: number) {
  const css = getComputedStyle(row)
  const most = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + rows * parseFloat(css.lineHeight) + 1
  el.textContent = shortName(name, (some) => {
    el.textContent = some
    return row.getBoundingClientRect().height <= most
  })
}
