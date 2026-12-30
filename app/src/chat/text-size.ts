// Settings > General's Text size: Small, Default or Large, kept in this browser (localStorage
// barkbot.textSize) and put on <html data-text> before the first paint by TEXT_SCRIPT (__root.tsx).
// styles/transcript.css turns it into --text (13, 15 or 18 px), which sizes the conversation's
// text and Prompt; nothing picked, or Default, leaves no data-text and every size as before.
// A pick made in another window comes as a storage event, as a Theme's does (theme.ts): followTextSize puts it on here
// too and tells Settings' Text size. Before, the other windows kept the old size until they were loaded again.
export type TextSize = 'small' | 'default' | 'large'
export const TEXT_KEY = 'barkbot.textSize'
export const TEXT_SIZES: [TextSize, string][] = [
  ['small', 'Small'],
  ['default', 'Default'],
  ['large', 'Large'],
]

// Inline in <head>, before the stylesheet paints: the same rule as applyTextSize, in plain ES5.
export const TEXT_SCRIPT = `try{var s=localStorage.getItem('${TEXT_KEY}');if(s==='small'||s==='large')document.documentElement.setAttribute('data-text',s)}catch(e){}`

// A pick this browser would not keep, held for the page's life, as a Theme's is (theme.ts).
let unkept: TextSize | null = null

/** The pick this page goes by: the one it could not keep, else the one kept in this browser; Default when there is none. */
export function readTextSize(): TextSize {
  if (unkept) return unkept
  try {
    const s = window.localStorage.getItem(TEXT_KEY)
    return s === 'small' || s === 'large' ? s : 'default'
  } catch {
    return 'default'
  }
}

/** Put a pick on <html data-text>; Default takes it off. */
export function applyTextSize(s: TextSize) {
  const root = document.documentElement
  if (s === 'default') root.removeAttribute('data-text')
  else root.setAttribute('data-text', s)
}

/** Keep a pick in this browser and apply it. */
export function pickTextSize(s: TextSize) {
  try {
    window.localStorage.setItem(TEXT_KEY, s)
    unkept = null
  } catch {
    // A browser that keeps nothing still shows the pick until a reload.
    unkept = s
  }
  applyTextSize(s)
}

const told = new Set<() => void>()
let heard = false

/** Follow picks made in other windows (storage events on barkbot.textSize): put them on and call f. Returns the unsubscribe. */
export function followTextSize(f: () => void = () => {}) {
  if (!heard) {
    heard = true
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key !== TEXT_KEY) return
      unkept = null
      applyTextSize(readTextSize())
      told.forEach((g) => g())
    })
  }
  told.add(f)
  return () => {
    told.delete(f)
  }
}
