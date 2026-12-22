// What the panel's Voice row and its window say, for the rules that need it. Since Grok 1.11.1 (decision
// 0014) the row reads the voice's name alone; the speed and the language are read in the window it opens
// (app/src/components/overlays/VoiceDialog.tsx), so a rule that reads them opens the window as a press does
// and closes it again with the same row. voice-window.mjs holds the window itself, by pointer and keys.
export const VOICE = 'button[data-picker="voice-picker"]';
export const LANGUAGE = '.voice-dialog [role=combobox][aria-label="Language"]';
const WINDOW = '[role=dialog][aria-label=Voice]';

export function voiceCard({ ev, until }) {
  const isOpen = () => ev((w) => !!document.querySelector(w), WINDOW);
  /** The row's own words. */
  const row = () => ev((v) => document.querySelector(v)?.querySelector('.pick-line')?.textContent?.trim() ?? null, VOICE);
  const press = async (want) => {
    if ((await isOpen()) === want) return;
    await ev((v) => document.querySelector(v)?.click(), VOICE);
    await until(async () => (await isOpen()) === want, 5000, `the Voice window to be ${want ? 'open' : 'closed'}`).catch(() => {});
  };
  const open = () => press(true), close = () => press(false);
  /** The row's voice, and the speed and language its window shows; the window is left as it was found. */
  const read = async () => {
    const was = await isOpen();
    await open();
    const inside = await ev(([w, l]) => ({
      speed: document.querySelector(`${w} .speed-value`)?.textContent.trim() ?? null,
      language: document.querySelector(l)?.textContent.trim() ?? null,
      checked: [...document.querySelectorAll(`${w} [role=radio][aria-checked=true] .voice-name`)].map((n) => n.textContent.trim()),
    }), [WINDOW, LANGUAGE]);
    const got = { voice: await row(), ...inside };
    if (!was) await close();
    return got;
  };
  /** The voice and the speed in a word, "Eve 1.5x": the row's name, and only when the window has it checked too. */
  const card = async () => { const r = await read(); return r.voice && r.checked.join() === r.voice ? `${r.voice} ${r.speed}` : r; };
  /** Pick a language in the window's list, by its rows; answers what the Language row then says. */
  const pickLanguage = async (name) => {
    await open();
    await ev((l) => document.querySelector(l)?.click(), LANGUAGE);
    await until(() => ev((n) => [...document.querySelectorAll('[role=option]')].some((o) => o.textContent.trim() === n), name), 5000, 'the Language list').catch(() => {});
    await ev((n) => [...document.querySelectorAll('[role=option]')].find((o) => o.textContent.trim() === n)?.click(), name);
    const said = () => ev((l) => document.querySelector(l)?.textContent.trim() ?? null, LANGUAGE);
    await until(async () => (await said()) === name, 5000, `Language to read ${name}`).catch(() => {});
    const now = await said();
    await close();
    return now;
  };
  return { row, open, close, read, card, pickLanguage };
}
