// What the lines over the message box hide (app/src/components/underLines.ts, composer.css .composer-lines), with a real mouse and real
// keys on the live page, against the stand-in Barkpark.
//  1. Scrolled up, a link behind the red line, in the 48 between it and the box, or at its side takes no press, and gets no focus. The
//     wheel over it scrolls the conversation all the same. Controls: the same link over the lines is pressed, the pointer does reach the
//     link through the lines (so it is not a cover that stops it), and Jump to latest works. The pointer shows the plain arrow on it, and a
//     right click leaves no menu to the browser. Controls: over the lines the same link has the hand, and its menu.
//  2. A press on a message gives it the focus and changes nothing in how the lines look. Control: Alt+Up does, as before. What Alt+Up marks
//     is still marked, and the edge as low, when the whole window has been away and is back; a press in the message box takes it away.
//  3. A link Tab goes to does not stand behind the lines.
//  4. "Removed <a very long name>" is two rows at most, one in a low window, with Undo whole and pressable, at 390 and 320 in both themes.
//     A name with no spaces begins beside "Removed" too. Of both a screen reader has the whole.
//  5. A very long bot name in the empty box is one line at 390 and 320 in both themes. Control: the words are wider than their room.
// BARKBOT_SHOTS=<folder> saves removed-<theme>-<width>.png, removed-one-word-<theme>-<width>.png, name-<theme>-<width>.png, removed-low.png, pressed-message.png and tab-link.png.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pageFocus } from './page-focus.mjs';

const BOT = '6d2f7a10-4c1b-4e8e-9a55-3b7c1d9e2f41', TALK = '00000000-0000-4000-8000-0000000000e7';
const LONG_BOT = 'The keeper of the kitchen garden and the old orchard by the harbour';
const LONG_FILE = 'the harbour and the old library and the little boats and the garden by the sea in the first light of a long morning walk in may.png';
const ONE_WORD = `Walk_by_the_lake_${'in_the_morning_'.repeat(9)}1.png`;

export async function lineHides({ check, precondition, ev, open, base, until, wait, stub, page, host }) {
  const size = async (width, height = 800, deviceScaleFactor = 0) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false }); await wait(300); };
  const shot = async (name) => { if (!process.env.BARKBOT_SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
  const mouse = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...more });
  const press = async ([x, y]) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await wait(150); };
  const rightPress = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, x, y, { button: 'right' }); await wait(150); };
  const windowFocus = pageFocus(page);
  const stroke = async (key, code, modifiers = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, modifiers }); await wait(300); };
  const drop = (names) => ev((all) => {
    const dt = new DataTransfer(), png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    for (const n of all) dt.items.add(n.endsWith('.png') ? new File([png], n, { type: 'image/png' }) : new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, names);
  const redLine = async (names) => { await drop(names); await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .picture-refused')), 5000, 'the red line').catch(() => {}); await wait(400); };
  const talk = async (address = `${base}/`) => { await open(address); await until(() => ev(() => document.querySelectorAll('.transcript .bubble').length >= 12), 30000, 'the stored rows').catch(() => {}); await wait(400); };
  // The link of the 25th row, the lines, the box and the button; what is at the link's middle; how often it was pressed, the pointer it has there, and of each
  // right click whether the page kept the browser's menu from opening.
  const look = () => ev(() => {
    const box = (e) => { const r = e?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; };
    const q = (s) => document.querySelector(s), link = q('.transcript a[href*="the-plan"]'), r = link?.getBoundingClientRect(), at = r && [r.left + 12, r.top + r.height / 2];
    return { link: box(link), at, on: !!at && document.elementFromPoint(...at)?.closest('a') === link, lines: box(q('.convo > .composer-wrap > .composer-lines')), red: box(q('.convo > .composer-wrap .picture-refused')), composer: box(q('.convo > .composer-wrap .composer')), jump: box(q('.jump-latest')), pressed: window.__pressed ?? 0, cursor: at ? getComputedStyle(document.elementFromPoint(...at) ?? document.body).cursor : null, menus: window.__menus ?? [], focus: document.activeElement === link, scroll: q('.transcript').scrollTop };
  });
  // The link's middle at `y(where all stands)`. Twice, as rows far off have a guessed height until they are drawn.
  const linkAt = async (y) => {
    for (let i = 0; i < 2; i++) {
      const p = await look();
      await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop += by; el.dispatchEvent(new Event('scroll')); }, p.at && p.lines ? p.at[1] - y(p) : 0);
      await wait(300);
    }
    return look();
  };
  const listen = () => ev(() => { window.__pressed = 0; window.__menus = []; window.addEventListener('contextmenu', (e) => { window.__menus.push(e.defaultPrevented); e.preventDefault(); }); document.querySelector('.transcript a[href*="the-plan"]').addEventListener('click', (e) => { e.preventDefault(); window.__pressed++; }); });
  const ground = () => ev(() => { const s = getComputedStyle(document.querySelector('.convo > .composer-wrap > .composer-lines'), '::before'); return { top: s.top, bottom: s.bottom, left: s.left, right: s.right, paint: s.backgroundImage }; });

  const words = 'words enough to wrap the column at least once, so that all of them together overflow the conversation by far';
  const plain = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'user' : 'assistant', source_markdown: i === 24 ? `[The plan for the garden](https://example.invalid/the-plan) and ${words}.` : `Stored row ${i + 1}: ${words}.` }));
  const kept = { rows: stub.rows, fleet: stub.fleet, hosts: stub.hosts, sessions: stub.sessions, prefs: new Map(stub.prefs) };
  try {
    stub.fleet = null; stub.rows = plain(40);
    const five = ['first', 'second', 'third', 'fourth', 'fifth'].map((n) => `the ${n} picture from the walk.heic`);
    for (const [where, width, names, y, is] of [
      ['behind the red line', 390, five, (p) => (p.red.top + p.red.bottom) / 2, (p) => p.at[1] > p.red.top && p.at[1] < p.red.bottom],
      ['between the red line and the message box', 390, five, (p) => (p.lines.bottom + p.composer.top) / 2, (p) => p.at[1] > p.lines.bottom && p.at[1] < p.composer.top && p.at[0] < p.jump.left],
      ['at the side of a short red line', 1440, ['a.heic'], (p) => (p.red.top + p.red.bottom) / 2, (p) => p.at[1] > p.red.top && p.at[1] < p.red.bottom && p.at[0] < p.red.left],
    ]) {
      await size(width); await talk(); await listen(); await redLine(names);
      const at = await linkAt(y);
      precondition(`scrolled up at ${width}, a link lies ${where}, and the pointer reaches it there`, !!at.link && !!at.red && !!at.jump && !!at.at && is(at) && at.on, at);
      if (!at.at) continue;
      await mouse('mouseMoved', ...at.at); await wait(150);
      const shown = await look();
      await rightPress(at.at);
      const asked = await look();
      check(`a link ${where} shows no hand under the pointer, and a right click there opens no menu`, shown.cursor === 'default' && JSON.stringify(asked.menus) === '[true]' && !asked.focus, { shown, asked });
      await press(at.at);
      const after = await look();
      check(`a press on a link ${where} does nothing and gives it no focus`, after.pressed === 0 && !after.focus && Math.abs(after.scroll - at.scroll) < 1, { at, after });
      await mouse('mouseWheel', ...at.at, { button: 'none', clickCount: 0, deltaX: 0, deltaY: -120 }); await wait(500);
      const rolled = await look();
      check(`the wheel there scrolls the conversation (a link ${where})`, after.scroll - rolled.scroll > 20, { from: after.scroll, to: rolled.scroll });
      const over = await linkAt((p) => p.lines.top - 60);
      await mouse('mouseMoved', ...over.at); await wait(150);
      const hand = await look();
      await rightPress(over.at);
      const its = await look();
      check(`control: over the lines the same link has the hand, and a right click leaves the browser its menu (${where} before)`, over.on && hand.cursor === 'pointer' && JSON.stringify(its.menus) === '[true,false]', { hand, its });
      await press(over.at);
      const did = await look();
      check(`control: over the lines the same link takes the press (${where} before)`, over.on && did.pressed === 1, { over, did });
    }
    const jump = (await look()).jump;
    if (jump) await press([(jump.left + jump.right) / 2, (jump.top + jump.bottom) / 2]);
    await until(() => ev(() => !document.querySelector('.jump-latest')), 4000, 'the end').catch(() => {});
    check('Jump to latest, which stands on that ground, takes its press', !!jump && !(await look()).jump, { jump });

    // 2. The mouse on a message, with the short line at 1440.
    await linkAt((p) => p.lines.top - 60);
    const before = await ground();
    const spot = await ev(() => { const top = document.querySelector('.convo > .composer-wrap > .composer-lines').getBoundingClientRect().top, row = [...document.querySelectorAll('.transcript .turn-user[data-key]')].filter((r) => { const b = r.querySelector('.bubble').getBoundingClientRect(); return b.top > 80 && b.bottom < top - 24; }).at(-1), b = row?.querySelector('.bubble').getBoundingClientRect(); return b ? [b.left + b.width / 2, b.top + b.height / 2] : null; });
    if (spot) await press(spot);
    const held = await ev(() => !!document.activeElement?.closest('.transcript [data-key]')), pressed = await ground();
    await shot('pressed-message');
    precondition('a press on a message over the lines gives it the focus', !!spot && held, { spot, held });
    check('a press on a message changes nothing in how the lines over the box look', JSON.stringify(before) === JSON.stringify(pressed) && before.top === '-20px', { before, pressed });
    await stroke('ArrowUp', 38, 1);
    const keyed = await ground();
    check('control: a message reached by Alt+Up brings the edge down to 4, as before', keyed.top === '-4px' && parseFloat(keyed.bottom) === 0, keyed);
    // The whole window without the focus, and with it again. page-focus.mjs gives the focused element no blur of its own, which a browser does,
    // with the element still the page's active one: said here by hand.
    const marks = () => ev(() => document.querySelectorAll('.transcript [data-reached]').length);
    const tell = (...types) => ev((all) => { for (const [type, bubbles] of all) document.activeElement.dispatchEvent(new FocusEvent(type, { bubbles })); }, types);
    const marked = await marks();
    await windowFocus(false); await tell(['blur', false], ['focusout', true]); await wait(200);
    const away = await marks();
    await windowFocus(true); await tell(['focus', false], ['focusin', true]); await wait(200);
    const home = { marks: await marks(), ground: await ground() };
    precondition('a message reached by Alt+Up is marked, one only', marked === 1, { marked });
    check('its mark is there while the window is away and when it is back, and the edge is still 4', away === 1 && home.marks === 1 && home.ground.top === '-4px', { away, home });
    const prompt = await ev(() => { const r = document.querySelector('.convo > .composer-wrap .prompt').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await press(prompt);
    const gone = { marks: await marks(), ground: await ground() };
    check('a press in the message box takes the mark away, and the edge is 20 again', gone.marks === 0 && gone.ground.top === '-20px', gone);

    // 3. A message far taller than the window, a link at its start and one at its end: Tab from the first.
    stub.rows = [...plain(12), { seq: 13, role: 'assistant', source_markdown: `[The first list](https://example.invalid/first) stands here.\n\n${Array.from({ length: 30 }, (_, i) => `Bed ${i + 1}: ${words}.`).join('\n\n')}\n\n[The last list](https://example.invalid/last) stands here.\n\n${Array.from({ length: 12 }, (_, i) => `Shed ${i + 1}: ${words}.`).join('\n\n')}` }, { seq: 14, role: 'user', source_markdown: 'Thank you.' }];
    await size(390); await talk(); await redLine(five);
    const links = () => ev(() => { const r = (s) => { const b = document.querySelector(`.transcript a[href*="example.invalid/${s}"]`)?.getBoundingClientRect(); return b ? { top: b.top, bottom: b.bottom } : null; }; return { last: r('last'), first: r('first'), lines: document.querySelector('.convo > .composer-wrap > .composer-lines').getBoundingClientRect().top, bottom: document.querySelector('.transcript').getBoundingClientRect().bottom, on: document.activeElement?.getAttribute('href') ?? null }; });
    // The last link behind the red line, where the browser takes it to be in sight, and the focus on the first, far above.
    for (let i = 0; i < 3; i++) {
      const p = await links();
      await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop += by; el.dispatchEvent(new Event('scroll')); }, p.last ? p.last.top - p.lines - 10 : 0);
      await wait(300);
    }
    await ev(() => { const a = document.querySelector('.transcript a[href*="example.invalid/first"]'); a?.focus({ preventScroll: true }); }); await wait(400);
    const from = await links();
    await stroke('Tab', 9);
    const to = await links();
    await shot('tab-link');
    precondition('the focus is on a link in a tall message, the next one lies behind the red line, and Tab goes to it', !!from.on?.endsWith('/first') && !!from.last && from.last.top > from.lines && from.last.bottom < from.bottom && !!to.on?.endsWith('/last'), { from, to });
    check('a link Tab goes to stands over the red line, not behind it', !!to.last && to.last.bottom <= to.lines - 3.5 && to.last.top >= 59.5, to);

    // 4 and 5, on a bot with a very long name.
    stub.hosts = host(true); stub.rows = kept.rows;
    stub.sessions = [...kept.sessions, { id: TALK, execution_target: 'registered_host', execution_host_id: stub.hosts[0].id, inserted_at: '2026-11-15T09:00:00Z', status: 'active' }];
    stub.prefs.set('barkbot.bots', { ids: [...(kept.prefs.get('barkbot.bots')?.ids ?? []), BOT] });
    stub.prefs.set(`barkbot.bot.${BOT}`, { name: LONG_BOT, host_id: stub.hosts[0].id, session_id: TALK, created_at: '2026-11-15T09:00:00Z' });
    stub.rowsBy.set(TALK, plain(40));
    const removed = (file = LONG_FILE) => ev((full) => {
      const row = document.querySelector('.convo > .composer-wrap .composer-undo'), b = row?.querySelector('button'), name = row?.querySelector('[role=status] > span')?.textContent ?? '';
      if (!row || !b) return null;
      // The middle of the row a word begins on, and what a screen reader has of the name: what is hidden from it is not in it.
      const said = row.querySelector('[role=status]'), begins = (words) => { const g = document.createRange(); g.setStart(words, 0); g.setEnd(words, 1); const l = [...g.getClientRects()].find((q) => q.width > 0); return l ? (l.top + l.bottom) / 2 : NaN; };
      const heard = [...said.querySelectorAll(':scope > span:not([aria-hidden=true])')].map((e) => e.textContent).join('');
      const r = row.getBoundingClientRect(), u = b.getBoundingClientRect(), hit = document.elementFromPoint(u.left + u.width / 2, u.top + u.height / 2);
      return { name, whole: heard === full, beside: Math.abs(begins(said.firstChild) - begins(said.querySelector(':scope > span').firstChild)) < 2, cut: name.endsWith('…') && full.startsWith(name.slice(0, -1)), rows: Math.round((r.height - 10) / 18), undo: { whole: u.left >= r.left && u.right <= r.right + 0.5 && u.top >= r.top && u.bottom <= r.bottom + 0.5 && b.getClientRects().length === 1, hit: hit === b }, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 60, high: [r.top, r.bottom] };
    }, file);
    const takeOut = async (file = LONG_FILE) => {
      await ev(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...rest) => real(f, ms === 5000 ? 60000 : ms, ...rest); }); // Undo stays, so a slow machine has time to look at it
      await drop([file]);
      await until(() => ev(() => !!document.querySelector('.convo .attach-pic:not([data-read=reading]) .attach-pic-remove')), 5000, 'the waiting picture').catch(() => {});
      await ev(() => document.querySelector('.convo .attach-pic-remove')?.click());
      await until(async () => !!(await removed(file))?.cut, 3000, 'the line with Undo').catch(() => {}); await wait(500);
      return removed(file);
    };
    for (const theme of ['dark', 'light']) for (const width of [390, 320]) {
      await size(width, 800, 2);
      await ev((t) => localStorage.setItem('barkbot.theme', t), theme);
      await talk(`${base}/?bot=${BOT}`);
      const name = await ev(() => {
        const p = document.querySelector('.convo > .composer-wrap .prompt'), c = document.createElement('canvas').getContext('2d'), s = getComputedStyle(p);
        c.font = `${s.fontSize} ${s.fontFamily}`;
        return { theme: document.documentElement.dataset.theme ?? 'dark', says: p.dataset.placeholder, wide: c.measureText(p.dataset.placeholder).width, room: p.clientWidth, high: p.getBoundingClientRect().height, line: parseFloat(s.lineHeight), box: document.querySelector('.convo > .composer-wrap .composer').getBoundingClientRect().height };
      });
      await shot(`name-${theme}-${width}`);
      precondition(`${theme}, ${width} wide: the empty box asks for a message to a bot whose name is wider than its room`, name.theme === theme && name.says?.includes(LONG_BOT) && name.wide > name.room, name);
      check(`${theme}, ${width} wide: a very long bot name in the empty box is one line, and the box as high as ever`, Math.abs(name.high - name.line) < 1 && Math.abs(name.box - 44) < 1, name);
      const word = await takeOut(ONE_WORD);
      await shot(`removed-one-word-${theme}-${width}`);
      check(`${theme}, ${width} wide: a very long name with no spaces begins beside "Removed", ends in three dots on the second row, and Undo is whole and can be pressed`, !!word && word.beside && word.cut && word.rows === 2 && word.undo.whole && word.undo.hit && word.inside, word);
      const line = await takeOut();
      await shot(`removed-${theme}-${width}`);
      check(`${theme}, ${width} wide: "Removed" with a very long name is two rows at most, the name ends in three dots, and Undo is whole and can be pressed`, !!line && line.cut && line.name.length > 12 && line.rows === 2 && line.undo.whole && line.undo.hit && line.inside, line);
      check(`${theme}, ${width} wide: a screen reader has the whole of both names, and not the dots`, !!word?.whole && !!line?.whole, { word, line });
      if (theme === 'light' || width !== 390) continue;
      await size(390, 360, 2); await wait(400);
      const low = await removed();
      await shot('removed-low');
      check('in a window 360 high it is one row, still with Undo whole', !!low && low.cut && low.rows === 1 && low.undo.whole && low.undo.hit && low.inside, low);
      await size(390, 800, 2); await wait(400);
      const again = await removed();
      check('and in a higher window it is as it was', again?.name === line?.name, { line, again });
      await ev(() => document.querySelector('.convo > .composer-wrap .composer-undo button')?.click()); await wait(500);
      const back = await ev(() => document.querySelector('.convo .attach-pic')?.getAttribute('aria-label') ?? null);
      check('Undo puts back the picture with the whole of its name', back === LONG_FILE, { back });
      await ev(() => document.querySelector('.convo .attach-pic-remove')?.click()); await wait(500);
    }
  } finally {
    await windowFocus(true).catch(() => {});
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = []; stub.fleet = kept.fleet; stub.hosts = kept.hosts; stub.sessions = kept.sessions;
    stub.prefs.clear(); for (const [k, v] of kept.prefs) stub.prefs.set(k, v);
    stub.rowsBy.delete(TALK);
    await open(`${base}/`).catch(() => {}); // the theme goes from the page too
  }
}
