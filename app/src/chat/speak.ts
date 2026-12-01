// Voice chat reads the bot's replies aloud with the browser's speech synthesis, at the bot's kept
// speed and in its language (the Voice chat card). No speechSynthesis: nothing is spoken.

// Read when called, not at load: the API may be missing (an older browser, a server render).
const api = () => (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined' ? null : window.speechSynthesis)

/** Queues `text` to be read aloud at `rate` (0.5-2); `lang` a BCP-47 tag, none keeps the browser's. */
export function speak(text: string, rate: number, lang?: string) {
  const s = api()
  const words = text.trim()
  if (!s || !words) return
  try {
    const u = new SpeechSynthesisUtterance(words)
    u.rate = rate
    if (lang) u.lang = lang
    s.speak(u)
  } catch {}
}

/** Stops what is being read and drops what waits. */
export function hush() {
  try {
    api()?.cancel()
  } catch {}
}
