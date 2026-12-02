// Settings > General's Text size: Small, Default or Large for the conversation's text and Prompt,
// kept in this browser (localStorage barkbot.textSize) and put on <html data-text-size> on load.
// Default keeps no key and no attribute, so every size stays as captured (styles/base.css --text).
export type TextSize = 'small' | 'default' | 'large'
export const TEXT_SIZES: {size: TextSize; label: string}[] = [
  {size: 'small', label: 'Small'},
  {size: 'default', label: 'Default'},
  {size: 'large', label: 'Large'},
]
const KEY = 'barkbot.textSize'

/** The kept pick, or Default when none is kept or storage is blocked. */
export function readTextSize(): TextSize {
  try {
    const v = window.localStorage.getItem(KEY)
    return v === 'small' || v === 'large' ? v : 'default'
  } catch {
    return 'default'
  }
}

/** Shows the pick on the page. */
export function applyTextSize(size: TextSize) {
  const root = document.documentElement
  if (size === 'default') delete root.dataset.textSize
  else root.dataset.textSize = size
}

/** Keeps the pick in this browser and shows it. Blocked storage keeps it for the page's life. */
export function keepTextSize(size: TextSize) {
  try {
    if (size === 'default') window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, size)
  } catch {}
  applyTextSize(size)
}
