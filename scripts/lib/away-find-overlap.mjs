// While you were away (components/Away.tsx) and the find bar (FindBar.tsx) both sit at top 60: at
// 1100 x 760 with the details panel open the card spans about 104-504 and the bar 434-768, and the
// card (z 4) hid the find field. Now the card goes under the bar when the two meet. At 1100 with the
// card up, Command+F: the two boxes do not intersect, the find field is the top element at its own
// middle and takes typed text. Control: at 1600 they did not meet before either, and the card stays
// at 60. The card comes up as in away-dismiss-focus.mjs (document.hasFocus stubbed, Date.now skewed
// by 130 s); `first` is open. It leaves the window size, the page's clock and focus as found.
export async function awayFindOverlap({ check, precondition, ev, open, base, until, wait, live, flip, page, first, second }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 0, mobile: false });
  const setup = () => ev(() => {
    window.__focused = true;
    document.hasFocus = () => window.__focused;
    if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
    window.__skew = 0;
    window.dispatchEvent(new Event('focus'));
  });
  const read = () => ev(() => {
    const r = (el) => { const b = el?.getBoundingClientRect(); return b ? { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) } : null; };
    const card = r(document.querySelector('.away'));
    const bar = r(document.querySelector('.find-bar'));
    const field = document.querySelector('.find-field');
    const f = field?.getBoundingClientRect();
    const hit = f ? document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2) : null;
    return {
      card, bar,
      meet: !!card && !!bar && card.left < bar.right && bar.left < card.right && card.top < bar.bottom && bar.top < card.bottom,
      fieldOnTop: !!field && hit === field,
      focused: document.activeElement === field,
      value: field?.value ?? null,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  });
  const panelOpen = async () => {
    await ev(() => { if (document.querySelector('.app')?.getAttribute('data-panel') !== 'open') document.querySelector('button.bot-pill')?.click(); });
    await until(async () => (await read()).panel === 'open', 3000, 'the details panel open').catch(() => {});
    await wait(400);
  };
  const find = async () => {
    const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
    await ev(() => document.querySelector('.transcript')?.focus());
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    await until(async () => (await read()).focused, 3000, 'the find field').catch(() => {});
    await wait(300);
  };
  try {
    await size(1600);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open`, (await live()).header === first.name, { header: (await live()).header });
    await setup();

    // Away 2 min while the second bot ends a turn: the card comes up.
    await ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
    await ev(() => { window.__skew += 130000; window.__focused = true; window.dispatchEvent(new Event('focus')); });
    await until(async () => !!(await read()).card, 3000, 'the away card').catch(() => {});
    await panelOpen();
    precondition('at 1600 with the panel open, While you were away is up', !!(await read()).card && (await read()).panel === 'open', await read());

    // Control: at 1600 the two never met; the card stays at 60.
    await find();
    const wide = await read();
    check('control: at 1600 x 760 with the panel open and the away card up, Command+F opens the find bar beside the card, not over it, and the card stays at top 60',
      !!wide.bar && !wide.meet && wide.card?.top === 60 && wide.fieldOnTop, wide);
    await ev(() => document.querySelector('.find-close')?.click());
    await until(async () => !(await read()).bar, 3000, 'the find bar to close').catch(() => {});

    // At 1100 they met: now the card goes under the bar and the field takes typed text.
    await size(1100);
    await wait(400);
    await panelOpen();
    precondition('at 1100 with the panel open, the away card is still up', !!(await read()).card && (await read()).panel === 'open', await read());
    await find();
    await page.send('Input.insertText', { text: 'oak' });
    await wait(200);
    const narrow = await read();
    check('at 1100 x 760 with the panel open and the away card up, Command+F: the card and the find bar do not intersect, the find field is on top at its middle and takes typed text',
      !!narrow.bar && !!narrow.card && !narrow.meet && narrow.fieldOnTop && narrow.focused && narrow.value === 'oak', narrow);
    await ev(() => document.querySelector('.find-close')?.click());
  } catch (e) {
    check('the away-find-overlap checks ran to their end', false, String(e));
  } finally {
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
