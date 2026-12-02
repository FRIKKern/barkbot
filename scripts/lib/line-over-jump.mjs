// The composer's line and Jump to latest (app/src/styles/composer.css): scrolled up with a refused
// file's line showing, the line sits above the round button, their boxes apart. Control: at the end,
// with no button, the line sits where it always did, 6 above the box. Run inside the stand-in's open
// conversation (behaviour.mjs), right after jumpLatest.
export async function lineOverJump({ check, precondition, ev, open, base, until, wait, stub }) {
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
    const el = document.querySelector('.transcript');
    ok({
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      line: box(document.querySelector('.convo > .composer-wrap .picture-refused')),
      button: box(document.querySelector('button[aria-label="Jump to latest"]')),
      composer: box(document.querySelector('.convo > .composer-wrap .composer')),
    });
  }))));
  const heic = 'apart.heic';
  await ev((n) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' })); document.querySelector('.convo .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, heic);
  await until(async () => !!(await read()).line, 5000, 'the refusal line').catch(() => {});
  const atEnd = await read();
  precondition('at the end of thirty stored rows, a dropped HEIC leaves its line above the composer', !!atEnd.line && !!atEnd.composer && atEnd.gap !== null && atEnd.gap < 1, atEnd);
  check('control: at the end, with no Jump to latest, the line sits where it does today (its 28 row 6 above the box)',
    !!atEnd.line && !!atEnd.composer && !atEnd.button && Math.abs(atEnd.composer.top - atEnd.line.bottom - 6) < 1, atEnd);
  await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
  await until(async () => !!(await read()).button, 3000, 'Jump to latest').catch(() => {});
  const up = await read();
  const apart = (a, b) => !!a && !!b && (a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5);
  check("scrolled up with a refused file's line showing, the line's box and Jump to latest's box do not overlap",
    !!up.line && !!up.button && apart(up.line, up.button), up);
  stub.rows = [];
}
