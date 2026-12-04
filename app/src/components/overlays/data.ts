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
// Helix and Liora carry a 16 pt mark at the card's top left (img 734.5,310.5 and 734.5,494.5).
export const markedVoices = new Set(['Helix', 'Liora'])

// The Speed slider (the voice-picker trace): a range input 0 to 15, step 1; 5 reads "1.0x" and 6
// "1.1x" (its aria-valuetext too), so a step is 0.1x and the range 0.5x to 2.0x (the ends inferred).
export const SPEED = {min: 0, max: 15, at: (step: number) => Math.round((0.5 + step * 0.1) * 10) / 10, step: (speed: number) => Math.round((speed - 0.5) * 10)}
export const speedText = (speed: number) => `${speed.toFixed(1)}x`

// oracle-language-picker and -end: 29 entries (scroll height 938 = 6 + 29 x 32 - 2 + 6).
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

// oracle-new-bot-dialog: 13 shapes in rows of 5, 5, 3; 11 colours in rows of 6, 5. The oracle
// opened with hex and Blue picked. Swatch colours are the captured backgrounds (Black shows white
// on the dark sheet).
export const shapeRows = [
  ['blob', 'cloud', 'square', 'sparkle', 'clover'],
  ['heart', 'flower', 'teardrop', 'tablet', 'wedge'],
  ['house', 'star', 'hex'],
]
export const colours: [string, string][] = [
  ['Black', 'rgb(255, 255, 255)'],
  ['Brown', 'rgb(161, 107, 57)'],
  ['Red', 'rgb(252, 44, 62)'],
  ['Orange', 'rgb(249, 103, 14)'],
  ['Yellow', 'rgb(246, 148, 18)'],
  ['Green', 'rgb(20, 195, 112)'],
  ['Cyan', 'rgb(19, 184, 163)'],
  ['Blue', 'rgb(24, 132, 252)'],
  ['Violet', 'rgb(144, 90, 251)'],
  ['Magenta', 'rgb(251, 52, 153)'],
  ['Gray', 'rgb(119, 119, 119)'],
]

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
// A bot's colour as drawn: the swatch's own rgb, or undefined when it is not one of them.
export const colourFill = (colour?: string) => colours.find(([c]) => c === colour)?.[1]

// The account menu's usage line. The fixtures redact it (O2: a textLength of 7 only),
// so this is a placeholder of that length; real usage replaces it when the menu is wired.
export const weeklyUsage = '–% used'

// Connect apps' Bot templates (ours: the capture shows the button only): a few starting bots. A pick
// fills Create new Bot with the name and First message; nothing is made until Create is pressed.
export type BotTemplate = {name: string; line: string; first: string}
export const botTemplates: BotTemplate[] = [
  {name: 'Planner', line: 'Turns a goal into steps and keeps the list', first: 'Help me plan my week. Ask what I need to get done, then make a list of steps.'},
  {name: 'Writer', line: 'Drafts and tightens notes, emails and posts', first: 'I need help writing something. Ask me what it is and who it is for.'},
  {name: 'Researcher', line: 'Looks a topic up and sums it up with sources', first: 'Find out what I should know about a topic I will name, and list your sources.'},
  {name: 'Coder', line: 'Reads, fixes and explains code on this computer', first: 'Look at the project in this folder and tell me what it does.'},
  {name: 'Tidier', line: 'Suggests how to sort files and folders', first: 'Look through my Downloads folder and suggest what to keep and where to move it.'},
]

// oracle-connect-apps (Grok Bot 1.3.0): the filters and the sections on screen when captured. App names are
// third-party product names: text only, never their logos (a tile of the captured colour stands in).
// This Mac's apps carry a line under the name, and Location's action is Open settings.
// Each app carries one of the filters' categories (This Mac's are Mac); the capture shows no app's
// category, so these are the plain fit, and only narrow the list when a filter is pressed.
export const appCategories = ['All', 'Mac', 'Password managers', 'Productivity', 'Communication', 'Design & media', 'Developer tools']
export type App = {name: string; category: string; tile?: string; desc?: string; action?: string}
export type AppSection = {title: string; viewAll: boolean; mac?: boolean; apps: App[]}
export const appSections: AppSection[] = [
  {
    title: 'Recommended for you',
    viewAll: true,
    apps: [
      {name: 'Google Drive', category: 'Productivity', tile: 'rgb(255, 255, 255)'},
      {name: 'Google Calendar', category: 'Productivity', tile: 'rgb(255, 255, 255)'},
      {name: 'Notion', category: 'Productivity', tile: 'rgb(255, 255, 255)'},
      {name: 'Slack', category: 'Communication', tile: 'rgb(245, 245, 245)'},
      {name: 'Granola', category: 'Productivity', tile: 'rgb(178, 194, 72)'},
      {name: 'Firecrawl', category: 'Developer tools', tile: 'rgb(255, 255, 255)'},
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

// The sections left by a query and a category (All keeps every app); a section with no app left is
// dropped. The query is split into words, and an app is kept when every word is part of its name,
// line or category, in any order, case and accents aside: 'mac' lists This Mac's apps, 'cal google'
// Google Calendar, 'cafe' Café. All with an empty query is the capture.
export function filterSections(sections: AppSection[], query: string, category: string): AppSection[] {
  const holds = matchWords(query)
  const keep = (a: App) => (category === 'All' || a.category === category) && holds([a.name, a.desc ?? '', a.category])
  return sections.map((s) => ({...s, apps: s.apps.filter(keep)})).filter((s) => s.apps.length > 0)
}

// The word match Connect apps and Library's search share: true when every word of the query is part
// of one of the texts, in any order, case and accents aside ('final readme' finds final README.md,
// 'cafe' Café). An empty query keeps everything.
const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export function matchWords(query: string): (texts: string[]) => boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return (texts) => {
    if (!words.length) return true
    const folded = texts.map(fold)
    return words.every((w) => folded.some((t) => t.includes(w)))
  }
}

// oracle-settings: the sections of the settings sidebar.
export const settingsSections = ['General', 'Computer', 'Permissions', 'Vault', 'Usage & billing', 'Updates']
