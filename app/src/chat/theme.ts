// Settings > General's Theme: Dark, Light or Follow system, kept in this browser (localStorage
// barkbot.theme) and put on <html data-theme> before the first paint by THEME_SCRIPT (__root.tsx),
// so a reload does not flash dark. Nothing picked leaves no data-theme: the app is dark, as before.
// Light swaps the colour tokens (styles/light.css); Follow system follows prefers-color-scheme.
// A pick made in another tab comes as a storage event: followTheme applies it here and tells its
// subscribers (Settings' Theme row), so every open tab follows without a reload.
export type Theme = 'dark' | 'light' | 'system'
export const THEME_KEY = 'barkbot.theme'
export const THEMES: Record<Theme, string> = {dark: 'Dark', light: 'Light', system: 'Follow system'}
const LIGHT = '(prefers-color-scheme: light)'

// Inline in <head>, before the stylesheet paints: the same rule as applyTheme, in plain ES5.
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='system')t=matchMedia('${LIGHT}').matches?'light':'dark';if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`

// A pick this browser would not keep, held for the page's life: the page shows it, so Settings' Theme row says it too.
// A later pick that is kept, or one made in another tab, takes its place.
let unkept: Theme | null = null

/** The pick this page goes by: the one it could not keep, else the one kept in this browser, or null when there is none. */
export function readTheme(): Theme | null {
  if (unkept) return unkept
  try {
    const t = window.localStorage.getItem(THEME_KEY)
    return t === 'dark' || t === 'light' || t === 'system' ? t : null
  } catch {
    return null
  }
}

let unfollow: (() => void) | null = null

/** Put a pick on <html data-theme>; Follow system keeps following the computer's mode. */
export function applyTheme(t: Theme | null) {
  unfollow?.()
  unfollow = null
  const root = document.documentElement
  if (!t) return root.removeAttribute('data-theme')
  if (t !== 'system') return root.setAttribute('data-theme', t)
  const mq = window.matchMedia(LIGHT)
  const set = () => root.setAttribute('data-theme', mq.matches ? 'light' : 'dark')
  set()
  mq.addEventListener('change', set)
  unfollow = () => mq.removeEventListener('change', set)
}

/** Keep a pick in this browser and apply it. */
export function pickTheme(t: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, t)
    unkept = null
  } catch {
    // A browser that keeps nothing still shows the pick until a reload.
    unkept = t
  }
  applyTheme(t)
}

const told = new Set<() => void>()
let heard = false

/** Follow picks made in other tabs (storage events on barkbot.theme): apply them and call f. Returns the unsubscribe. */
export function followTheme(f: () => void = () => {}) {
  if (!heard) {
    heard = true
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key !== THEME_KEY) return
      unkept = null
      applyTheme(readTheme())
      told.forEach((g) => g())
    })
  }
  told.add(f)
  return () => {
    told.delete(f)
  }
}
