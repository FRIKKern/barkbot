// The bot's name at the top opens up with the panel closed (styles/convo.css .bot-pill::after). Read from a screen film
// of the oracle 1.11.1, 2026-12-22, one frame per 77 ms: under the pointer the pill widens by about 16 to a ›, still
// centred, in about 150 ms, and goes back. With the panel open it does neither. By keyboard: not recorded, so only the
// ring. Reduced motion: the end state at once. A long name still ends in an ellipsis, clear of Share and, at 390, of Bots.
// Nothing is judged by the clock: each look is read when no transition runs any more.
const PILL = 'View conversation details';
const AWAY = [300, 380];

export async function nameWidens({ check, precondition, ev, open, base, wait, until, windowFocus, page }) {
  const mouse = ([x, y]) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const tab = async () => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); };
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 0, mobile: false });
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const pill = () => ev(async (l) => {
    const end = performance.now() + 8000, frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const moving = () => document.getAnimations().some((a) => a instanceof CSSTransition && (a.pending || a.playState === 'running'));
    do { await frame(); await frame(); } while (performance.now() < end && moving());
    if (moving()) throw new Error('name-widens: still moving after 8 s, so nothing is measured');
    const p = document.querySelector(`button[aria-label="${l}"]`), r = p.getBoundingClientRect(), h = p.querySelector('[role=heading]'), m = getComputedStyle(p, '::after'), o = getComputedStyle(p);
    const box = (q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b?.width ? b : null; };
    return {
      panel: document.querySelector('.app').dataset.panel, over: p.matches(':hover'), focused: p.matches(':focus-visible'),
      // An outline there is to see: drawn, with a width and a colour.
      ring: o.outlineStyle !== 'none' && parseFloat(o.outlineWidth) >= 1 && !/, 0\)$|\/ 0\)$|transparent/.test(o.outlineColor), outline: `${o.outlineWidth} ${o.outlineStyle} ${o.outlineColor}`,
      width: r.width, mid: r.x + r.width / 2, mark: m.content === 'none' ? 0 : Number(m.opacity), moves: m.transitionDuration.split(', ').map(parseFloat),
      cut: h.scrollWidth > h.clientWidth, toShare: box('button.share').x - r.right, left: r.x, bots: box('.rail-toggle')?.right ?? null,
    };
  }, PILL);
  const at = () => ev((l) => { const r = document.querySelector(`button[aria-label="${l}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, PILL);
  const over = async () => { await mouse(await at()); return pill(); };
  const off = async () => { await mouse(AWAY); return pill(); };
  const same = (a, b) => Math.abs(a.width - b.width) < 0.5 && a.mark === 0 && b.mark === 0;
  const opensUp = (a, b) => !a.over && b.over && b.width - a.width >= 12 && b.width - a.width <= 20 && Math.abs(a.mid - b.mid) <= 0.5 && a.mark === 0 && b.mark === 1;
  const shut = async () => {
    await ev(() => document.querySelector('aside.details button[aria-label="Close"]').click());
    await until(async () => (await pill()).panel === 'closed', 5000, 'the panel closed');
  };
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(() => ev((l) => !!document.querySelector(`button[aria-label="${l}"]`), PILL), 15000, 'the oracle scene');
    await ev(() => document.activeElement?.blur()); await off();
  };

  await motion('no-preference'); // hosted macos-15 asks for reduced motion
  try {
    await fresh();
    const wide = [await off(), await over()];
    precondition('the oracle scene is up with the panel open and the pointer reaches the name', wide.every((p) => p.panel === 'open') && !wide[0].over && wide[1].over, wide);
    await off(); await shut();
    const closed = [await off(), await over(), await off()];
    check('With the panel closed the name under the pointer widens to a ›, centred where it was, moving for 150 ms at most, and goes back', closed.every((p) => p.panel === 'closed') && opensUp(closed[0], closed[1]) && same(closed[0], closed[2]) && closed[1].moves.every((s) => s > 0 && s <= 0.15), closed);
    check('control: with the panel open it keeps its width and shows no ›', same(...wide) && closed[1].mark === 1, { wide, closed });

    await ev(() => { const first = document.querySelector('button'); first?.focus(); first?.blur(); });
    let ringed = await pill();
    for (let n = 0; n < 60 && !ringed.focused; n++) { await tab(); ringed = await pill(); }
    check('The keyboard on the name brings a ring to see, no width and no ›', ringed.focused && ringed.ring && !closed[0].ring && closed[1].mark === 1 && same(closed[0], ringed), { rest: closed[0], ringed });
    await ev(() => document.activeElement?.blur());

    await ev(() => { document.querySelector('.bot-pill [role=heading]').textContent = 'A bot with a very long name '.repeat(8); });
    const long = {};
    for (const width of [1040, 600, 390]) { await size(width); await wait(150); long[width] = [await off(), await over()]; }
    await page.send('Emulation.clearDeviceMetricsOverride');
    check('A long name keeps its ellipsis as the › comes, clear of Share at 1040, 600 and 390, and of the Bots button at 390', Object.values(long).every(([a, b]) => a.mark === 0 && b.mark === 1 && [a, b].every((p) => p.cut && p.toShare >= 8)) && long[390].every((p) => p.bots >= 48 && p.left >= p.bots + 8), long);

    await motion('reduce');
    await fresh(); await shut();
    const still = [await off(), await over()];
    check('With reduced motion it is the same with nothing moving, where it moved without', opensUp(...still) && still[1].moves.every((s) => s === 0) && closed[1].moves.every((s) => s > 0), { still, closed });
  } finally {
    // As the next rule expects it: its window, no focus, the pointer away, the runner's own motion setting.
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await ev(() => document.activeElement?.blur()).catch(() => {});
    await mouse(AWAY).catch(() => {});
    await motion('').catch(() => {});
  }
}
