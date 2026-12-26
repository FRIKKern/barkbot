// Where a line's button stands (Transcript.tsx .chat-error, .chat-note): beside its words, or alone on the row under them. The line's own words are
// made longer, a word at a time, until the button goes down: which words do that depends on the face and the width. React keeps the text it
// wrote, so the page is as before when `backTo` has put it back.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** `sel`: the button, `of`: its line. Beside short words: `gap` to them. Alone under longer ones: `starts`, from the line's left edge, and `words`, how many rows they take. */
export const lineActs = (ev, sel, of = '.chat-error') => ev((s, of) => {
  const line = document.querySelector(of), button = document.querySelector(s), text = line?.firstChild;
  if (!button || text?.nodeType !== Node.TEXT_NODE) return null;
  const was = text.data;
  const read = () => {
    const range = document.createRange(); range.selectNodeContents(text);
    const rows = [...range.getClientRects()].filter((r) => r.width > 1), last = rows.at(-1), b = button.getBoundingClientRect();
    return { beside: Math.abs(b.top - last.top) < 9, gap: Math.round(10 * (b.left - last.right)) / 10, starts: Math.round(10 * (b.left - line.getBoundingClientRect().left)) / 10, words: new Set(rows.map((r) => Math.round(r.top))).size };
  };
  text.data = 'It stopped.';
  const short = read();
  let long = short;
  for (let n = 1; n < 200 && long.beside; n++) { text.data = `It stopped ${'as it is '.repeat(n)}so.`; long = read(); }
  return { was, short, long };
}, sel, of);
export const backTo = (ev, was, of = '.chat-error') => ev((w, of) => { const text = document.querySelector(of)?.firstChild; if (text?.nodeType === Node.TEXT_NODE) text.data = w; }, was, of);
/** Beside its words with the room there was, about 8, and alone from the left edge. */
export const actsRight = (at) => !!at && at.short.beside && at.short.gap >= 4 && at.short.gap <= 14 && !at.long.beside && Math.abs(at.long.starts) <= 1;

/** The same of the button now on the page, at 390 in light and in dark, and the page as before after it. BARKBOT_SHOTS=<folder> saves <name>-alone-390-<theme>.png. */
export async function aloneAt390({ ev, page, wait }, sel, name, of = '.chat-error') {
  const alone = {};
  try {
    for (const theme of ['light', 'dark']) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 2, mobile: false });
      await ev((t) => { document.documentElement.dataset.theme = t; }, theme); await wait(350);
      alone[theme] = await lineActs(ev, sel, of); await wait(300);
      if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}-alone-390-${theme}.png`), Buffer.from(data, 'base64')); }
      if (alone[theme]) await backTo(ev, alone[theme].was, of);
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride'); await ev(() => { delete document.documentElement.dataset.theme; }); await wait(350);
  }
  return alone;
}
