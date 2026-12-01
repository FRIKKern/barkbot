// The New line (app/src/components/Transcript.tsx, app/src/chat/seen.ts): a conversation opened with
// replies stored after the last row you saw there shows one labelled rule above the first of them;
// it goes once you send. What was seen is kept in localStorage by conversation id. behaviour.mjs's
// open() forgets it (the stand-in reuses one conversation with other rows), so this rule opens the
// page, sets the kept seq by hand and reloads. Run inside the stand-in's open conversation (behaviour.mjs).
export async function newLine({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.matches('[role="separator"][aria-label="New messages"]') ? 'new' : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim()}` : null).filter(Boolean));
  const row = (seq, role, text) => ({ seq, role, source_markdown: text });
  const all = ['user row one', 'assistant row two', 'assistant row three', 'assistant row four'];
  stub.rows = [row(1, 'user', 'row one'), row(2, 'assistant', 'row two'), row(3, 'assistant', 'row three'), row(4, 'assistant', 'row four')];
  const settled = async () => {
    await until(async () => (await rows()).includes('assistant row four'), 30000, 'the stored rows').catch(() => {});
    await wait(300);
    return rows();
  };
  const kept = () => ev(() => Object.keys(localStorage).filter((k) => k.startsWith('barkbot.seen.')).map((k) => [k, localStorage.getItem(k)]));
  // Opened once, the page keeps what it showed: its key names the conversation.
  await open(`${base}/`);
  await settled();
  const first = await kept();
  precondition('opening the conversation keeps the seen seq of its last row (4) under one key', first.length === 1 && first[0][1] === '4', { first });
  const shownWith = async (n) => {
    await ev((k, v) => localStorage.setItem(k, v), first[0]?.[0] ?? 'barkbot.seen.none', String(n));
    await page.send('Page.reload', {});
    await wait(500);
    return settled();
  };
  let r = await shownWith(2);
  precondition('the live page shows the four stored rows', all.every((x) => r.includes(x)), { r });
  check('seen seq 2 kept, rows 1..4: one New separator, directly above row 3',
    r.filter((x) => x === 'new').length === 1 && r[r.indexOf('assistant row three') - 1] === 'new', { r });
  // A send from the page: the line goes.
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'after the line' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until(async () => (await rows()).includes('user after the line'), 8000, 'our message').catch(() => {});
  await wait(200);
  r = await rows();
  precondition('the message sent shows', r.includes('user after the line'), { r });
  check('after a send, the New separator is gone', !r.includes('new'), { r });
  // Control: everything seen, no line.
  r = await shownWith(4);
  precondition('the live page shows the four stored rows again', all.every((x) => r.includes(x)), { r });
  check('control: seen seq 4 kept, rows 1..4: no New separator', !r.includes('new'), { r });
  stub.rows = [];
}
