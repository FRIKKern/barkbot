// The side panel and what opens from it hold for what is out of the ordinary (ours; none of it was recorded):
// - the account menu in windows 300 to 375 high: with a row's note open every row, and the note, is still reached;
// - a bot's name of 200 letters stays inside the panel, which does not scroll sideways;
// - a scroll bar that is always shown (a macOS setting): the panel's middle, its cards and the Voice window stand where they
//   stand without one, and the Library's card is as wide as without one;
// - the card keeps an edge in forced colours and costs a long name no room in a narrow panel;
// - a wheel closed the Voice window: Enter on its row brings the row into sight and opens it there;
// - the avatar editor goes with the avatar as the panel scrolls, and stays under the head once the avatar is behind that;
// - on a phone the panel is a sheet with no line down its left edge.
// - no hint of the avatar's shows while it is out of sight.
// Controls: in an ordinary window the menu, the editor (138, as captured) and the panel stand where they stood.
// BARKBOT_SHOTS=<folder> also saves library.png and library-forced-colours.png for a person to see.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawn, near } from './drawn.mjs';

const VOICE = 'button[data-picker="voice-picker"]', BAR = 11;

export async function panelHolds({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, shot = async () => {} }) {
  const size = async (width, height) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await until(() => ev((w, h) => innerWidth === w && innerHeight === h, width, height), 5000, 'the size'); };
  const live = async (h) => { await size(1040, h); await open(`${base}/`); await windowFocus(true); await until(() => ev(() => document.querySelectorAll('.bubble').length >= 32), 30000, 'the messages'); };
  const press = async (sel, text) => { const at = await ev((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => !t || x.textContent.trim().startsWith(t)); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, text); if (at) await click(...at); await wait(300); return !!at; };
  const key = async (k, vk, text) => { await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: vk, ...(text && { text }) }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk }); await wait(300); };
  const wheel = async (dy, times = 1) => { for (let i = 0; i < times; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1030, y: innerY, deltaX: 0, deltaY: dy }); await wait(80); } await wait(400); };
  let innerY = 300; // the wheel's place: at the panel's right edge, beside the windows that stand over it
  // Thirty-two messages with their times: Activity's Turns make the panel longer than the window, and their links the Library.
  const previous = stub.rows;
  stub.rows = Array.from({ length: 32 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: i % 2 ? `Message ${i + 1}: [page ${i + 1}](https://example.com/${i + 1})` : `Message ${i + 1}`, inserted_at: new Date(Date.UTC(2026, 10, 15, 9, i * 3)).toISOString() }));
  try {
    // 1. The account menu with a note open under its first row and under its last.
    const menu = {};
    for (const h of [300, 340, 357, 760]) for (const row of ['Weekly usage', 'Log out']) {
      await live(h); await press('button[aria-label^="Open account menu"]');
      const came = await press('.account-menu [role=menuitem]', row);
      if (h === 357 && row !== 'Log out') await shot('account-menu-note-357-high');
      menu[`${h} ${row}`] = { came, ...(await ev(async () => {
        const box = document.querySelector('.account-menu'), note = box?.querySelector('.menu-note'), out = [];
        if (!note) return { note: false, out };
        const inSight = (e) => { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!hit && (e.contains(hit) || hit.contains(e)) && !!hit.closest('.account-menu'); };
        const opened = inSight(note);
        for (const e of [...box.querySelectorAll('[role=menuitem]'), note]) { e.scrollIntoView({ block: 'nearest' }); await new Promise((r) => requestAnimationFrame(r)); if (!inSight(e)) out.push(`${e.textContent.trim().slice(0, 24)} at ${Math.round(e.getBoundingClientRect().top)}`); }
        return { note: true, opened, rows: box.querySelectorAll('[role=menuitem]').length, out, foot: Math.round(innerHeight - box.getBoundingClientRect().bottom) };
      })) };
    }
    check('the account menu, 300, 340 and 357 high, a note open under its first or its last row: the note is in sight and every row is reached (control: at 760 its foot is 66 over the window\'s)',
      Object.values(menu).every((m) => m.came && m.note && m.opened && m.rows === 7 && m.out.length === 0) && menu['760 Log out'].foot === 66, menu);

    // Its keys: End and Home stop a row as far from the round corners as it rests, and Right into Support, with a note open
    // over it, stands the submenu by its row.
    await live(300); await press('button[aria-label^="Open account menu"]'); await press('.account-menu [role=menuitem]', 'Weekly usage');
    const edge = () => ev(() => { const m = document.querySelector('.account-menu > [role=menu]'), b = m.getBoundingClientRect(), a = document.activeElement.getBoundingClientRect(); return { on: document.activeElement.textContent.trim().slice(0, 12), over: Math.round(a.top - b.top), under: Math.round(b.bottom - a.bottom), room: m.scrollHeight - m.clientHeight }; });
    await key('End', 35); const end = await edge(); await key('Home', 36); const home = await edge();
    check('the account menu, 300 high with a note open: End and Home bring the last and the first row 6 from its edge, clear of the round corner', end.room > 0 && end.on === 'Log out' && end.under >= 6 && home.on.startsWith('Weekly') && home.over >= 6, { end, home });
    await live(760); await press('button[aria-label^="Open account menu"]'); await press('.account-menu [role=menuitem]', 'Weekly usage');
    for (let i = 0; i < 3; i++) await key('ArrowDown', 40);
    const from = (await edge()).on; await key('ArrowRight', 39);
    const beside = await ev(() => { const row = [...document.querySelectorAll('.account-menu [role=menuitem]')].find((e) => e.textContent.trim() === 'Support').getBoundingClientRect(), first = document.querySelector('.support-menu [role=menuitem]')?.getBoundingClientRect(); return { row: row.top, first: first?.top ?? null }; });
    check("Right on Support, a note open over it: the submenu's first row is level with Support", from === 'Support' && beside.first !== null && Math.abs(beside.first - beside.row) <= 1.5, { from, ...beside });

    // 2. A name of 200 letters.
    await live(500);
    await ev(() => { const f = document.querySelector('.who-name'); f.focus(); f.select(); });
    await page.send('Input.insertText', { text: 'Bartholomew '.repeat(17).slice(0, 199) + 'x' }); await wait(200);
    await key('End', 35); await wait(200);
    const name = await ev(() => { const f = document.querySelector('.who-name'), b = document.querySelector('.details-body'), r = f.getBoundingClientRect(), p = b.getBoundingClientRect(); b.scrollLeft = 50; const forced = b.scrollLeft; b.scrollLeft = 0; return { letters: f.value.length, focus: document.activeElement === f, left: r.left - p.left, right: p.right - r.right, across: forced, caret: f.selectionStart, end: Math.round(f.scrollWidth - f.clientWidth - f.scrollLeft), slid: Math.round(f.scrollLeft) }; });
    await key('Escape', 27);
    check('a bot\'s name of 200 letters, typed in, its end shown: the field stays inside the panel, and the panel cannot be scrolled sideways', name.letters === 200 && name.focus && name.left >= 15 && name.right >= 15 && name.across === 0 && name.caret === 200 && name.slid > 0 && name.end <= 1, name);

    // 3. A bar that is always there. The test browser is started without any (chrome-launch.mjs), so a border as wide stands
    // in for it: it takes the same from the box, and `clientWidth` leaves it out in the same way.
    const places = () => ev((s) => {
      const p = document.querySelector('aside.details').getBoundingClientRect(), at = (q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && [Math.round((r.left - p.left) * 10) / 10, Math.round((p.right - r.right) * 10) / 10]; }, b = document.querySelector('.details-body');
      return { bar: b.offsetWidth - b.clientWidth, room: b.scrollHeight - b.clientHeight, across: b.scrollWidth - b.clientWidth, face: at('.who-face'), name: at('.who-name'), tabs: at('.tabs'), card: at('.tabpanel .card'), row: at(s), window: at('.voice-picker') };
    }, VOICE);
    const bars = async (on, wide = BAR, box = '.details-body') => {
      await ev((on, w, box) => { document.getElementById('__bar')?.remove(); if (!on) return; const s = document.createElement('style'); s.id = '__bar'; s.textContent = `${box} { border-right: ${w}px solid transparent; }`; document.head.append(s); }, on, wide, box);
      await until(() => ev((q, w) => getComputedStyle(document.querySelector(q)).getPropertyValue(q === '.library-items' ? '--own-bar' : '--bar').trim() === `${w}px`, box, on ? wide : 0), 5000, 'the measured scroll bar');
    };
    await live(600);
    const seen = {};
    try {
      for (const on of [false, true]) { await bars(on); await press(VOICE); seen[on ? 'with' : 'without'] = await places(); await key('Escape', 27); }
    } finally { await bars(false); }
    const { bar: none, ...bare } = seen.without, { bar, ...barred } = seen.with;
    precondition(`the panel is longer than the window, first with no bar, then with one ${BAR} wide`, none === 0 && bar === BAR && bare.room > 0, seen);
    check('with a scroll bar always shown the picture, the name, the tabs, the cards and the Voice window stand where they stand without one', JSON.stringify(bare) === JSON.stringify(barred) && bare.across === 0 && bare.window !== null, seen);

    // One wider than the panel's own edge, 16: the picture and the name on the same middle as the tabs.
    let broad;
    try { await bars(true, 20); broad = await places(); } finally { await bars(false); }
    const mid = ([l, rr]) => (320 + l - rr) / 2;
    check('a scroll bar 20 wide: the picture, the name and the tabs share the panel\'s middle, and nothing reaches past the bar', broad.bar === 20 && [broad.face, broad.name, broad.tabs].every((p) => Math.abs(mid(p) - 160) <= 0.5) && broad.across === 0, broad);

    // The Library in an ordinary window: there its list scrolls, not the panel, and the bar is the list's.
    const long = 'Notes on the birds seen along the river in December', last = stub.rows.at(-1).source_markdown;
    stub.rows.at(-1).source_markdown = `Message 32: [${long}](https://example.com/32)`;
    await live(760);
    precondition('the Library is closed before the press', await ev(() => !document.querySelector('.tabpanel.library')));
    await press('aside.details [role=tab]', 'Library');
    await until(() => ev((text) => document.querySelector('.library-name')?.textContent === text, long), 15000, 'the long name in the Library');
    const save = async (file) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, file), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    if (process.env.BARKBOT_SHOTS) {
      try { await size(1042, 760); await save('library.png'); } finally { await size(1040, 760); }
    }
    const rows = () => ev(() => {
      const l = document.querySelector('.library-items'), p = document.querySelector('.details-body').getBoundingClientRect();
      const at = (q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && [Math.round((r.left - p.left) * 10) / 10, Math.round((p.right - r.right) * 10) / 10]; };
      return { bar: l.offsetWidth - l.clientWidth, room: l.scrollHeight - l.clientHeight, across: l.scrollWidth - l.clientWidth, row: at('.library-item'), show: at('.library-show'), list: at('.library-items'), card: at('.library-card') };
    });
    const shelved = {};
    try { for (const [k, w] of [['none', 0], ['ordinary', BAR]]) { await bars(w > 0, w, '.library-items'); shelved[k] = await rows(); } } finally { await bars(false, 0, '.library-items'); }
    precondition('at 760 the Library\'s own list is longer than its room, and has the bar', shelved.none.room > 0 && shelved.none.bar === 0 && shelved.ordinary.bar === BAR, shelved);
    check('the Library at 760 with a scroll bar always shown: its rows and their buttons stand where they stand without one, the bar beside them inside the panel', ['row', 'show', 'across'].every((k) => JSON.stringify(shelved.none[k]) === JSON.stringify(shelved.ordinary[k])) && shelved.none.list[1] === 16 && shelved.none.show[1] === 21 && shelved.ordinary.list[1] >= 0, shelved);
    check('the Library card stays 16 in on both sides with or without a scroll bar', [shelved.none, shelved.ordinary].every((s) => s.card?.join() === '16,16' && s.row?.[0] === 21 && s.across === 0), shelved);

    const forced = (on) => page.send('Emulation.setEmulatedMedia', { media: '', features: on ? [{ name: 'forced-colors', value: 'active' }] : [] });
    const line = () => ev(() => {
      const card = document.querySelector('.library-card'), s = card && getComputedStyle(card);
      return { forced: matchMedia('(forced-colors: active)').matches, edge: s && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1 && s.outlineColor !== s.backgroundColor };
    });
    const plain = await line();
    try {
      await forced(true);
      await until(async () => (await line()).forced, 5000, 'forced colours');
      const high = await line();
      check('the Library card has a visible outline only in forced colours', !plain.forced && plain.edge === false && high.forced && high.edge === true, { plain, high });
      await save('library-forced-colours.png');
    } finally { await forced(false); }

    // Before the card: 32 for the margins, 16 for padding, 16 + 10 for the mark, 28 + 2 for Show.
    try {
      for (const [width, panel] of [[640, 148], [720, 208], [791, 279], [792, 280]]) {
        await size(width, 760);
        if (width === 640) {
          await until(() => ev(() => document.querySelector('aside.details').inert), 5000, 'the panel to close at 640');
          await ev(() => document.querySelector('button[aria-label="View conversation details"]').click());
        }
        await until(() => ev((w) => { const p = document.querySelector('aside.details'); return !p.inert && p.getBoundingClientRect().width === w; }, panel), 5000, `the ${panel} px panel`);
        const room = await ev(() => {
          const n = document.querySelector('.library-name'), r = n.getBoundingClientRect(), card = n.closest('.library-card')?.getBoundingClientRect();
          return { name: n.textContent, width: r.width, cut: n.scrollWidth > n.clientWidth, card: card?.width, visible: r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === n };
        });
        precondition(`the long name is visible and clipped at ${width}`, room.name === long && room.visible && room.cut, room);
        check(`at ${panel} px the card keeps the old name width in narrow panels and full padding from 280`, room.card === panel - 32 && room.width === panel - (panel < 280 ? 104 : 114), room);
      }
    } finally { stub.rows.at(-1).source_markdown = last; await size(1040, 760); }

    // The Library in a low window, its rows and its buttons: an ordinary bar, and one wider than the 16 it stands in.
    await live(400); await press('aside.details [role=tab]', 'Library');
    const shelf = () => ev(() => { const b = document.querySelector('.details-body'), p = b.getBoundingClientRect(), at = (q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && [Math.round((r.left - p.left) * 10) / 10, Math.round((p.right - r.right) * 10) / 10]; }; return { bar: b.offsetWidth - b.clientWidth, room: b.scrollHeight - b.clientHeight, across: b.scrollWidth - b.clientWidth, tabs: at('.tabs'), row: at('.library-item'), show: at('.library-show') }; });
    const lib = {};
    try { for (const [k, w] of [['none', 0], ['ordinary', BAR], ['wide', 20]]) { await bars(w > 0, w); lib[k] = await shelf(); } } finally { await bars(false); }
    precondition('the Library is longer than the window, and has each bar', lib.none.room > 0 && lib.none.bar === 0 && lib.ordinary.bar === BAR && lib.wide.bar === 20 && !!lib.none.show, lib);
    check('the Library with a scroll bar always shown: its tabs and rows stand where they stand without one; one wider than the panel\'s own edge covers no button', JSON.stringify({ ...lib.none, bar: 0 }) === JSON.stringify({ ...lib.ordinary, bar: 0 }) && lib.none.across === 0 && lib.wide.across === 0 && lib.wide.show[1] >= 20, lib);

    // 4. Closed by the wheel, opened again by Enter.
    await live(500); innerY = 460;
    await press(VOICE); await wheel(200, 4);
    const row = () => ev((s) => { const v = document.querySelector(s), r = v.getBoundingClientRect(), w = document.querySelector('.voice-picker')?.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), tabs: Math.round(document.querySelector('.tabs-row').getBoundingClientRect().bottom), focus: document.activeElement === v, foot: w ? Math.round(w.bottom) : null }; }, VOICE);
    const gone = await row(); await key('Enter', 13, '\r'); await wait(300); const again = await row();
    check('a wheel took the Voice row out of sight and closed its window: Enter brings the row back into sight and opens the window by it', gone.foot === null && gone.focus && gone.bottom <= gone.tabs && again.foot !== null && again.top >= again.tabs && again.bottom <= 500 && again.foot === Math.max(again.top - 4, 250), { gone, again });
    await key('Escape', 27);

    // 5. The avatar editor and the wheel.
    await live(600); innerY = 560;
    await press('button[aria-label="Edit Bot avatar"]');
    const editor = () => ev(() => { const f = document.querySelector('.who-face').getBoundingClientRect(), e = document.querySelector('.avatar-editor')?.getBoundingClientRect(); return { under: Math.round(f.bottom * 10) / 10, top: e ? Math.round(e.top * 10) / 10 : null, at: Math.round(document.querySelector('.details-body').scrollTop), focus: document.activeElement === document.querySelector('.who-face') }; });
    const rest = await editor(); await wheel(30); const some = await editor(); await wheel(200, 2); const past = await editor(); await wait(400); const later = await editor();
    await key('Escape', 27); const shut = await editor();
    check('the avatar editor stands 6 under the avatar, at 138 at rest; it goes with it as the wheel moves the panel, and stays 6 under the head once the avatar is behind that; Escape closes it, the focus on the avatar and the avatar in sight',
      rest.top === 138 && some.at === 30 && some.top !== null && Math.abs(some.top - some.under - 6) <= 0.5 && some.top < rest.top && past.under <= 60 && past.top === 66 && later.top === 66 && later.at === past.at && shut.top === null && shut.focus && shut.under > 60, { rest, some, past, later, shut });

    // The avatar's hint: there when the keyboard comes to it, not when the focus comes back to it out of sight.
    await live(600);
    const hint = () => ev(() => [...document.querySelectorAll('[role=tooltip]')].map((t) => t.textContent.trim()));
    await ev(() => document.querySelector('aside.details button[aria-label="Close"]').focus()); await key('Tab', 9);
    const came = { on: (await editor()).focus, hint: await hint() };
    await wheel(200, 2); await ev(() => { const f = document.querySelector('.who-face'); f.blur(); f.focus({ preventScroll: true }); }); await wait(300);
    const hidden = { ...(await editor()), hint: await hint() };
    check('Edit avatar, the hint: shown as the keyboard comes to the avatar, and not while the avatar has the focus behind the head', came.on && came.hint.includes('Edit avatar') && hidden.focus && hidden.under <= 60 && hidden.hint.length === 0, { came, hidden });

    // Tab to it from the head, while it is scrolled away: the browser brings it into sight, and the hint comes.
    await ev(() => document.querySelector('aside.details button[aria-label="Close"]').focus()); await wheel(200, 2); const away = (await editor()).under; await key('Tab', 9);
    // Out of sight it waits for a timer of its own (tips.tsx), which a busy Mac may answer late.
    await until(async () => (await hint()).includes('Edit avatar'), 1000, 'the hint').catch(() => {});
    const back = { away, ...(await editor()), hint: await hint() };
    check('Edit avatar, the hint: Tab to the avatar while it is scrolled away brings it into sight, with its hint', away <= 60 && back.focus && back.under > 60 && back.hint.includes('Edit avatar'), back);

    // The phone's sheet: the page's own ground from its first pixel, beside the head and below it.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: false }); await wait(300);
    await open(`${base}/`); await until(() => ev(() => !!document.querySelector('button[aria-label="View conversation details"]')), 15000, 'the phone\'s page').catch(() => {});
    await ev(() => document.querySelector('button[aria-label="View conversation details"]').click()); await wait(500);
    const pixels = drawn(page, ev), left = {};
    for (const t of ['dark', 'light']) { await ev((t) => (t === 'light' ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme')), t); await wait(300); left[t] = [(await pixels(0, 30, 4, 1))[0], (await pixels(0, 400, 4, 1))[0]]; }
    await ev(() => document.documentElement.removeAttribute('data-theme'));
    check('390 wide, dark and light: the panel has no line down its left edge', Object.values(left).every((two) => two.every((p) => p.every((x) => near(x, p[3], 0)))), left);
  } finally {
    stub.rows = previous;
    await ev(() => { document.getElementById('__bar')?.remove(); document.activeElement?.blur?.(); });
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
  }
}
