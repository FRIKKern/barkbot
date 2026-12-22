// The side panel and what opens from it hold for what is out of the ordinary (ours; none of it was recorded):
// - the account menu in windows 300 to 375 high: with a row's note open every row, and the note, is still reached;
// - a bot's name of 200 letters stays inside the panel, which does not scroll sideways;
// - a scroll bar that is always shown (a macOS setting): the panel's middle, its cards and the Voice window stand where they
//   stand without one;
// - a wheel closed the Voice window: Enter on its row brings the row into sight and opens it there;
// - the avatar editor goes with the avatar as the panel scrolls, and closes once that is under the head, as Voice does.
// Controls: in an ordinary window the menu, the editor (138, as captured) and the panel stand where they stood.
const VOICE = 'button[data-picker="voice-picker"]', BAR = 11;

export async function panelHolds({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, shot = async () => {} }) {
  const size = async (width, height) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await until(() => ev((w, h) => innerWidth === w && innerHeight === h, width, height), 5000, 'the size').catch(() => {}); await wait(250); };
  const live = async (h) => { await size(1040, h); await open(`${base}/`); await windowFocus(true); await until(() => ev(() => document.querySelectorAll('.bubble').length >= 16), 30000, 'the messages').catch(() => {}); };
  const press = async (sel, text) => { const at = await ev((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => !t || x.textContent.trim().startsWith(t)); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, text); if (at) await click(...at); await wait(300); return !!at; };
  const key = async (k, vk, text) => { await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: vk, ...(text && { text }) }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk }); await wait(300); };
  const wheel = async (dy, times = 1) => { for (let i = 0; i < times; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 740, y: innerY, deltaX: 0, deltaY: dy }); await wait(80); } await wait(400); };
  let innerY = 300;
  // Sixteen messages with their times: Activity's Turns make the panel longer than the window.
  stub.rows = Array.from({ length: 16 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}`, inserted_at: `2026-11-15T09:${String(i * 3).padStart(2, '0')}:00Z` }));
  try {
    // 1. The account menu with a note open under its first row and under its last.
    const menu = {};
    for (const h of [300, 340, 357, 760]) for (const row of ['Weekly usage', 'Log out']) {
      await live(h); await press('button[aria-label^="Open account menu"]');
      const came = await press('.account-menu [role=menuitem]', row);
      if (h === 340 && row === 'Log out') await shot('account-menu-note-340-high');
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

    // 2. A name of 200 letters.
    await live(500);
    await ev(() => { const f = document.querySelector('.who-name'); f.focus(); f.select(); });
    await page.send('Input.insertText', { text: 'Bartholomew '.repeat(17).slice(0, 199) + 'x' }); await wait(200);
    await key('End', 35); await wait(200);
    const name = await ev(() => { const f = document.querySelector('.who-name'), b = document.querySelector('.details-body'), r = f.getBoundingClientRect(), p = b.getBoundingClientRect(); b.scrollLeft = 50; const forced = b.scrollLeft; b.scrollLeft = 0; return { letters: f.value.length, focus: document.activeElement === f, left: r.left - p.left, right: p.right - r.right, across: forced }; });
    await key('Escape', 27);
    check('a bot\'s name of 200 letters, typed in, its end shown: the field stays inside the panel, and the panel cannot be scrolled sideways', name.letters === 200 && name.focus && name.left >= 15 && name.right >= 15 && name.across === 0, name);

    // 3. A bar that is always there. The headless browser hides its own, so one of the same width is drawn by style.
    const places = () => ev((s) => {
      const p = document.querySelector('aside.details').getBoundingClientRect(), at = (q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && [Math.round((r.left - p.left) * 10) / 10, Math.round((p.right - r.right) * 10) / 10]; }, b = document.querySelector('.details-body');
      return { bar: b.offsetWidth - b.clientWidth, room: b.scrollHeight - b.clientHeight, across: b.scrollWidth - b.clientWidth, face: at('.who-face'), name: at('.who-name'), tabs: at('.tabs'), card: at('.tabpanel .card'), row: at(s), window: at('.voice-picker') };
    }, VOICE);
    const bars = async (on) => { await page.send('Emulation.setScrollbarsHidden', { hidden: !on }); await ev((on, w) => { document.getElementById('__bar')?.remove(); if (!on) return; const s = document.createElement('style'); s.id = '__bar'; s.textContent = `.details-body { scrollbar-width: auto !important; } .details-body::-webkit-scrollbar { width: ${w}px; } .details-body::-webkit-scrollbar-thumb { background: rgb(128 128 128 / 0.6); border-radius: 6px; }`; document.head.append(s); }, on, BAR); await wait(300); };
    await live(600);
    const seen = {};
    try {
      for (const on of [false, true]) { await bars(on); await press(VOICE); seen[on ? 'with' : 'without'] = await places(); if (on) await shot('voice-with-a-bar-600-high'); await key('Escape', 27); if (on) await shot('panel-with-a-bar-600-high'); }
    } finally { await bars(false); await page.send('Emulation.setScrollbarsHidden', { hidden: true }); }
    const { bar: none, ...bare } = seen.without, { bar, ...barred } = seen.with;
    precondition(`the panel is longer than the window, first with no bar, then with one ${BAR} wide`, none === 0 && bar === BAR && bare.room > 0, seen);
    check('with a scroll bar always shown the picture, the name, the tabs, the cards and the Voice window stand where they stand without one', JSON.stringify(bare) === JSON.stringify(barred) && bare.across === 0 && bare.window !== null, seen);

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
    check('the avatar editor stands 6 under the avatar, at 138 at rest; it goes with it as the wheel moves the panel, and closes once the avatar is under the head, the focus back on it and the panel left where it is',
      rest.top === 138 && some.at === 30 && some.top !== null && Math.abs(some.top - some.under - 6) <= 0.5 && some.top < rest.top && past.top === null && past.under <= 60 && past.focus && later.at === past.at && past.at > 60, { rest, some, past, later });
  } finally {
    await ev(() => { document.getElementById('__bar')?.remove(); document.activeElement?.blur?.(); });
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    stub.rows = [];
  }
}
