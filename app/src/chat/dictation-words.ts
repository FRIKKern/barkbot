// Spoken punctuation in English dictation (Composer.tsx's Start voice input). Chrome's recognizer
// puts no marks on desktop, so 'comma', 'period', 'full stop', 'question mark', 'exclamation mark',
// 'new line' and 'new paragraph' said in an English language (en-*) become , . ? ! and a line break
// ('\n'), joined to the word before; the word after a sentence end starts with a capital. Other
// languages are left as heard. Pure: the same heard words give the same text, interim or final.
const WORDS: [RegExp, string][] = [
  [/\bnew (?:line|paragraph)\b/gi, '\n'],
  [/\bfull stop\b/gi, '.'],
  [/\bperiod\b/gi, '.'],
  [/\bquestion mark\b/gi, '?'],
  [/\bexclamation (?:mark|point)\b/gi, '!'],
  [/\bcomma\b/gi, ','],
]

export function dictationWords(heard: string, lang: string): string {
  if (!/^en(?:-|$)/i.test(lang)) return heard
  let text = heard
  for (const [word, mark] of WORDS) text = text.replace(word, mark)
  return text
    .replace(/[ \t]+([,.?!])/g, '$1')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/([.?!][ \t\n]+)(\p{Ll})/gu, (_, end: string, first: string) => end + first.toUpperCase())
}
