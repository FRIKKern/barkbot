// Settings > General's Text size: Small, Default or Large, kept in this browser (localStorage
// barkbot.textSize) and put on <html data-text> before the first paint by TEXT_SCRIPT (__root.tsx).
// styles/transcript.css turns it into --text (13, 15 or 18 px), which sizes the conversation's
// text and Prompt; nothing picked, or Default, leaves no data-text and every size as before.
export type TextSize = 'small' | 'default' | 'large'
export const TEXT_KEY = 'barkbot.textSize'
export const TEXT_SIZES: [TextSize, string][] = [
  ['small', 'Small'],
  ['default', 'Default'],
  ['large', 'Large'],
]

// Inline in <head>, before the stylesheet paints: the same rule as applyTextSize, in plain ES5.
export const TEXT_SCRIPT = `try{var s=localStorage.getItem('${TEXT_KEY}');if(s==='small'||s==='large')document.documentElement.setAttribute('data-text',s)}catch(e){}`

/** The pick kept in this browser; Default when none is. */
export function readTextSize(): TextSize {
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
  } catch {
    // A browser that keeps nothing still shows the pick until a reload.
  }
  applyTextSize(s)
}
