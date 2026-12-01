// Settings > General's Text size: Small, Default or Large for the conversation's text and Prompt,
// kept in this browser (localStorage), not for the account. The pick is a data-text mark on <html>;
// styles/transcript.css turns it into --text (and --prompt-text) on .app. Default sets no mark, so
// every size is as it was (Gate A unchanged).
export type TextSize = 'small' | 'default' | 'large'
export const TEXT_SIZES: [TextSize, string][] = [['small', 'Small'], ['default', 'Default'], ['large', 'Large']]
const KEY = 'barkbot.textSize'

/** The kept pick, or Default when none is kept or storage cannot be read. */
export function readTextSize(): TextSize {
  try {
    const v = window.localStorage.getItem(KEY)
    return v === 'small' || v === 'large' ? v : 'default'
  } catch {
    return 'default'
  }
}

/** Sets the page's text size (no storage). */
export function applyTextSize(size: TextSize) {
  const root = document.documentElement
  if (size === 'default') delete root.dataset.text
  else root.dataset.text = size
}

/** Sets and keeps a pick in this browser. */
export function keepTextSize(size: TextSize) {
  try {
    if (size === 'default') window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, size)
  } catch {
    // Storage refused (private mode, full): the pick still holds for this page.
  }
  applyTextSize(size)
}
