// The composer's line and Jump to latest (app/src/styles/composer.css): scrolled up with a refused
// file's line showing, the line sits above the round button, their boxes apart. Control: at the end,
// with no button, the line sits where it always did, 6 above the box. Then at 390, still scrolled up, a red line of three
// or more together with "Removed <name>" and its Undo: the three are apart. Run inside the stand-in's open
// conversation (behaviour.mjs), right after jumpLatest.
export async function lineOverJump({ check, precondition, ev, open, base, until, wait, stub, page }) {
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
      undo: box(document.querySelector('.convo > .composer-wrap .composer-undo [role=status]')),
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
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 0, mobile: false }); await wait(300);
    await ev(() => {
      const dt = new DataTransfer();
      for (const n of ['first', 'second', 'third']) dt.items.add(new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], `the ${n} picture from the walk.heic`, { type: 'image/heic' }));
      dt.items.add(new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))], 'the lake.png', { type: 'image/png' }));
      document.querySelector('.convo .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    await until(() => ev(() => !!document.querySelector('.convo .attach-pic:not([data-read=reading]) .attach-pic-remove')), 5000, 'the waiting picture').catch(() => {});
    await ev(() => { document.querySelector('.convo .attach-pic-remove')?.click(); const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
    await until(async () => { const r = await read(); return !!r.undo && !!r.button; }, 3000, 'the line with Undo').catch(() => {}); await wait(150);
    const both = await read();
    precondition('at 390, scrolled up, a red line of three or more, Removed with Undo and Jump to latest show at once', !!both.undo && !!both.button && !!both.line && both.line.bottom - both.line.top >= 54, both);
    check('at 390 the red line, the line with Undo and Jump to latest stand apart, in that order up from the button', !!both.undo && !!both.button && !!both.line && both.line.bottom <= both.button.top + 0.5 && both.undo.bottom <= both.line.top + 0.5, both);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
  }
}
