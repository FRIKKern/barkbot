// Long lines at 390, and as wide as at 1440 (the live page, against the stand-in Barkpark).
//  1. The working line with words of 60 letters, many of them wide (50 at 1440), alone and with the turn's running time: all of it inside the
//     transcript, the words ending in an ellipsis, the time whole and 8 after them. Before, it ran past the window.
//  2. The red line above the message box: its lines stand as text of its size does (18 for 13; before, 28), and a line that
//     is alone stands where it did, its middle 20 above the box.
//  3. "Removed <long name>" with its Undo, alone and together with a red line of three or more: its lines are 18 apart and
//     inside the window, two of them at most, and the two never cover each other. One line of each stands where it did, 20 and 48 above the box.
//  4. A red line of more lines than a window 300 high has room for: it stops under the header, a wheel over it brings its first
//     and its last words into sight, and Undo, after a long file name, and the message box can be pressed. Before, its top ran out over the window.
// Control: at 1440 such words, ten fewer, are whole, with no ellipsis, 45 into the row and 6 down, as the oracle's; and at 390 the red line is more than one.
// Uses stub.holdSend, and flip (the working line waits for the bot's own state).
// Fewer at 1440, where they are to fit: Inter, which Linux draws them in, is wider than a Mac's own letters (60 were 683, in a column of 768 that
// also holds the 45 before them and the time after them).
const LETTERS = { 1440: 50, 390: 60 }, WORDS = (width) => 'Working through every measurement'.padEnd(LETTERS[width], 'W');
export async function narrowLines({ check, precondition, ev, open, base, page, key, say, flip, until, wait, stub, shot = async () => {} }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const row = () => ev(() => {
    const r = document.querySelector('.working:not(.leaving)'), l = r?.querySelector('.work-label'), t = r?.querySelector('.work-time'), box = document.querySelector('.transcript').getBoundingClientRect();
    if (!l) return null;
    const a = l.getBoundingClientRect(), b = t?.getBoundingClientRect(), o = r.getBoundingClientRect();
    return { words: l.textContent.length, x: Math.round((a.left - o.left) * 10) / 10, y: Math.round((a.top - o.top) * 10) / 10, right: Math.round(a.right), edge: Math.round(box.right), cut: l.scrollWidth > l.clientWidth, dots: getComputedStyle(l).textOverflow === 'ellipsis', wide: document.querySelector('.transcript').scrollWidth <= document.querySelector('.transcript').clientWidth, time: t && { text: t.textContent, gap: Math.round((b.left - a.right) * 10) / 10, right: Math.round(b.right) } };
  });
  const red = () => ev(() => {
    const e = document.querySelector('.convo > .composer-wrap .picture-refused'); if (!e) return null;
    const range = document.createRange(); range.selectNodeContents(e);
    const mids = [...new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top + r.height / 2)))].sort((a, b) => a - b), box = document.querySelector('.convo > .composer-wrap .composer').getBoundingClientRect();
    return { lines: mids.length, apart: mids.slice(1).map((m, i) => m - mids[i]), above: Math.round(box.top - mids.at(-1)), type: parseFloat(getComputedStyle(e).fontSize) };
  });
  // Both lines above the box: the middles of each one's lines, and the edges of its words.
  const two = () => ev(() => {
    const box = document.querySelector('.convo > .composer-wrap .composer').getBoundingClientRect();
    const of = (e) => {
      if (!e) return null;
      // What is seen: not the words for a screen reader alone, which stand in one long row clipped to a point.
      const heard = e.querySelector(':scope > .sr-only'), range = document.createRange(); range.selectNodeContents(e);
      const parts = heard ? [range.cloneRange(), range.cloneRange()] : [range];
      if (heard) { parts[0].setEndBefore(heard); parts[1].setStartAfter(heard); }
      const rects = parts.flatMap((r) => [...r.getClientRects()]).filter((r) => r.width > 1), mids = [...new Set(rects.map((r) => Math.round(r.top + r.height / 2)))].sort((a, b) => a - b);
      return { lines: mids.length, apart: mids.slice(1).map((m, i) => m - mids[i]), above: Math.round(box.top - mids.at(-1)), top: Math.round(Math.min(...rects.map((r) => r.top))), bottom: Math.round(Math.max(...rects.map((r) => r.bottom))), left: Math.round(Math.min(...rects.map((r) => r.left))), right: Math.round(Math.max(...rects.map((r) => r.right))) };
    };
    return { red: of(document.querySelector('.convo > .composer-wrap .picture-refused')), undo: of(document.querySelector('.convo > .composer-wrap .composer-undo [role=status]')), window: innerWidth, takes: ['.picture-refused', '.composer-undo [role=status]'].map((q) => document.querySelector(`.convo > .composer-wrap ${q}`)?.getBoundingClientRect()).filter(Boolean).map((r) => !!document.elementFromPoint(r.x + 12, r.y + 12)?.closest('.composer-lines')) };
  });
  const drop = (names) => ev((all) => {
    const dt = new DataTransfer();
    for (const n of all) dt.items.add(/heic$/.test(n) ? new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' }) : new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))], n, { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, names);
  // The lines stand on the box, which moves to its new height (boxMoves.ts): till it, and they, have stood still for two frames with nothing on its
  // way, 3 s at most.
  const still = () => ev(async () => {
    const box = document.querySelector('.convo > .composer-wrap .composer'), at = () => [box, ...document.querySelectorAll('.convo > .composer-wrap > .composer-lines > *')].map((e) => { const r = e.getBoundingClientRect(); return `${r.top} ${r.bottom}`; }).join();
    const end = performance.now() + 3000;
    for (let was = '', n = 0; n < 2 && performance.now() < end;) {
      await new Promise((ok) => requestAnimationFrame(ok));
      const now = at();
      n = now === was && !box.getAnimations().some((a) => a.playState === 'running') ? n + 1 : 0;
      was = now;
    }
  });
  const take = async (withRed) => {
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-remove')), 5000, 'the waiting picture').catch(() => {});
    await ev(() => document.querySelector('.convo > .composer-wrap .attach-pic-remove')?.click());
    await until(async () => { const t = await two(); return !!t.undo && !!t.red === withRed; }, 3000, 'the line with Undo').catch(() => {});
    await still();
    return two();
  };
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'measure it' }];
  let sid = null; const was = new Map(stub.stateBy);
  try {
    const seen = {};
    for (const width of [1440, 390]) {
      await size(width, 800); await open(`${base}/`);
      await until(() => ev(() => document.querySelectorAll('.bubble').length === 1), 15000, 'the stored message').catch(() => {});
      sid = stub.opened.at(-1); await until(() => stub.fleets.length > 0, 5000, 'the states').catch(() => {}); flip(sid, 'working');
      say('turn_started'); say('status', { native: { label: WORDS(width) } });
      await until(async () => (await row())?.words === LETTERS[width], 5000, 'the working line').catch(() => {}); await wait(400);
      const alone = await row();
      // The turn is a minute older: its time shows at the next tick.
      await ev(() => { const now = Date.now; window.__now = now; Date.now = () => now() + 65_000; });
      await until(async () => !!(await row())?.time, 4000, 'the running time').catch(() => {});
      const timed = await row();
      await ev(() => { Date.now = window.__now; });
      say('turn_completed'); flip(sid, 'idle'); await until(async () => !(await row()), 4000, 'the end of it').catch(() => {});
      seen[width] = { alone, timed };
    }
    const inside = (r, width) => !!r && r.words === LETTERS[width] && r.right <= r.edge && r.wide && (!r.time || r.time.right <= r.edge);
    precondition('at both widths the working line has all its letters, and then the running time', [1440, 390].every((w) => seen[w].alone?.words === LETTERS[w] && /^1m/.test(seen[w].timed?.time?.text ?? '')), seen);
    check('at 390 a long working line stays inside the conversation and ends in an ellipsis, also with its running time, whole and 8 after it', [seen[390].alone, seen[390].timed].every((r) => inside(r, 390) && r.cut && r.dots) && seen[390].timed.time.gap === 8, seen[390]);
    check('control: at 1440 words like them are whole, 45 in and 6 down, and the time 8 after them', [seen[1440].alone, seen[1440].timed].every((r) => inside(r, 1440) && !r.cut && r.x === 45 && r.y === 6) && seen[1440].timed.time.gap === 8, seen[1440]);

    const lines = {};
    for (const width of [1440, 390]) {
      await size(width, 800); await open(`${base}/`);
      await until(() => ev(() => document.querySelectorAll('.bubble').length === 1), 15000, 'the stored message').catch(() => {});
      stub.holdSend = true;
      await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'a line to read' }); await key('Enter');
      await until(() => stub.heldSends.length > 0, 8000, 'the send').catch(() => {});
      stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(false));
      await until(async () => !!(await red()), 8000, 'the red line').catch(() => {}); await wait(200);
      lines[width] = await red();
      await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); }); await wait(200);
    }
    check('the red line above the message box at 390: its lines are 18 apart for text of 13, not 28 (control: there are more than one)', lines[390]?.lines > 1 && lines[390].type === 13 && lines[390].apart.every((d) => Math.abs(d - 18) <= 1), lines[390]);
    check('one line of it stands where it did: its middle 20 above the box, and so does the last of several', lines[1440]?.lines === 1 && Math.abs(lines[1440].above - 20) <= 1 && Math.abs(lines[390].above - 20) <= 1, lines);

    const LONG = `Walk_by_the_lake_${'in_the_morning_'.repeat(4)}1.png`, RED = ['the first picture from the walk.heic', 'the second picture from the walk.heic', 'the third picture from the walk.heic'];
    const pair = {};
    for (const [width, name, reds] of [[1440, 'a.png', ['b.heic']], [390, LONG, RED]]) {
      await size(width, 800); await open(`${base}/`);
      await until(() => ev(() => document.querySelectorAll('.bubble').length === 1), 15000, 'the stored message').catch(() => {});
      await drop([name]); const alone = await take(false);
      await drop([name, ...reds]); const both = await take(true);
      pair[width] = { alone, both };
    }
    const { alone, both } = pair[390], inWindow = (l) => !!l && l.left >= 0 && l.right <= 390, near = (d, n) => Math.abs(d - n) <= 1;
    precondition('at 390 "Removed <long name>" with Undo is more than one line, alone and with a red line of three or more', !alone.red && alone.undo?.lines > 1 && both.undo?.lines > 1 && both.red?.lines >= 3, pair[390]);
    check('at 390 the line with Undo has its lines 18 apart, inside the window, the last 20 above the box when it is alone', [alone.undo, both.undo].every((l) => inWindow(l) && l.apart.every((d) => near(d, 18))) && near(alone.undo.above, 20), pair[390]);
    check('at 390 it stands clear above a red line of three or more: neither covers the other', !!both.red && !!both.undo && both.undo.bottom <= both.red.top && inWindow(both.red) && near(both.red.above, 20), both);
    check('at 390 by 800, where all of both lines shows, the wheel and a press go through their words to the conversation', both.takes.length === 2 && both.takes.every((v) => v === false), both);
    check('control: at 1440 one line of each stands where it did: Undo 20 above the box alone, and 48 with the red line at 20', pair[1440].alone.undo?.lines === 1 && near(pair[1440].alone.undo.above, 20) && pair[1440].both.red?.lines === 1 && near(pair[1440].both.red.above, 20) && near(pair[1440].both.undo?.above, 48), pair[1440]);

    const MANY = ['first', 'second', 'third', 'fourth'].map((n) => `the ${n} picture from the walk ${'and round the lake '.repeat(10)}.heic`);
    await size(390, 300); await open(`${base}/`);
    await until(() => ev(() => document.querySelectorAll('.bubble').length === 1), 15000, 'the stored message').catch(() => {});
    await drop([LONG, ...MANY]); await take(true);
    const low = () => ev(() => {
      const wrap = document.querySelector('.convo > .composer-wrap'), e = wrap.querySelector('.picture-refused'), range = document.createRange(); range.selectNodeContents(e);
      const rects = [...range.getClientRects()].filter((r) => r.width > 1), room = e.parentElement.getBoundingClientRect(), box = wrap.querySelector('.composer').getBoundingClientRect();
      const hit = (el) => { const r = el.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!at && (el.contains(at) || at.contains(el)) && r.top >= 0 && r.bottom <= innerHeight; };
      return { words: Math.round(rects.at(-1).bottom - rects[0].top), first: Math.round(rects[0].top), last: Math.round(rects.at(-1).bottom), room: [Math.round(room.top), Math.round(room.bottom)], mid: [room.x + room.width / 2, (Math.max(room.top, 60) + room.bottom) / 2], box: [Math.round(box.top), Math.round(box.bottom)], undo: hit(wrap.querySelector('.composer-undo button')), prompt: hit(wrap.querySelector('.prompt')) };
    });
    const wheel = async (deltaY) => { const [x, y] = (await low()).mid; await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }); await wait(500); return low(); };
    await shot('red-line-300-high');
    const end = await wheel(2000); await shot('red-line-300-high-its-end');
    const start = await wheel(-2000);
    precondition('at 390 by 300 the red line is taller than the window', start.words > 300, start);
    check('at 390 by 300 a red line taller than the window stands between the header and the message box, and a wheel over it shows its first words and its last', [end, start].every((l) => l.room[0] >= 60 && l.room[1] <= l.box[0]) && start.first >= start.room[0] && end.last <= end.room[1], { start, end });
    check('and Undo and the message box are whole in the window and can be pressed', [end, start].every((l) => l.undo && l.prompt && l.box[1] <= 300), { start, end });
  } finally {
    if (sid) was.has(sid) ? stub.stateBy.set(sid, was.get(sid)) : stub.stateBy.delete(sid);
    stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer()); stub.rows = [];
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
