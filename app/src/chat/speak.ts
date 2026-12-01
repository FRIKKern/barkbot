// Voice chat reads the bot's replies aloud with the browser's speech synthesis, at the bot's kept
// speed and in its language, in the picked voice (the Voice chat card). No speechSynthesis: nothing is spoken.
import {voices} from '../components/overlays/data'

// Read when called, not at load: the API may be missing (an older browser, a server render).
const api = () => (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined' ? null : window.speechSynthesis)

/** The words a reader hears in a markdown reply: marks dropped, a link as its words, code blocks as "code block",
 *  a table row as its cells ("Name, Size."), task boxes left out, emoji left out (a speech engine would read each one's long name). */
export function plainWords(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?(```|$)/g, '\ncode block.\n')
    .replace(/^[ \t]*\|?[ \t:-]*-[ \t:-]*\|[ \t:|-]*$/gm, '')
    .replace(/^[ \t]*\|(.*)$/gm, (_, row: string) => tableRow(row))
    .replace(/^([ \t]*(?:[-*+]|\d+[.)])[ \t]+)\[[ xX]\][ \t]+/gm, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s*([-*_]\s*){3,}$/gm, '')
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, '')
    .replace(/(\*\*|__|\*|~~)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/(^|\W)_(?=\S)([^_]*?\S)_(?=\W|$)/g, '$1$2')
    .replace(/<[^>]+>/g, '')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

/** A table row's cells joined with commas, ending in a full stop: "| note | 25B |" is "note, 25B.". */
function tableRow(row: string) {
  const cells = row.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim()).filter(Boolean)
  if (!cells.length) return ''
  const line = cells.join(', ')
  return /[.!?…:]$/.test(line) ? line : `${line}.`
}

/** Splits plain words into sentence-sized pieces: at . ! ? followed by a space, and at line ends. */
export function sentences(words: string) {
  return words.split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter(Boolean)
}

// A voice name is spoken by the computer's own speech voice (N4): each name takes the system voice at
// its index among the voices of `lang` (a BCP-47 tag: the bot's language, or the reply's script on
// Auto-detect), those of its exact region first; with none of that language, or no `lang`, among the
// page's. So a name always sounds the same in one language on one computer, in the Voice dialog's
// preview and in voice chat alike.
export function systemVoice(s: SpeechSynthesis, name: string, lang?: string) {
  const all = s.getVoices()
  const tag = (x: string) => x.toLowerCase().replace(/_/g, '-')
  const base = (x: string) => tag(x).split('-')[0]
  const page = base(document.documentElement.lang || navigator.language || 'en')
  const exact = lang ? all.filter((v) => tag(v.lang) === tag(lang)) : []
  const same = lang ? all.filter((v) => base(v.lang) === base(lang)) : []
  const own = exact.length ? exact : same.length ? same : all.filter((v) => base(v.lang) === page)
  return own.length ? own[voices.findIndex(([n]) => n === name) % own.length] : null
}

// Auto-detect: the language of the script most of a reply's letters are written in, when that is not
// Latin. Kana makes Han Japanese; Han alone is Chinese. None (Latin, or no letters): undefined.
const scripts: [RegExp, string][] = [
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/gu, 'ja-JP'],
  [/\p{Script=Hangul}/gu, 'ko-KR'],
  [/\p{Script=Han}/gu, 'zh-CN'],
  [/\p{Script=Cyrillic}/gu, 'ru-RU'],
  [/\p{Script=Arabic}/gu, 'ar-SA'],
  [/\p{Script=Thai}/gu, 'th-TH'],
  [/\p{Script=Devanagari}/gu, 'hi-IN'],
  [/\p{Script=Bengali}/gu, 'bn-IN'],
]
export function scriptLang(words: string) {
  const letters = (words.match(/\p{L}/gu) ?? []).length
  if (!letters) return undefined
  const count = (re: RegExp) => (words.match(re) ?? []).length
  const [kana, han] = [count(scripts[0][0]), count(scripts[2][0])]
  if (kana && kana + han > letters / 2) return 'ja-JP'
  const top = scripts.slice(1).map(([re, t]) => [count(re), t] as const).sort((a, b) => b[0] - a[0])[0]
  return top[0] > letters / 2 ? top[1] : undefined
}

// The Voice dialog's Play greets in the bot's language (by its tag's first part); English otherwise.
const greetings: Record<string, (n: string) => string> = {
  ar: (n) => `مرحبًا، أنا ${n}.`, bn: (n) => `নমস্কার, আমি ${n}।`, ca: (n) => `Hola, sóc ${n}.`, zh: (n) => `你好，我是${n}。`,
  da: (n) => `Hej, jeg er ${n}.`, nl: (n) => `Hallo, ik ben ${n}.`, fi: (n) => `Hei, olen ${n}.`, fr: (n) => `Bonjour, je suis ${n}.`,
  de: (n) => `Hallo, ich bin ${n}.`, hi: (n) => `नमस्ते, मैं ${n} हूँ।`, hu: (n) => `Szia, ${n} vagyok.`, id: (n) => `Halo, saya ${n}.`,
  it: (n) => `Ciao, sono ${n}.`, ja: (n) => `こんにちは、${n}です。`, ko: (n) => `안녕하세요, 저는 ${n}입니다.`, pl: (n) => `Cześć, jestem ${n}.`,
  pt: (n) => `Olá, eu sou ${n}.`, ru: (n) => `Привет, я ${n}.`, es: (n) => `Hola, soy ${n}.`, sv: (n) => `Hej, jag är ${n}.`,
  th: (n) => `สวัสดี ฉันชื่อ ${n}`, tr: (n) => `Merhaba, ben ${n}.`, vi: (n) => `Xin chào, tôi là ${n}.`,
}
export function greeting(name: string, lang?: string) {
  const say = lang ? greetings[lang.toLowerCase().split(/[-_]/)[0]] : undefined
  return say ? say(name) : `Hi, I'm ${name}.`
}
// Chrome lists no voices until its first voiceschanged: wait for it (a second at most) so the first
// thing spoken after a load takes the same voice as every later one.
export function voicesReady(s: SpeechSynthesis) {
  return new Promise<void>((done) => {
    const end = () => {
      clearTimeout(t)
      s.removeEventListener('voiceschanged', end)
      done()
    }
    const t = setTimeout(end, 1000)
    s.addEventListener('voiceschanged', end)
  })
}

// Counts hush() calls: words still waiting for the voices when hushed are never spoken.
let hushes = 0

/** Queues `text` (markdown) to be read aloud, one utterance per sentence, at `rate` (0.5-2);
 *  `lang` a BCP-47 tag, none (Auto-detect) takes the reply's script's language (scriptLang) or keeps
 *  the browser's; `voice` a voice name (Helix), spoken by its system voice of that language, none keeps the browser's. Chrome cuts one long utterance short. */
export function speak(text: string, rate: number, lang?: string, voice?: string) {
  const s = api()
  if (!s) return
  const said: SpeechSynthesisUtterance[] = []
  const plain = plainWords(text)
  lang ??= scriptLang(plain)
  for (const words of sentences(plain)) {
    try {
      const u = new SpeechSynthesisUtterance(words)
      u.rate = rate
      if (lang) u.lang = lang
      said.push(u)
    } catch {}
  }
  const at = hushes
  const go = () => {
    if (at !== hushes) return
    const v = voice ? systemVoice(s, voice, lang) : null
    for (const u of said) {
      try {
        if (v) u.voice = v
        s.speak(u)
      } catch {}
    }
  }
  if (!voice || s.getVoices().length) go()
  else void voicesReady(s).then(go)
}

/** Stops what is being read and drops what waits. */
export function hush() {
  hushes++
  try {
    api()?.cancel()
  } catch {}
}
