// The composer's line and Jump to latest (app/src/styles/composer.css): scrolled up with a refused
// file's line showing, the line sits above the round button, their boxes apart. Control: at the end,
// with no button, the line sits where it always did, 6 above the box. Then at 390, still scrolled up, a red line of three
// or more together with "Removed <name>" and its Undo: the three are apart. Last, at 390 with five refused files: at the
// end of the conversation its last words end above the lines, however many rows, and go back when the lines go; one who has
// scrolled up is not moved. Control: a line of two rows moves nothing. There too, scrolled up: nothing of a message is seen beside
// the red line, with five rows or one (read from the picture), and a message reached by Alt+Up stands whole above the lines (oneMessage.ts
// bringIn). Control: with no line it stands 4 above the box. Then lineOverRest, below: Find, the lines in a conversation 700 wide,
// and a picture's buttons. Run inside the stand-in's open conversation
// (behaviour.mjs), right after jumpLatest.
// BARKBOT_SHOTS=<folder> also saves pictures of the five files there, at the end, scrolled up and with a message reached by Alt+Up, and of the one row, and those lineOverRest names (evidence for a person, no check reads it).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from './pixels.mjs';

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
  const ground = await ev(() => { const [g, w] = ['.composer-refused', '.picture-refused'].map((s) => document.querySelector(`.convo > .composer-wrap ${s}`)?.getBoundingClientRect()); return g && w ? { window: innerWidth, ground: [g.left, g.right], words: [w.left, w.right] } : null; });
  check("control: in a wide window the red line's ground is as wide as its words, no more", !!ground && ground.window >= 600 && ground.ground.every((x, i) => Math.abs(x - ground.words[i]) < 0.1), ground);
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
    // `says`: what the red line then says, null when it is to go.
    const drop = async (names, says = names[0].endsWith('.heic') ? names.at(-1) : null) => {
      await ev((all) => {
        const dt = new DataTransfer();
        for (const n of all) dt.items.add(n.endsWith('.png')
          ? new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))], n, { type: 'image/png' })
          : new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' }));
        document.querySelector('.convo .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      }, names);
      const refused = says !== null;
      await until(() => ev((is, name) => { const l = document.querySelector('.convo > .composer-wrap .picture-refused'); return is ? !!l?.textContent.includes(name) : !l && !!document.querySelector('.convo .attach-pic:not([data-read=reading])'); }, refused, says), 5000, refused ? 'the red line' : 'the waiting picture').catch(() => {});
      await wait(300);
      return read();
    };
    const scrollTo = async (up) => { await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight - el.clientHeight - by; el.dispatchEvent(new Event('scroll')); }, up); await wait(300); return read(); };
    const high = (r) => (r.line ? r.line.bottom - r.line.top : 0);
    const foot = (r) => (r.last && r.composer ? r.composer.top - r.last.bottom : NaN); // from the last words to the box
    const atIt = (r) => r.gap !== null && Math.abs(r.gap) < 1 && !r.button;
    const above = (r) => !!r.last && !!r.lines && r.last.bottom <= r.lines.top + 0.5;

    // One of your messages, seven from the end, with its foot at `y`: scrolled up. Twice, as rows far off have a guessed height until they are drawn.
    const footAt = async (y) => {
      for (let i = 0; i < 2; i++) {
        await ev((to) => { const el = document.querySelector('.transcript'), row = [...el.querySelectorAll('.turn-user[data-key]')].at(-4); el.scrollTop += row.getBoundingClientRect().bottom - to; el.dispatchEvent(new Event('scroll')); }, y);
        await wait(300);
      }
      return mine();
    };
    const mine = async () => ({ ...await read(), ...await ev(() => {
      const row = [...document.querySelectorAll('.transcript .turn-user[data-key]')].at(-4), b = row.querySelector('.bubble').getBoundingClientRect(), r = row.getBoundingClientRect();
      return { row: { top: r.top, bottom: r.bottom }, bubble: { top: b.top, bottom: b.bottom, right: b.right }, on: document.activeElement === row };
    }) });
    // Alt+Up to that message from the one under it, given the focus where the conversation stands.
    const altUp = async () => {
      await ev(() => { const rows = [...document.querySelectorAll('.transcript [data-key]')], row = [...document.querySelectorAll('.transcript .turn-user[data-key]')].at(-4); rows[rows.indexOf(row) + 1].focus({ preventScroll: true }); });
      const from = await mine();
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, modifiers: 1 });
      await wait(300);
      return { from, to: await mine() };
    };
    // Beside the red line's words, from their ends to the window's: how many points are not the page's own colour (the colour 2 in from the edge).
    // `within`: from where to where it looks across, in a window `wide` wide.
    const beside = async (r, within = { left: 0, right: 390 }, wide = 390) => {
      const img = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data), by = img.width / wide, page0 = img.at(Math.round((within.left + 2) * by), Math.round((r.line.top + 2) * by));
      const seen = [];
      for (let y = Math.ceil((r.line.top + 1) * by); y < Math.floor((r.line.bottom - 1) * by); y++) for (let x = Math.ceil(within.left * by); x < Math.floor(within.right * by); x++) {
        if (x >= Math.floor(r.line.left * by) && x < Math.ceil(r.line.right * by)) continue;
        if (img.at(x, y).some((v, i) => Math.abs(v - page0[i]) > 3)) seen.push(x / by);
      }
      return { points: seen.length, from: seen.length ? Math.min(...seen) : null, to: seen.length ? Math.max(...seen) : null };
    };
    // The words of the red line as they stand, and as they stand with a ground only as wide as they are.
    const words = () => ev(() => {
      const g = document.querySelector('.convo > .composer-wrap .composer-refused'), w = g.querySelector('.picture-refused');
      const at = () => { const r = document.createRange(); r.selectNodeContents(w); return [...r.getClientRects()].map((q) => [q.left, q.top, q.right, q.bottom]); };
      const now = at(); g.style.alignSelf = 'center'; const narrow = at(); g.style.alignSelf = '';
      return { now, narrow };
    });
    const same = ({ now, narrow }) => now.length > 0 && now.length === narrow.length && now.every((q, i) => q.every((v, k) => Math.abs(v - narrow[i][k]) < 0.1));
    const behind = (r) => !!r.line && !!r.button && r.bubble.top < r.line.bottom - 10 && r.bubble.bottom > r.line.top + 10 && r.bubble.right > 372;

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

    const under = await footAt(again.line.bottom - 10);
    precondition('at 390, scrolled up, one of your messages lies behind the red line of five files, out past its end', behind(under) && high(under) >= 63, under);
    const sides = await beside(under), broken = await words();
    check('at 390, scrolled up, nothing of a message is seen beside a red line of three rows or more', sides.points === 0, { sides, under });
    check('control: its words break and stand as they do on a ground as wide as they are', same(broken), broken);
    const reached = await altUp();
    await shot('five-files-alt-up');
    precondition('before Alt+Up that message has its foot behind the lines, and the focus is not on it', !reached.from.on && reached.from.row.bottom > reached.from.lines.top + 10 && reached.from.row.bottom < reached.from.composer.top - 4, reached.from);
    check('a message reached by Alt+Up stands whole above the lines, 4 over them, and under the header', reached.to.on && !!reached.to.button && Math.abs(reached.to.lines.top - reached.to.row.bottom - 4) <= 1 && reached.to.row.top >= 59, reached);

    await scrollTo(0);
    await ev(() => document.querySelector('.convo .attach-pic-remove')?.click());
    await until(async () => !!(await read()).undo, 3000, 'the line with Undo at the end').catch(() => {}); await wait(150);
    const more = await read();
    precondition('at the end, the red line of three rows or more and Removed with Undo show at once', !!more.undo && high(more) >= 63, more);
    check('at 390, at the end, the last words end above the line with Undo too, over the red one', above(more) && atIt(more), more);
    await until(async () => !(await read()).undo, 9000, 'the line with Undo to go').catch(() => {});
    const gone = await drop(['the lake.png']);
    check('when the lines go, the last words stand as far from the box as before, still at the end', !gone.line && !gone.undo && atIt(gone) && Math.abs(foot(gone) - foot(rest)) < 0.5, { rest, gone });

    await footAt(gone.composer.top + 20);
    const bare = await altUp();
    check('control: with no line, a message reached by Alt+Up stands 4 above the message box, as before', !bare.to.line && bare.to.on && bare.from.row.bottom > bare.from.composer.top + 10 && Math.abs(bare.to.composer.top - bare.to.row.bottom - 4) <= 1, bare);
    // One row, shorter than the messages are wide: five more pictures than a message takes.
    const few = await drop(['one.png', 'two.png', 'three.png', 'four.png', 'five.png'], 'four pictures and files at most');
    const short = few.line ? await footAt(few.line.bottom + 20) : few;
    await shot('one-row-scrolled-up');
    precondition('at 390, scrolled up, one of your messages lies behind a red line of one row, narrower than the conversation', !!short.line && high(short) < 30 && short.line.right < 360 && behind(short), short);
    const ends = await beside(short), one = await words();
    check('at 390, scrolled up, nothing of a message is seen beside a red line of one row', ends.points === 0, { ends, short });
    check('control: the words of the one row stand as they do on a ground as wide as they are', same(one), one);

    await lineOverRest({ check, precondition, ev, open, base, until, wait, stub, page, read, drop, shot, footAt, beside, high, five });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
  }
}

// The rest of what lies over the conversation's foot, with lineOverJump's own hands. Find: a match behind the red line of five files is
// brought above it, at 390 and in a low window, where the middle lies behind the line too. Control: with no line a match that far down
// stays, and one lower goes to the middle, as before. In a conversation 700 wide, in a window with the panel: nothing of a message is seen
// beside a red or a quiet line of several rows (read from the picture). Control: a short quiet line is no bar, the message goes on beside it.
// Last, a picture's own buttons under the pointer, behind the red line: the line looks the same with them and without. Control: above
// the line they are seen. The quiet line's words are put into it here: only how it looks is held.
// Pictures: find-above-five-files, find-low-window, red-line-700, quiet-line-700, quiet-short-700, picture-buttons-700.
async function lineOverRest({ check, precondition, ev, open, base, until, wait, stub, page, read, drop, shot, footAt, beside, high, five }) {
  const size = (width, height = 800) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  // From an empty box: the pictures that wait in it are taken out.
  for (let i = 0; i < 6 && await ev(() => { const x = document.querySelector('.convo .attach-pic-remove'); x?.click(); return !!x; }); i++) await wait(200);
  await wait(500);
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows, for Find').catch(() => {});
  await wait(300);

  const found = async () => ({ ...await read(), ...await ev(() => {
    const reg = globalThis.CSS?.highlights, cur = reg ? [...(reg.get('find-current') ?? [])][0] : document.querySelector('.find-current');
    const m = cur?.getBoundingClientRect(), v = document.querySelector('.transcript').getBoundingClientRect();
    return { count: document.querySelector('.find-count')?.textContent ?? null, match: m ? { top: m.top, bottom: m.bottom } : null, view: { top: v.top, bottom: v.bottom } };
  }) });
  // The match with its foot `up` above the message box, then Enter in Find's field, which looks for it again. Twice, as footAt.
  const findFrom = async (up) => {
    for (let i = 0; i < 2; i++) {
      const { match, view } = await found();
      if (match) await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop += by; el.dispatchEvent(new Event('scroll')); }, match.bottom - (view.bottom - up));
      await wait(300);
    }
    const from = await found();
    await ev(() => document.querySelector('.find-field')?.focus());
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await wait(600);
    return { from, to: await found() };
  };
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  await ev(() => document.querySelector('.transcript')?.focus());
  for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await until(() => ev(() => document.activeElement?.classList.contains('find-field') ?? false), 3000, 'the find field').catch(() => {});
  await page.send('Input.insertText', { text: 'row 23' });
  await until(async () => (await found()).count === '1 of 1', 5000, '1 of 1').catch(() => {});
  await wait(300);

  const DOWN = 82; // just within what Find takes for in sight with no line: 80 above the box
  const stays = await findFrom(DOWN), centred = await findFrom(60);
  const middle = (r) => (r.match ? (r.match.top + r.match.bottom - r.view.top - r.view.bottom) / 2 : NaN);
  check('control: at 390 with no line, a match 82 above the message box stays where it is, and one 60 above it goes to the middle, as before',
    !stays.from.line && stays.from.count === '1 of 1' && !!stays.to.match && Math.abs(stays.from.view.bottom - stays.from.match.bottom - DOWN) < 1 && Math.abs(stays.to.at - stays.from.at) < 0.1 && Math.abs(centred.to.at - centred.from.at) > 10 && Math.abs(middle(centred.to)) <= 1, { stays, centred });
  const behindLine = ({ match, line, view }) => !!match && !!line && match.top >= line.top && match.bottom <= line.bottom && match.bottom <= view.bottom - 80;
  const clear = ({ match, lines, view }) => !!match && !!lines && match.bottom <= lines.top - 3.5 && match.top >= view.top + 99.5;
  await drop(five);
  const lifted = await findFrom(DOWN);
  await shot('find-above-five-files');
  precondition("at 390, Find's one match lies behind the red line of five files, 80 or more above the message box", high(lifted.from) >= 63 && lifted.from.count === '1 of 1' && behindLine(lifted.from), lifted.from);
  check("at 390, Find brings a match behind the red line into clear sight: 4 or more above the lines, and under Find's own bar", clear(lifted.to), lifted);
  await size(390, 360); await wait(400);
  const low = await findFrom(DOWN);
  await shot('find-low-window');
  precondition('in a window 360 high the match lies behind the red line, and so would it in the middle', behindLine(low.from) && (low.from.view.top + low.from.view.bottom + low.from.match.bottom - low.from.match.top) / 2 > low.from.lines.top, low.from);
  check('in a window 360 high Find brings it above the lines too, not to the middle behind them', clear(low.to), low);
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait(200);
  await ev(() => document.activeElement?.blur()); // no ring

  // The window that gives a conversation 700 wide, whatever the panel takes.
  const convo = () => ev(() => { const r = document.querySelector('.convo').getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, window: innerWidth, panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null }; });
  let window = 1108, c = null;
  for (let i = 0; i < 4; i++) {
    await size(window); await wait(600);
    c = await convo();
    if (Math.abs(c.width - 700) < 0.5) break;
    window += Math.round(700 - c.width);
  }
  precondition('a conversation 700 wide', Math.abs(c.width - 700) < 0.5, c);
  const across = (r) => beside(r, { left: c.left + 3, right: c.right - 3 }, c.window);
  const behind = (r) => !!r.line && !!r.button && r.bubble.top < r.line.bottom - 10 && r.bubble.bottom > r.line.top + 10 && r.bubble.right > r.line.right + 8;
  const red = await footAt((await read()).line?.bottom - 10);
  await shot('red-line-700');
  precondition('there, scrolled up, one of your messages lies behind a red line of several rows, out past its end', behind(red) && high(red) >= 46, red);
  const redSides = await across(red);
  check('in a conversation 700 wide nothing of a message is seen beside a red line of several rows', redSides.points === 0, { redSides, red });

  await drop(['the lake.png']); // the red line goes
  // The quiet line saying `words`, with that message's foot `by` under the line's own.
  const quiet = async (words, by) => {
    await ev((w) => { document.querySelector('.convo > .composer-wrap .composer-quiet').textContent = w; }, words);
    await wait(200);
    const line = () => ev(() => { const r = document.querySelector('.convo > .composer-wrap .composer-quiet').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
    const at = await footAt((await line()).bottom + by);
    return { ...at, red: at.line, line: await line() };
  };
  const long = await quiet('The keeper of the garden, the harbour, the old library and the little boats is waiting for your answer in the conversation. Your message stays here.', -10);
  await shot('quiet-line-700');
  precondition('there one of your messages lies behind a quiet line of two rows or more, out past its end, and no red one shows', !long.red && behind(long) && high(long) >= 46, long);
  const longSides = await across(long);
  check('in a conversation 700 wide nothing of a message is seen beside a quiet line of several rows', longSides.points === 0, { longSides, long });
  const brief = await quiet('BarkBot is still answering. Send this after.', 10);
  await shot('quiet-short-700');
  const briefSides = await across(brief);
  check('control: a short quiet line is no bar across the conversation: the message behind it goes on beside it', behind(brief) && high(brief) < 30 && briefSides.points > 0, { briefSides, brief });
  await ev(() => { document.querySelector('.convo > .composer-wrap .composer-quiet').textContent = ''; });

  // A picture sent with the 23rd row. Its file is not in the stand-in: the tile is there all the same, with its buttons.
  stub.rows = stub.rows.map((row) => (row.seq === 23 ? { ...row, attachments: [{ id: 'c3'.repeat(32), media_type: 'image/png', byte_size: 70, url: `/v1/chat/sessions/x/attachments/${'c3'.repeat(32)}`, name: 'the lake.png' }] } : row));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30 && (await ev(() => !!document.querySelector('.transcript .pic-actions'))), 30000, "the picture's buttons").catch(() => {});
  await wait(300);
  await drop(five);
  const parts = async () => ({ ...await read(), ...await ev(() => {
    const box = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; };
    const pill = document.querySelector('.transcript .pic-actions');
    return { pill: box('.transcript .pic-actions'), tile: box('.transcript .tile'), shows: pill ? getComputedStyle(pill).opacity : null };
  }) });
  // The buttons with their middle at `y(where all stands)`, the pointer on their picture beside them. How many points of the place they
  // have change when they are hidden: none, if something covers them.
  const buttonsAt = async (y) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    for (let i = 0; i < 2; i++) {
      const p = await parts();
      if (p.pill && p.line) await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop += by; el.dispatchEvent(new Event('scroll')); }, (p.pill.top + p.pill.bottom) / 2 - y(p));
      await wait(300);
    }
    const at = await parts();
    if (!at.pill || !at.line) return { at, points: null };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.tile.right - 30, y: at.tile.top + 60 });
    await wait(400);
    const { shows } = await parts();
    const look = async () => decode((await page.send('Page.captureScreenshot', { format: 'png' })).data);
    const hide = (v) => ev((to) => { document.querySelector('.transcript .pic-actions').style.visibility = to; }, v);
    const seen = await look(); await hide('hidden'); await wait(300);
    const bare = await look(); await hide('');
    const by = seen.width / await ev(() => innerWidth);
    let points = 0;
    for (let py = Math.ceil(at.pill.top * by); py < Math.floor(at.pill.bottom * by); py++) for (let px = Math.ceil(at.pill.left * by); px < Math.floor(at.pill.right * by); px++) {
      const b = bare.at(px, py);
      if (seen.at(px, py).some((v, i) => Math.abs(v - b[i]) > 3)) points++;
    }
    return { at: { ...at, shows }, points };
  };
  const under = await buttonsAt((p) => (p.line.top + p.line.bottom) / 2);
  await shot('picture-buttons-700');
  const { pill, line, shows } = under.at;
  precondition("scrolled up, the red line covers all of a picture's own buttons, and they are up", !!pill && !!line && shows === '1' && pill.top >= line.top && pill.bottom <= line.bottom && pill.left >= line.left && pill.right <= line.right, under);
  check("a picture's own buttons do not show through the red line", under.points === 0, under);
  const over = await buttonsAt((p) => p.lines.top - 60);
  check('control: above the lines the same buttons are seen', over.at.shows === '1' && over.points > 50, over);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
}
