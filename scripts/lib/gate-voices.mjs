// Gate A's speech voices: one fixed list, put in every gate page before it loads (gate.mjs), so the
// Voice dialog's third line (VoiceDialog.tsx, chat/speak.ts voiceLines) no longer depends on the
// measuring computer. Before, each card took the system voice at its index among this Chrome's own
// voices (a Mac lists 180, 41 of them English, twins among them) as they stood when the gate measured
// (a voiceschanged early or late): names that landed on an earlier name's voice were dimmed to 66 %
// (voice.css .voice-card:has(.voice-system[data-alike])), where the oracle draws every name in full
// ink. (Since 1.11.1, decision 0014, the line is a hint on the card and dims nothing, so nothing here can move
// a case; the fixed list stays, so a gate page never depends on the measuring computer's voices.) 18 of oracle-voice-picker's 158 cases on one Mac, 10 of oracle-voice-picker-end's 41 on one run.
//
// What the recordings assumed: parity/gate-a/oracle-voice-picker*.json were recorded on 2026-11-27 and
// -29, before the third line existed (#666, 2026-12-02), so every name in its own look, none alike, as
// the oracle (Grok Bot 1.3.0, which has no such line) draws them. The list here keeps that: 28 English
// voices, each its own voiceURI, one per name in data.ts `voices`, so each name reads its own voice and
// none 'sounds like' another.
//
// Gate only: this file is read by scripts/gate.mjs, never imported by the app (app/src), so no app
// build carries it; scripts/gate-voices.test.mjs checks both, and the dimmed set this list gives.

/** The window property the stub sets: gate.mjs refuses to measure a page without it. */
export const GATE_VOICES_FLAG = '__barkbotGateVoices';

/** 28 distinct en-US voices, one per voice name (data.ts `voices`, 28 names). */
export const gateVoices = Array.from({ length: 28 }, (_, i) => {
  const name = `Gate voice ${String(i + 1).padStart(2, '0')}`;
  return { name, lang: 'en-US', voiceURI: `barkbot-gate-voice-${i + 1}`, localService: true, default: i === 0 };
});

/** The init script (Page.addScriptToEvaluateOnNewDocument): a speechSynthesis that lists gateVoices
 *  from the first read, speaks nothing, and fires voiceschanged only when the gate dispatches it. */
export const gateVoicesScript = `(() => {
  const list = ${JSON.stringify(gateVoices)};
  const synth = new EventTarget();
  Object.assign(synth, {
    getVoices: () => list.map((v) => ({ ...v })),
    speak() {}, cancel() {}, pause() {}, resume() {},
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
  });
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, ${JSON.stringify(GATE_VOICES_FLAG)}, { value: list.length, configurable: true });
})()`;

/** In the page (page.evaluate): fires voiceschanged once, as Chrome does when its voices arrive, and
 *  says how many voices the stub lists (0: the stub is not in, a real list would be measured). */
export function fireVoicesChanged(flag) {
  const n = window[flag] ?? 0;
  if (n) window.speechSynthesis.dispatchEvent(new Event('voiceschanged'));
  return n;
}
