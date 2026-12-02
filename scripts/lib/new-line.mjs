// The New line on the live page (app/src/components/Transcript.tsx newAt, app/src/chat/seen.ts).
// A conversation opened with stored rows past what this browser last saw of it (localStorage
// barkbot.seen.<session>) shows one labelled rule, role=separator 'New messages', directly above the
// first such row; a send takes it away; with every row seen there is none.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function newLine({ check, precondition, ev, open, base, until, wait, stub, page, session }) {
  const look = () => ev(() => {
    const kids = [...document.querySelectorAll('.transcript .column > *')];
    const lines = kids.filter((e) => e.matches('[role="separator"][aria-label="New messages"]'));
    const under = lines[0] ? kids.slice(kids.indexOf(lines[0]) + 1).find((e) => e.querySelector('.bubble')) : null;
    return { lines: lines.length, word: lines[0]?.textContent.trim() ?? null, under: under?.querySelector('.bubble-text')?.innerText.trim() ?? null,
      texts: kids.map((e) => e.querySelector('.bubble-text')?.innerText.trim()).filter(Boolean) };
  });
  const at = (seq, role, text) => ({ seq, role, source_markdown: text, inserted_at: `2026-11-15T10:00:0${seq}Z` });
  stub.rows = [at(1, 'user', 'row one'), at(2, 'assistant', 'row two'), at(3, 'assistant', 'row three'), at(4, 'assistant', 'row four')];
  const opened = async (seen) => {
    await open(`${base}/`);
    await ev((k, v) => localStorage.setItem(k, v), `barkbot.seen.${session}`, String(seen));
    await open(`${base}/`);
    await until(async () => (await look()).texts.length >= 4, 30000, 'the stored rows').catch(() => {});
    await wait(300);
    return look();
  };
  let s = await opened(2);
  precondition('the live page shows the four stored rows', ['row one', 'row two', 'row three', 'row four'].every((t) => s.texts.includes(t)), { s });
  check('seen seq 2 stored, rows 1..4: one New separator, directly above row 3', s.lines === 1 && s.word === 'New' && s.under === 'row three', { s });
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'after the line' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until(async () => (await look()).texts.includes('after the line'), 8000, 'our message').catch(() => {});
  s = await look();
  precondition('our message shows', s.texts.includes('after the line'), { s });
  check('after a send the New separator is gone', s.lines === 0, { s });
  s = await opened(4);
  precondition('the live page shows the four stored rows again', s.texts.includes('row four'), { s });
  check('seen seq 4 stored, rows 1..4: no New separator', s.lines === 0, { s });
  stub.rows = [];
}
