// Jump to latest (app/src/components/Transcript.tsx): thirty stored rows, scrolled to the top, show
// the round button above the composer; a press leaves the transcript at its end and the button gone.
// Control: at the end there is none. Run inside the stand-in's open conversation (behaviour.mjs).
export async function jumpLatest({ check, precondition, ev, open, base, until, wait, stub }) {
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = document.querySelector('button[aria-label="Jump to latest"]');
    const c = document.querySelector('.convo > .composer-wrap');
    ok(el ? { gap: el.scrollHeight - el.scrollTop - el.clientHeight, top: el.scrollTop, over: el.scrollHeight - el.clientHeight, button: !!b, aboveComposer: !!b && !!c && b.getBoundingClientRect().bottom <= c.getBoundingClientRect().top + 1 } : null);
  }))));
  const atEnd = await read();
  precondition('thirty stored rows overflow the transcript, pinned to its end', !!atEnd && atEnd.over > 400 && atEnd.gap < 1, atEnd);
  check('control: at the end of the conversation there is no Jump to latest', !!atEnd && !atEnd.button, atEnd);
  await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
  await until(async () => (await read())?.button, 3000, 'Jump to latest').catch(() => {});
  const up = await read();
  await ev(() => document.querySelector('button[aria-label="Jump to latest"]')?.click());
  await until(async () => { const r = await read(); return !!r && r.gap < 1 && !r.button; }, 5000, 'the transcript at its end').catch(() => {});
  await wait(300);
  const after = await read();
  check('thirty stored rows, scrolled to the top: Jump to latest shows above the composer, a press leaves the transcript at its end and the button gone',
    !!up && up.top < 1 && up.button && up.aboveComposer && !!after && after.gap < 1 && !after.button, { up, after });
  stub.rows = [];
}
