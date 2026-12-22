// The Voice dialog stays inside a short window (styles/voice.css): its foot, 4 above its row at 760 tall, stops
// 8 inside the window's bottom, and its voice grid takes what is left (322 at most), still scrolling.
// Before, the foot stayed at that place whatever the window, so under about 480 tall the lower voices lay
// below the window's edge. Read on the oracle scene (/gate/oracle-turn-1040), the dialog opened from
// its row. The Language list, opened in that window, lies inside the page too, its first and last rows both in
// reach. And with the row scrolled to the panel's top, right under its tabs (a long card under it, put in here,
// gives the panel something to scroll), and pressed there by the mouse, the window hangs lower, with a row of voices to see and the last in reach:
// before, the voices shrank to nothing. Scrolled less, its foot is 4 above the row, and goes with it as the wheel moves
// the panel under the open window; once the row is under the tabs the window closes, the focus back on the row and the
// panel left where the wheel took it. Control: at 1040 x 760 the grid is 322 tall, as measured, and the foot 4 above the row.
const VOICE = 'button[data-picker="voice-picker"]';

export async function voiceShort({ check, precondition, ev, open, base, wait, until, page, click }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev((row) => {
    const box = document.querySelector('.voice-picker')?.getBoundingClientRect();
    const grid = document.querySelector('.voice-grid');
    const g = grid?.getBoundingClientRect();
    return box && g ? { row: document.querySelector(row)?.getBoundingClientRect().top ?? null, top: box.top, bottom: box.bottom, grid: g.height, gridTop: g.top, gridBottom: g.bottom, scrolls: grid.scrollHeight > grid.clientHeight + 1, innerHeight } : null;
  }, VOICE);
  const openAt = async (width, height) => {
    await size(width, height);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
    await wait(200);
    await ev((s) => document.querySelector(s)?.click(), VOICE);
    await until(async () => !!(await look()), 3000, 'the Voice dialog').catch(() => {});
    await wait(200);
    return look();
  };

  try {
    const tall = await openAt(1040, 760);
    precondition('control: at 1040 x 760 the open Voice dialog\'s grid is 322 tall and its foot 4 above its row', !!tall && tall.row !== null && Math.abs(tall.grid - 322) <= 0.5 && Math.abs(tall.bottom - (tall.row - 4)) <= 0.5, tall);

    const short = await openAt(1040, 420);
    // Scroll the grid to its end: Zenith, the last voice, must then lie inside the grid and the window.
    const zenith = await ev(() => {
      const grid = document.querySelector('.voice-grid');
      if (!grid) return null;
      grid.scrollTop = grid.scrollHeight;
      const g = grid.getBoundingClientRect();
      const card = [...grid.querySelectorAll('[role=radio]')].find((r) => r.querySelector('.voice-name')?.textContent.trim() === 'Zenith');
      const r = card?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom, gridTop: g.top, gridBottom: g.bottom, innerHeight } : null;
    });
    check('at a 1040 x 420 window the open Voice dialog\'s box ends inside the window and its grid scrolls to Zenith',
      !!short && short.top >= -0.5 && short.bottom <= short.innerHeight + 0.5 && short.scrolls && short.grid > 0 && short.grid <= 322.5
        && !!zenith && zenith.top >= zenith.gridTop - 0.5 && zenith.bottom <= zenith.gridBottom + 0.5 && zenith.bottom <= zenith.innerHeight + 0.5,
      { short, zenith });
    // The Language list in the same short window: pressed open, then its ends by key.
    const press = async (k) => { const vk = { End: 35, Home: 36 }[k]; for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk }); await wait(150); };
    await ev(() => document.querySelector('.voice-dialog [role=combobox][aria-label="Language"]')?.click());
    await until(() => ev(() => !!document.querySelector('[role=listbox][aria-label=Language]')), 3000, 'the Language list').catch(() => {});
    await wait(200);
    const row = () => ev(() => {
      const b = document.querySelector('.language-picker')?.getBoundingClientRect(), f = document.activeElement, r = f?.getAttribute('role') === 'option' ? f.getBoundingClientRect() : null;
      return { top: b?.top ?? null, bottom: b?.bottom ?? null, innerHeight, row: r && { says: f.textContent.trim(), seen: r.top >= Math.max(0, b.top) - 0.5 && r.bottom <= Math.min(innerHeight, b.bottom) + 0.5, hit: f.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) } };
    });
    const list = { opened: await row() };
    await press('End'); list.end = await row();
    await press('Home'); list.home = await row();
    const reached = (x, says) => x.row?.says === says && x.row.seen && x.row.hit;
    check('in that window the Language list opens inside the page, and End and Home bring its last and first rows into view, on top',
      list.opened.top !== null && list.opened.top >= -0.5 && list.opened.bottom <= list.opened.innerHeight + 0.5 && reached(list.opened, 'Auto-detect') && reached(list.end, 'Vietnamese') && reached(list.home, 'Auto-detect'), list);

    // The Voice row near the top of the panel, at the usual window.
    await size(1040, 760);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
    await wait(200);
    const rowTop = await ev((s) => {
      const body = document.querySelector('.details-body'), long = document.createElement('div');
      long.style.cssText = 'height: 1200px; flex: none';
      body?.append(long);
      const v = document.querySelector(s), tabs = document.querySelector('.tabs-row');
      if (body && v) body.scrollTop += v.getBoundingClientRect().top - 104;
      const r = v?.getBoundingClientRect(), hit = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { top: r?.top ?? null, scrolled: body?.scrollTop ?? null, tabs: tabs?.getBoundingClientRect().bottom ?? null, at: r && [r.x + r.width / 2, r.y + r.height / 2], pressed: !!hit && v.contains(hit) };
    }, VOICE);
    precondition('the panel is scrolled so that the Voice row lies right under its tabs, where the mouse still reaches it', rowTop.top !== null && rowTop.scrolled > 0 && rowTop.top >= rowTop.tabs - 1 && rowTop.top < 120 && rowTop.pressed, rowTop);
    await click(...rowTop.at);
    await until(async () => !!(await look()), 3000, 'the Voice dialog').catch(() => {});
    await wait(200);
    const high = await look();
    const last = await ev(() => {
      const grid = document.querySelector('.voice-grid');
      if (!grid) return null;
      grid.scrollTop = grid.scrollHeight;
      const g = grid.getBoundingClientRect(), r = [...grid.querySelectorAll('[role=radio]')].at(-1).getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, gridTop: g.top, gridBottom: g.bottom };
    });
    check('with the Voice row at the panel\'s top the window lies inside the page, shows at least a whole row of voices and scrolls to the last',
      !!high && Math.abs(high.bottom - 250) <= 0.5 && high.top >= -0.5 && high.bottom <= high.innerHeight + 0.5 && high.grid >= 84 && high.scrolls && !!last && last.top >= last.gridTop - 0.5 && last.bottom <= last.gridBottom + 0.5, { rowTop, high, last });

    // Scrolled less, then further by the wheel with the window open.
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => !(await look()), 3000, 'the Voice dialog gone').catch(() => {});
    const at = await ev((s) => { const body = document.querySelector('.details-body'), v = document.querySelector(s); body.scrollTop += v.getBoundingClientRect().top - 400; const r = v.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, VOICE);
    await wait(200); await click(...at);
    await until(async () => !!(await look()), 3000, 'the Voice dialog').catch(() => {}); await wait(200);
    const some = await look();
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 880, y: 600, deltaX: 0, deltaY: 60 }); await wait(400);
    const on = await look();
    check('from a panel scrolled part of the way the window opens with its foot 4 above its row, and the wheel moves both together',
      !!some && !!on && Math.abs(some.row - 400) <= 1 && Math.abs(some.bottom - (some.row - 4)) <= 0.5 && Math.abs(some.row - on.row - 60) <= 1 && Math.abs(on.bottom - (on.row - 4)) <= 0.5, { some, on });
    for (let i = 0; i < 4; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 880, y: 700, deltaX: 0, deltaY: 150 }); await wait(80); }
    await wait(500);
    const past = await ev((s) => { const v = document.querySelector(s), body = document.querySelector('.details-body'); return { row: v.getBoundingClientRect().bottom, tabs: document.querySelector('.tabs-row').getBoundingClientRect().bottom, scrolled: body.scrollTop, room: body.scrollHeight - body.clientHeight, focus: document.activeElement === v, open: !!document.querySelector('.voice-picker') }; }, VOICE);
    check('scrolled on until its row is under the tabs, the window closes, the focus is on the row again, and the panel stays where the wheel took it', !!on && !past.open && past.focus && past.row <= past.tabs && past.scrolled > 0, past);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
