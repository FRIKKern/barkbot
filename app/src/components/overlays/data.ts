// The lists the overlays show, as captured (fixtures/states/oracle-*.json). Labels are UI text
// and are kept 1:1 (0005). A list only partly on screen when captured holds what was on screen;
// the rest came from a capture scrolled to the end.

// The Voice dialog (Grok 1.2.3, decision 0010; judged against Grok Bot 1.3.0's oracle-voice-picker, 0011): a speed slider over a grid of voices, two to a row.
// 28 voices, as the oracle lists them (fixtures/oracle-1.2.3/traces/2026-11-19-voice-picker.json,
// opened.rows; oracle-voice-picker-start, -picker and -end show them on screen).
export const voices: [name: string, line: string][] = [
  ['Altair', 'Elegant & refined'],
  ['Ara', 'Warm & friendly'],
  ['Atlas', 'Firm & reassuring'],
  ['Aurora', 'Serene & steady'],
  ['Carina', 'Soft & empathetic'],
  ['Castor', 'Easygoing & real'],
  ['Celeste', 'Caring & confident'],
  ['Cosmo', 'Bright & curious'],
  ['Eve', 'Energetic & upbeat'],
  ['Helios', 'Upbeat & versatile'],
  ['Helix', 'Bold & dynamic'],
  ['Iris', 'Friendly & charming'],
  ['Kepler', 'Witty & inventive'],
  ['Leo', 'Strong & assured'],
  ['Liora', 'Calm & grounded'],
  ['Lumen', 'Warm & articulate'],
  ['Luna', 'Gentle & patient'],
  ['Lux', 'Quiet & wise'],
  ['Naksh', 'Warm & thoughtful'],
  ['Orion', 'Rich & cinematic'],
  ['Perseus', 'Strong & trusted'],
  ['Rex', 'Confident & clear'],
  ['Rigel', 'Crisp & composed'],
  ['Sal', 'Smooth & balanced'],
  ['Sirius', 'Clever & playful'],
  ['Ursa', 'Friendly & warm'],
  ['Zagan', 'Deep & dramatic'],
  ['Zenith', 'Sharp & focused'],
]

// The Speed slider (the voice-picker trace): a range input 0 to 15, step 1; 5 reads "1.0x" and 6
// "1.1x" (its aria-valuetext too), so a step is 0.1x and the range 0.5x to 2.0x (the ends inferred).
export const SPEED = {min: 0, max: 15, at: (step: number) => Math.round((0.5 + step * 0.1) * 10) / 10, step: (speed: number) => Math.round((speed - 0.5) * 10)}
// 1.11.1 draws seven stops along the track, a quarter apart: 0.5x, 0.75x, ... 2.0x. Whether its own thumb
// halts only there was not recorded, so ours still goes by 0.1x and no kept speed is lost.
export const SPEED_STOPS = 7
export const speedText = (speed: number) => `${speed.toFixed(1)}x`

// oracle-language-picker and -end: 29 entries (scroll height 938 = 6 + 29 x 32 - 2 + 6). Norwegian is ours, not the
// oracle's: it stands where the order by name puts it (scripts/language-list.test.mjs, scripts/lib/grok-1.11.1.mjs `own`).
export const languages = [
  'Auto-detect',
  'English',
  'Arabic (Egypt)',
  'Arabic (Saudi Arabia)',
  'Arabic (United Arab Emirates)',
  'Bengali',
  'Catalan',
  'Chinese (Simplified)',
  'Danish',
  'Dutch',
  'Finnish',
  'French',
  'German',
  'Hindi',
  'Hungarian',
  'Indonesian',
  'Italian',
  'Japanese',
  'Korean',
  'Norwegian',
  'Polish',
  'Portuguese (Brazil)',
  'Portuguese (Portugal)',
  'Russian',
  'Spanish (Mexico)',
  'Spanish (Spain)',
  'Swedish',
  'Thai',
  'Turkish',
  'Vietnamese',
]

// Each language's BCP-47 tag, as Start voice input asks the speech recognizer for it. Auto-detect has
// none: the recognizer keeps the browser's own language.
export const languageTags: Record<string, string> = {
  English: 'en-US',
  'Arabic (Egypt)': 'ar-EG',
  'Arabic (Saudi Arabia)': 'ar-SA',
  'Arabic (United Arab Emirates)': 'ar-AE',
  Bengali: 'bn-IN',
  Catalan: 'ca-ES',
  'Chinese (Simplified)': 'zh-CN',
  Danish: 'da-DK',
  Dutch: 'nl-NL',
  Finnish: 'fi-FI',
  French: 'fr-FR',
  German: 'de-DE',
  Hindi: 'hi-IN',
  Hungarian: 'hu-HU',
  Indonesian: 'id-ID',
  Italian: 'it-IT',
  Japanese: 'ja-JP',
  Korean: 'ko-KR',
  Norwegian: 'nb-NO',
  Polish: 'pl-PL',
  'Portuguese (Brazil)': 'pt-BR',
  'Portuguese (Portugal)': 'pt-PT',
  Russian: 'ru-RU',
  'Spanish (Mexico)': 'es-MX',
  'Spanish (Spain)': 'es-ES',
  Swedish: 'sv-SE',
  Thai: 'th-TH',
  Turkish: 'tr-TR',
  Vietnamese: 'vi-VN',
}

// 13 shapes and 12 colours, in the order of Grok 1.11.1 (New Bot in rows of 7, 6 and 12, the avatar editor in rows of
// 5, 5, 3 and 6, 6); 1.3.0 had no clear yellow. Its New Bot
// opened with hex and Blue picked. Swatch colours are the captured backgrounds. Black is
// white there, on the dark sheet; here it follows the theme (base.css --black), so no page hides it.
export const shapeRows = [
  ['blob', 'cloud', 'square', 'sparkle', 'clover'],
  ['heart', 'flower', 'teardrop', 'tablet', 'wedge'],
  ['house', 'star', 'hex'],
]
export const colours: [string, string][] = [
  ['Black', 'var(--black)'],
  ['Brown', 'rgb(161, 107, 57)'],
  ['Red', 'rgb(252, 44, 62)'],
  ['Orange', 'rgb(249, 103, 14)'],
  ['Yellow', 'rgb(246, 148, 18)'], // the word saved bots hold; said as Amber (colourName)
  ['Lemon', 'rgb(255, 212, 0)'], // 1.11.1's twelfth; said as Yellow
  ['Green', 'rgb(20, 195, 112)'],
  ['Cyan', 'rgb(19, 184, 163)'],
  ['Blue', 'rgb(24, 132, 252)'],
  ['Violet', 'rgb(144, 90, 251)'],
  ['Magenta', 'rgb(251, 52, 153)'],
  ['Gray', 'rgb(119, 119, 119)'],
]

/** A colour's name as the page says it. The saved word stays with its colour, so no bot changes when a truer name is found. */
export const colourName = (word: string) => ({Yellow: 'Amber', Lemon: 'Yellow'})[word] ?? word

// Plain shapes in a 36 x 36 box, one per captured shape name.
export const shapes: Record<string, string> = {
  blob: 'M18 4c8 0 14 5 14 13s-6 15-14 15S4 26 4 18 10 4 18 4z',
  cloud: 'M11 28a7 7 0 0 1-1-14 9 9 0 0 1 17 2 6 6 0 0 1-1 12z',
  square: 'M8 6h20a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
  sparkle: 'M18 3l3.5 11.5L33 18l-11.5 3.5L18 33l-3.5-11.5L3 18l11.5-3.5z',
  clover: 'M18 5a6 6 0 0 1 6 6 6 6 0 0 1 0 12 6 6 0 0 1-12 0 6 6 0 0 1 0-12 6 6 0 0 1 6-6z',
  heart: 'M18 31L6 19a7 7 0 0 1 12-9 7 7 0 0 1 12 9z',
  flower: 'M18 4l4 6 7-1-1 7 6 4-6 4 1 7-7-1-4 6-4-6-7 1 1-7-6-4 6-4-1-7 7 1z',
  teardrop: 'M18 4c6 8 11 13 11 19a11 11 0 0 1-22 0c0-6 5-11 11-19z',
  tablet: 'M5 11a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z',
  wedge: 'M6 6l24 6-6 18z',
  house: 'M18 5l13 11v15H5V16z',
  star: 'M18 3l4.4 9 9.9 1.4-7.2 7 1.7 9.9-8.8-4.7-8.8 4.7 1.7-9.9-7.2-7 9.9-1.4z',
  hex: 'M18 4l12 7v14l-12 7-12-7V11z',
}
// A bot's colour as drawn: the swatch's own, or undefined when it is not one of them.
export const colourFill = (colour?: string) => colours.find(([c]) => c === colour)?.[1]
const luminance = (c: number[]) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0)
/** The knob on that colour, Settings' switches and the Speed slider's thumb: undefined where their own light one (245)
 *  reads 3:1 on it (WCAG 1.4.11), else a dark one. Black follows the theme, so it brings what is drawn on it. */
export function knobOn(fill?: string): string | undefined {
  if (!fill) return undefined
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(fill)?.slice(1).map(Number)
  if (!rgb) return 'var(--on-black)'
  const light = (c: number[]) => luminance(c) + 0.05
  return light([245, 245, 245]) / light(rgb) >= 3 ? undefined : 'var(--eye)'
}
/** That colour for a wide ground in the dark theme: one lighter than a luminance of 0.21 (Yellow, Green, Orange …) is held down
 *  to it, so that it lies behind the bot and not in front of it. The bot's own page: BotPageBand.tsx. */
export function heldDown(fill: string): string {
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(fill)?.slice(1).map(Number) ?? [255, 255, 255]   // Black is white in the dark
  for (let part = 100; ; part--) {
    const held = rgb.map((v) => Math.round((v * part) / 100))
    if (luminance(held) <= 0.21) return `rgb(${held.join(', ')})`
  }
}
/** The style of what holds a face in that colour: its eyes are dark on every colour but Black. */
export const eyeInk = (colour?: string): object | undefined => (colour === 'Black' ? {'--eye': 'var(--on-black)'} : undefined)

// The account menu's usage line. The fixtures redact it (O2: a textLength of 7 only),
// so this is a placeholder of that length; real usage replaces it when the menu is wired.
export const weeklyUsage = '–% used'

// oracle-connect-apps (Grok Bot 1.3.0): the filters and the sections on screen when captured. App names are
// third-party product names: text only, never their logos (a tile of the captured colour stands in).
// `art` is where 1.3.0 draws the logo (an img) in the tile: left, top and size, from the tile's outer
// edge (oracle-connect-apps img 399, 410, 421, 432, 443, 454). Each logo has its own size, and
// Firecrawl's overhangs the tile by 1.1. A plain square of that box stands in for it (O2).
// This Mac's apps carry a line under the name, and Location's action is Open settings.
// Each app carries one of the filters' categories (This Mac's are Mac); the capture shows no app's
// category, so these are the plain fit, and only narrow the list when a filter is pressed.
export const appCategories = ['All', 'Mac', 'Password managers', 'Productivity', 'Communication', 'Design & media', 'Developer tools']
export type App = {name: string; category: string; tile?: string; art?: [left: number, top: number, size: number]; desc?: string; action?: string}
export type AppSection = {title: string; viewAll: boolean; mac?: boolean; apps: App[]}
export const appSections: AppSection[] = [
  {
    title: 'Recommended for you',
    viewAll: true,
    apps: [
      {name: 'Google Drive', category: 'Productivity', tile: 'rgb(255, 255, 255)', art: [4.2, 4.5, 31.6]},
      {name: 'Google Calendar', category: 'Productivity', tile: 'rgb(255, 255, 255)', art: [3.6, 4.9, 32.2]},
      {name: 'Notion', category: 'Productivity', tile: 'rgb(255, 255, 255)', art: [6.4, 6.4, 27.2]},
      {name: 'Slack', category: 'Communication', tile: 'rgb(245, 245, 245)', art: [2.1, 2.4, 35.2]},
      {name: 'Granola', category: 'Productivity', tile: 'rgb(178, 194, 72)', art: [0.7, 1, 37.9]},
      {name: 'Firecrawl', category: 'Developer tools', tile: 'rgb(255, 255, 255)', art: [-1.1, -1.1, 42.2]},
    ],
  },
  {
    title: 'This Mac',
    viewAll: false,
    mac: true,
    apps: [
      {name: 'Messages', category: 'Mac', desc: 'Read and reply to texts', tile: 'linear-gradient(rgb(76, 206, 109) 0%, rgb(48, 183, 82) 100%)'},
      {name: 'Notes', category: 'Mac', desc: 'Find and save notes', tile: 'linear-gradient(rgb(255, 210, 31) 0%, rgb(235, 188, 0) 100%)'},
      {name: 'Reminders', category: 'Mac', desc: 'Set and check reminders', tile: 'linear-gradient(rgb(255, 255, 255) 0%, rgb(235, 235, 235) 100%)'},
      {name: 'Calendar', category: 'Mac', desc: 'See your day and add events', tile: 'linear-gradient(rgb(255, 255, 255) 0%, rgb(235, 235, 235) 100%)'},
      {name: 'Location', category: 'Mac', desc: 'Find places near you', tile: 'linear-gradient(rgb(31, 138, 255) 0%, rgb(0, 112, 235) 100%)', action: 'Open settings'},
      {name: 'Contacts', category: 'Mac', desc: 'Look up the people you ask about', tile: 'linear-gradient(rgb(184, 184, 187) 0%, rgb(160, 160, 164) 100%)'},
    ],
  },
  // Below the fold on 1.2.3 (only this title is on screen); its row is as 0.79.3 showed it.
  {title: 'Password managers', viewAll: false, apps: [{name: '1Password', category: 'Password managers', tile: 'rgb(48, 49, 54)'}]},
]
export const labelledConnect = new Set(['1Password'])

// Your plugins' four avatars (oracle-connect-apps span 350, 353, 356, 359: 18 square on a 20 ring):
// each tile's captured colour, and where its logo sits in it (img 351, 354, 357, svg 360): left, top
// and size (width, height) from the 18 tile's outer edge. The first logo is taller than its tile and
// is cut by it.
export const pluginAvatars: {tile: string; dark?: true; art: [left: number, top: number, width: number, height: number]}[] = [
  {tile: 'rgb(255, 255, 255)', art: [-1.9, -4.6, 21.8, 27.1]},
  {tile: 'rgb(255, 255, 255)', art: [2, 2, 14, 14]},
  {tile: 'rgb(255, 255, 255)', art: [1.4, 1.4, 15.2, 15.2]},
  {tile: 'rgb(36, 41, 47)', dark: true, art: [3.5, 3.5, 11, 11]},
]

// The sections left by a query and a category (All keeps every app); a section with no app left is
// dropped. The query is split into words, and an app is kept when every word is part of its name,
// line or category, in any order, case and accents aside: 'mac' lists This Mac's apps, 'cal google'
// Google Calendar, 'cafe' Café. All with an empty query is the capture.
export function filterSections(sections: AppSection[], query: string, category: string): AppSection[] {
  const keep = (a: App) => category === 'All' || a.category === category
  const terms = (a: App) => [a.name, a.desc ?? '', a.category]
  return sections.map((s) => ({...s, apps: searchRows(s.apps.filter(keep), query, terms)})).filter((s) => s.apps.length > 0)
}

// The word match Connect apps and Library's search share: true when every word of the query is part
// of one of the texts, in any order, case and accents aside ('final readme' finds final README.md,
// 'cafe' Café). An empty query keeps everything.
// A Greek final sigma (ς) reads as σ: toLowerCase picks one or the other from the letters around a Σ, so
// "ΟΔΟΣ" typed alone lowered to "οδος" but the same word in ΟΔΟΣ.txt to "οδοσ.txt", and typing the
// name as shown found nothing. Go to bot (Switcher.tsx) matches bot names by this rule too.
// Straße uppercases to STRASSE. Match both in the wider search, leaving the typed spelling first.
const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/ß/g, 'ss')
export function matchWords(query: string): (texts: string[]) => boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return (texts) => {
    if (!words.length) return true
    const folded = texts.map(fold)
    return words.every((w) => folded.some((t) => t.includes(w)))
  }
}

// A precise match keeps marks, including one on the last letter (श्रीमान before श्रीमान्).
const precise = (t: string) => t.toLowerCase().normalize('NFC').replace(/ς/g, 'σ')
function spelled(text: string, word: string) {
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    if (!/^\p{M}/u.test(text.slice(at + word.length))) return true
  }
  return false
}

// Settings searches one phrase and supplies its own wider match. Keep both groups in input order.
export function searchRows<T>(rows: T[], query: string, terms: (row: T) => string[], phrase?: (label: string) => boolean): T[] {
  if (!query.trim()) return rows
  const typed = precise(query.trim()), words = phrase ? [typed] : typed.split(/\s+/)
  const wide = phrase ? (texts: string[]) => texts.some(phrase) : matchWords(query)
  const first: T[] = [], rest: T[] = []
  for (const row of rows) {
    const texts = terms(row), labels = texts.map(precise)
    if (words.every((w) => labels.some((t) => spelled(t, w)))) first.push(row)
    else if (wide(texts)) rest.push(row)
  }
  return first.concat(rest)
}

// oracle-settings: the sections of the settings sidebar.
export const settingsSections = ['General', 'Computer', 'Permissions', 'Vault', 'Usage & billing', 'Updates']
