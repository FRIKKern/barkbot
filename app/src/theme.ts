// The app's theme, kept in this browser (barkbot.theme): Dark, Light or Follow system. Nothing kept
// is dark, as the oracle was captured. The head's script (themeScript, routes/__root.tsx) sets
// <html data-theme> before the first paint, so a reload does not flash dark; it follows the
// computer's light or dark mode while Follow system is kept. Gate scenes (/gate/...) stay dark.
export const THEME_KEY = 'barkbot.theme'
export const themes = ['Dark', 'Light', 'Follow system'] as const
export type Theme = (typeof themes)[number]
const kept: Record<Theme, string> = {Dark: 'dark', Light: 'light', 'Follow system': 'system'}

export const themeScript = `(function(){try{var k='${THEME_KEY}',m=matchMedia('(prefers-color-scheme: light)'),h=document.documentElement;function a(){if(location.pathname.indexOf('/gate')===0)return;var p=localStorage.getItem(k);if(p!=='dark'&&p!=='light'&&p!=='system'){delete h.dataset.theme;return}h.dataset.theme=p==='light'||(p==='system'&&m.matches)?'light':'dark'}a();m.addEventListener('change',a);addEventListener('storage',a);window.barkbotTheme=a}catch(e){}})()`

// The row's value: the kept pick, else the captured 'Follow system'.
export function keptTheme(): Theme {
  try {
    const p = window.localStorage.getItem(THEME_KEY)
    return themes.find((t) => kept[t] === p) ?? 'Follow system'
  } catch {
    return 'Follow system'
  }
}

export function pickTheme(t: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, kept[t])
  } catch {}
  ;(window as unknown as {barkbotTheme?: () => void}).barkbotTheme?.()
}
