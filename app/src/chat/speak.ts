// Voice chat reads the bot's replies aloud with the browser's speech synthesis, at the bot's kept
// speed and in its language (the Voice chat card). No speechSynthesis: nothing is spoken.

// Read when called, not at load: the API may be missing (an older browser, a server render).
const api = () => (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined' ? null : window.speechSynthesis)

/** The words a reader hears in a markdown reply: marks dropped, a link as its words, code blocks as "code block",
 *  emoji left out (a speech engine would read each one's long name). */
export function plainWords(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?(```|$)/g, '\ncode block.\n')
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

/** Splits plain words into sentence-sized pieces: at . ! ? followed by a space, and at line ends. */
export function sentences(words: string) {
  return words.split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter(Boolean)
}

/** Queues `text` (markdown) to be read aloud, one utterance per sentence, at `rate` (0.5-2);
 *  `lang` a BCP-47 tag, none keeps the browser's. Chrome cuts one long utterance short. */
export function speak(text: string, rate: number, lang?: string) {
  const s = api()
  if (!s) return
  for (const words of sentences(plainWords(text))) {
    try {
      const u = new SpeechSynthesisUtterance(words)
      u.rate = rate
      if (lang) u.lang = lang
      s.speak(u)
    } catch {}
  }
}

/** Stops what is being read and drops what waits. */
export function hush() {
  try {
    api()?.cancel()
  } catch {}
}
