// On a phone the bot list slides in over 0.3 s, and the open bot's tile takes the focus as it starts (rail-phone.mjs). Its
// chat preview was placed where the tile stood then, off the window's left edge, and stayed there: half over the list,
// half out of sight. Now the card follows its tile (tips.tsx useHover), so once all stands still it is 8 right of the
// tile and centred on it, whole and 8 inside the window: at 390 by keyboard and by a pointer that is there before the
// tile is, and at 320, where it is narrower than its 260. Control: at 1040, with no slide, it stands there too.
// Following never brings a card back (hints.mjs has the same for a hint): after a press on the bot, or a window left, a
// scroll and a new size leave it away; a list opened by touch shows none; and closed by Escape under a pointer that
// has not moved, the list takes its card with it.
// Read only when the list has stopped and two readings are the same. The motion is asked for, as hosted Macs ask for
// less and the list then does not slide at all. Nothing under 720 is captured on the oracle.
export async function railCard({ check, precondition, ev, open, base, page, mouse, key, until, wait, windowFocus }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null; };
    const rail = document.querySelector('aside.rail');
    return { w: innerWidth, h: innerHeight, moving: rail.getAnimations().some((a) => a.playState === 'running'), slide: getComputedStyle(rail).transitionDuration, rail: box('aside.rail'), tile: box(".rail .rail-tile[aria-current='page']"), card: box('.preview') };
  });
  const still = async () => {
    let was = null;
    await until(async () => { const now = await look(), same = !now.moving && !!now.card && JSON.stringify(now) === was; was = JSON.stringify(now); return same; }, 5000, 'the list and the card to stand still').catch(() => {});
    return look();
  };
  const beside = (l) => !!l.card && !!l.tile && Math.abs(l.card.left - l.tile.right - 8) <= 0.5 && Math.abs((l.card.top + l.card.bottom) / 2 - (l.tile.top + l.tile.bottom) / 2) <= 0.5
    && l.rail.left === 0 && l.card.top >= 7.5 && l.card.right <= l.w - 7.5 && l.card.bottom <= l.h - 7.5;
  const load = async (w) => {
    await size(w, 800);
    await open(`${base}/gate/oracle-hover-bot-tile-2`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('.rail-toggle') && !!document.querySelector(".rail .rail-tile[aria-current='page']")), 15000, 'the oracle scene').catch(() => {});
    await mouse('mouseMoved', w - 20, 600); await ev(() => document.activeElement?.blur()); await wait(200);
    const l = await look();
    precondition(`the scene is up at ${w} with no card, ${w < 600 ? 'its list off screen and set to slide' : 'its list on screen'}`, l.w === w && !l.card && (w < 600 ? l.rail.right <= 0 && l.slide.includes('0.3s') : l.rail.left === 0), l);
  };
  const byKey = async () => { await ev(() => document.querySelector('.rail-toggle').focus()); await key('Enter'); return still(); };
  const byPointer = async () => {
    const [x, y] = await ev(() => { const r = document.querySelector('.rail-toggle').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    const tile = (await look()).tile, across = 44, down = (tile.top + tile.bottom) / 2; // where the tile will stand: the list's middle
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(type, x, y);
    await mouse('mouseMoved', across, down); await wait(100); await mouse('mouseMoved', across + 2, down);
    return still();
  };
  const railStill = async (out) => { await until(async () => { const l = await look(); return !l.moving && (out ? l.rail.left === 0 : l.rail.right <= 0); }, 5000, `the list ${out ? 'open' : 'shut'}`).catch(() => {}); };
  // What makes a card follow, with nothing moved: any card that could come back would, within these frames.
  const nudge = async () => { await ev(async () => { window.dispatchEvent(new Event('resize')); document.querySelector('.rail-list').dispatchEvent(new Event('scroll')); for (let i = 0; i < 4; i++) await new Promise((ok) => requestAnimationFrame(ok)); }); await wait(300); return look(); };
  const button = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more });
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  try {
    await load(1040);
    const t = (await look()).tile;
    await mouse('mouseMoved', (t.left + t.right) / 2, (t.top + t.bottom) / 2);
    const wide = await still();
    check('control: at 1040 the open bot\'s card stands 8 right of its tile, centred on it and 260 wide', beside(wide) && Math.abs(wide.card.right - wide.card.left - 260) <= 0.5, wide);

    await load(390);
    const phone = await byKey();
    check('at 390, the list opened by keyboard: once it stands still the card is beside the focused bot, whole and inside the window', beside(phone) && Math.abs(phone.card.right - phone.card.left - 260) <= 0.5, phone);
    await load(390);
    const pointed = await byPointer();
    check('at 390, the list opened by the pointer, which then waits where the bot comes: the card is beside it, whole and inside the window', beside(pointed), pointed);
    await load(320);
    const small = await byKey();
    check('at 320 the card is beside the bot and narrower, so it still ends inside the window', beside(small), small);

    // Held, and let go elsewhere, so the bot is not picked and the list stays open.
    await load(390);
    const up = await byKey(), [x, y] = [(up.tile.left + up.tile.right) / 2, (up.tile.top + up.tile.bottom) / 2];
    await mouse('mouseMoved', x, y); await button('mousePressed', x, y);
    await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
    const held = await nudge();
    await button('mouseMoved', x, 700, { buttons: 1 }); await button('mouseReleased', x, 700);
    check('a press on the bot takes the card away, and a scroll or a new size does not bring it back', !!up.card && !held.card && held.rail.left === 0, { up, held });

    await load(390);
    const there = await byKey();
    await windowFocus(false);
    await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
    const left = await nudge();
    await windowFocus(true);
    check('a window that loses the focus loses the card, and following does not bring it back', !!there.card && !left.card && left.rail.left === 0, { there, left });

    await load(390);
    const over = await byPointer();
    await key('Escape'); await railStill(false);
    await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
    const shut = await look();
    check('the list closed by Escape under a pointer that has not moved takes its card with it', !!over.card && shut.rail.right <= 0 && !shut.card, { over, shut });

    // Last: a touch leaves the page in touch's hands.
    await load(390);
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    let touched, touches;
    try {
      const at = await ev(() => { window.__touches = 0; addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') window.__touches++; }, true); const r = document.querySelector('.rail-toggle').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const tap = async (p) => { await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
      await tap(at); await railStill(true); await wait(400);
      touched = await nudge(); touches = await ev(() => window.__touches);
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
    check('a list opened by touch shows no card', touches === 1 && touched.rail.left === 0 && !touched.card, { touches, touched });
  } finally {
    await windowFocus(true).catch(() => {});
    await mouse('mouseMoved', 200, 700).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
