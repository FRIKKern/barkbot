// The composer's line and Jump to latest (app/src/styles/composer.css): scrolled up with a refused
// file's line showing, the line sits above the round button, their boxes apart. Control: at the end,
// with no button, the line sits where it always did, 6 above the box. Then at 390, still scrolled up, a red line of three
// or more together with "Removed <name>" and its Undo: the three are apart. Last, at 390 with five refused files: at the
// end of the conversation its last words end above the lines, however many rows, and go back when the lines go; one who has
// scrolled up is not moved. Control: a line of two rows moves nothing. Run inside the stand-in's open conversation
// (behaviour.mjs), right after jumpLatest.
// BARKBOT_SHOTS=<folder> also saves a picture of the five files there, at the end and scrolled up (evidence for a person, no check reads it).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
      at: el ? el.scrollTop : null,
      last: box([...document.querySelectorAll('.transcript .bubble')].at(-1)),
      lines: box(document.querySelector('.convo > .composer-wrap > .composer-lines')),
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

    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows at 390').catch(() => {});
    await wait(300);
    const shot = async (name) => { if (!process.env.BARKBOT_SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
    const five = ['first', 'second', 'third', 'fourth', 'fifth'].map((n) => `the ${n} picture from the walk.heic`);
    // A HEIC is refused, and the red line names it. The PNG is taken: it waits in the box, and the red line of the drop before goes.
    const drop = async (names) => {
      await ev((all) => {
        const dt = new DataTransfer();
        for (const n of all) dt.items.add(n.endsWith('.png')
          ? new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))], n, { type: 'image/png' })
          : new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' }));
        document.querySelector('.convo .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      }, names);
      const refused = names[0].endsWith('.heic');
      await until(() => ev((is, name) => { const l = document.querySelector('.convo > .composer-wrap .picture-refused'); return is ? !!l?.textContent.includes(name) : !l && !!document.querySelector('.convo .attach-pic:not([data-read=reading])'); }, refused, names.at(-1)), 5000, refused ? 'the red line' : 'the waiting picture').catch(() => {});
      await wait(300);
      return read();
    };
    const scrollTo = async (up) => { await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight - el.clientHeight - by; el.dispatchEvent(new Event('scroll')); }, up); await wait(300); return read(); };
    const high = (r) => (r.line ? r.line.bottom - r.line.top : 0);
    const foot = (r) => (r.last && r.composer ? r.composer.top - r.last.bottom : NaN); // from the last words to the box
    const atIt = (r) => r.gap !== null && Math.abs(r.gap) < 1 && !r.button;
    const above = (r) => !!r.last && !!r.lines && r.last.bottom <= r.lines.top + 0.5;

    const rest = await read();
    const two = await drop(['a.heic']);
    precondition('at 390, at the end of thirty stored rows, one refused file gives a line of two rows at most', atIt(rest) && !rest.line && high(two) >= 28 && high(two) < 47, { rest, two });
    check('control: at 390 a red line of two rows or fewer moves nothing: the last words stand as far from the box as with no line', atIt(two) && Math.abs(foot(two) - foot(rest)) < 0.1 && Math.abs(two.at - rest.at) < 0.1, { rest, two });
    const tall = await drop(five);
    await shot('five-files-end');
    precondition('at 390 five refused files give a red line of three rows or more', high(tall) >= 63, tall);
    check('at 390, at the end, the last words end above a red line of three rows or more, and the conversation is still at its end', above(tall) && atIt(tall), tall);

    const away = await scrollTo(400);
    await shot('five-files-scrolled-up');
    precondition('scrolled up 400 with the five files refused, Jump to latest shows', !!away.button && !!away.line && Math.abs(away.gap - 400) < 2, away);
    const without = await drop(['the lake.png']);
    const again = await drop(five);
    check('one who has scrolled up is not moved when the lines go, nor when they come', !without.line && high(again) >= 63 && [without, again].every((r) => !!r.button && Math.abs(r.at - away.at) < 1), { away, without, again });

    await scrollTo(0);
    await ev(() => document.querySelector('.convo .attach-pic-remove')?.click());
    await until(async () => !!(await read()).undo, 3000, 'the line with Undo at the end').catch(() => {}); await wait(150);
    const more = await read();
    precondition('at the end, the red line of three rows or more and Removed with Undo show at once', !!more.undo && high(more) >= 63, more);
    check('at 390, at the end, the last words end above the line with Undo too, over the red one', above(more) && atIt(more), more);
    await until(async () => !(await read()).undo, 9000, 'the line with Undo to go').catch(() => {});
    const gone = await drop(['the lake.png']);
    check('when the lines go, the last words stand as far from the box as before, still at the end', !gone.line && !gone.undo && atIt(gone) && Math.abs(foot(gone) - foot(rest)) < 0.5, { rest, gone });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
  }
}
