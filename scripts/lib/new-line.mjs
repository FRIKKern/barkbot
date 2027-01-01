// The New line (app/src/chat/seen.ts, app/src/components/Transcript.tsx). A conversation opened with
// replies stored after the highest row it showed while the tab was visible draws a 'New' separator
// over the first of them; a send takes it away; with every row seen there is none. When the new
// replies are taller than the window, the transcript opens with the line at its top, not at its end.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section). The harness's
// open() clears every kept seen seq, so each case sets its own on an empty page and reloads.
export async function newLine({ check, precondition, ev, open, reload, base, until, wait, stub, page, session }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('new-line') ? `new ${e.getAttribute('role')} ${e.getAttribute('aria-label')} ${e.textContent.trim()}` : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim().split('\n')[0]}` : null).filter(Boolean));
  const at = (seq, role, text) => ({ seq, role, source_markdown: text, inserted_at: `2026-11-15T10:00:0${seq}Z` });
  const opened = async (seen, list) => {
    stub.rows = [];
    await open(`${base}/`);
    await ev((k, v) => localStorage.setItem(k, v), `barkbot.seen.${session}`, String(seen));
    stub.rows = list;
    await reload();
    await until(async () => (await rows()).filter((x) => !x.startsWith('new')).length >= list.length, 30000, 'the stored rows').catch(() => {});
    await wait(300);
    return rows();
  };
  const four = [at(1, 'user', 'one'), at(2, 'assistant', 'two'), at(3, 'assistant', 'three'), at(4, 'assistant', 'four')];
  let r = await opened(2, four);
  precondition('the live page shows the four stored rows', r.filter((x) => !x.startsWith('new')).length === 4, { r });
  const lines = r.filter((x) => x.startsWith('new'));
  check("seen seq 2, rows 1..4: one separator 'New messages' reading New, directly above row 3",
    lines.length === 1 && lines[0] === 'new separator New messages New' && r[r.indexOf(lines[0]) + 1] === 'assistant three' && r[r.indexOf(lines[0]) - 1] === 'assistant two', { r });
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'thanks' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until(async () => (await rows()).includes('user thanks'), 8000, 'our message').catch(() => {});
  await wait(200);
  r = await rows();
  check('after a send the New line is gone', r.includes('user thanks') && !r.some((x) => x.startsWith('new')), { r });
  r = await opened(4, four);
  check('seen seq 4, rows 1..4: no New line (control)', r.length === 4 && !r.some((x) => x.startsWith('new')), { r });
  // New replies taller than the window: the line at the transcript's top (its padding), the end below.
  const tall = (n) => Array.from({ length: 60 }, (_, i) => `${n} line ${i + 1}`).join('\n\n');
  await opened(2, [at(1, 'user', 'one'), at(2, 'assistant', 'two'), at(3, 'assistant', tall('three')), at(4, 'assistant', tall('four'))]);
  const place = await ev(() => {
    const box = document.querySelector('.transcript'), line = box.querySelector('.new-line');
    return { top: line ? line.getBoundingClientRect().top - box.getBoundingClientRect().top - parseFloat(getComputedStyle(box).paddingTop) : null,
      below: box.scrollHeight - box.scrollTop - box.clientHeight };
  });
  check('new replies taller than the window: it opens with the New line at the top, not scrolled to the end', place.top !== null && Math.abs(place.top) < 2 && place.below > 100, { place });
  // A reader can scroll before the last batch of the opening history arrives.
  const first = await opened(4, [four[0], at(2, 'assistant', tall('two'))]);
  const stream = stub.streams.findLast((s) => s.sid === session && !s.destroyed);
  const jump = () => ev(() => {
    const b = document.querySelector('.jump-latest');
    return {top: document.querySelector('.transcript').scrollTop, button: !!b, dot: !!b?.querySelector('.jump-dot'), description: b?.getAttribute('aria-description')};
  });
  precondition('two rows with a long reply are loaded on the opening stream', !!stream && first.length === 2 && first[1].startsWith('assistant two line 1'), {first});
  await ev(() => { document.querySelector('.transcript').scrollTop = 0; });
  await until(async () => (await jump()).button, 5000, 'Jump to latest above the loaded end');
  const up = await jump();
  precondition('no new reply before the last batch', up.top === 0 && !up.dot && up.description === null, up);
  const row = (r) => stream.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`);
  row(at(3, 'user', 'three'));
  row(four[3]);
  await until(async () => (await rows()).includes('assistant four'), 5000, 'the old answer');
  await ev(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  const seen = await jump();
  check('already seen through row four: its late arrival leaves Jump to latest plain and the reader in place',
    seen.button && seen.top === up.top && !seen.dot && seen.description === null && (await rows()).length === 4, seen);
  row(at(5, 'user', 'five'));
  row(at(6, 'assistant', 'six'));
  await until(async () => (await rows()).includes('assistant six') && (await jump()).dot, 5000, 'the unseen answer and dot');
  const fresh = await jump();
  check('row six is new below the reader and lights the dot', fresh.top === up.top && fresh.description === 'New reply below', fresh);
  stub.rows = [];
}
