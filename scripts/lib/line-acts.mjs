// Where a red line's button stands (Transcript.tsx .chat-error): beside its words, or alone on the row under them. The line's own words are
// made longer, a word at a time, until the button goes down: which words do that depends on the face and the width. React keeps the text it
// wrote, so the page is as before when `backTo` has put it back.

/** `sel`: the button. Beside short words: `gap` to them. Alone under longer ones: `starts`, from the line's left edge, and `words`, how many rows they take. */
export const lineActs = (ev, sel) => ev((s) => {
  const line = document.querySelector('.chat-error'), button = document.querySelector(s), text = line?.firstChild;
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
}, sel);
export const backTo = (ev, was) => ev((w) => { const text = document.querySelector('.chat-error')?.firstChild; if (text?.nodeType === Node.TEXT_NODE) text.data = w; }, was);
/** Beside its words with the room there was, about 8, and alone from the left edge. */
export const actsRight = (at) => !!at && at.short.beside && at.short.gap >= 4 && at.short.gap <= 14 && !at.long.beside && Math.abs(at.long.starts) <= 1;
