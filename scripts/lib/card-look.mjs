// Three looks held to the pictures of the real app, 1.11.1 (h-oracle, h-avatar), and read as those were: from a
// screenshot at 1x, dark, or as a box. Only relations and numbers are taken; the drawings are ours.
//   the preview card   a light edge, 53 on its 31, one px inside, and a shade: 11 on the page's 18 just under it, 18 again 22 lower
//   a bot in the list  tilted it is 37 by 34; upright under the pointer it is 29.25 wide and tall, tilted 37 across
//   a bot with no look is 119 at rest, in the list and in the panel; the unread dot has 2 of the list's ground round it
//   a question's card has a shade: 16 on the page's 18 just under it, 18 again some 10 lower
//   the panel's picture under the pencil   its eyes 18 on its 36, and round only at the very corner; at rest, tilted, it is 64 by 60
// In light, where nothing is recorded: an edge darker than the card, and a shade. At 390 the phone's list is the same list.
// BARKBOT_SHOTS=<folder> also saves main-view.png, main-view-light.png and main-view-unread.png there (for a person, no check reads them).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from './pixels.mjs';

export async function cardLook({ check, precondition, ev, open, base, page, mouse, until, windowFocus }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const still = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
  });
  const box = (sel) => ev((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; }, sel);
  const over = async (sel) => { const b = await box(sel); await mouse('mouseMoved', b.x + b.w / 2, b.y + b.h / 2); await still(); };
  // One place, as the page draws it: { at(x, y) } in the page's own px. Taken until two in a row are the same, so nothing
  // is read on its way (what the page's style already says may be a frame or more ahead of what is drawn).
  const shot = async (x, y, width, height) => {
    const take = async () => (await page.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } })).data;
    let was = null, now = await take();
    for (let n = 0; n < 40 && now !== was; n++) { was = now; await ev(() => new Promise((ok) => setTimeout(ok, 50))); now = await take(); }
    const img = decode(now);
    return { at: (px, py) => img.at(px - x, py - y) };
  };
  const keep = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, name), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  // How much of a square place is not its ground: [width, height].
  const extent = async (x, y, side, ground) => {
    const img = await shot(x, y, side, side), xs = [], ys = [];
    for (let j = y; j < y + side; j++) for (let i = x; i < x + side; i++) if (Math.abs(img.at(i, j)[0] - ground) > 12) { xs.push(i); ys.push(j); }
    return [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
  };
  const TILE = ".rail-list .rail-tile[aria-current='page']";
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  try {
    await size(1040, 760);
    await open(`${base}/gate/oracle-hover-bot-tile-2`); await windowFocus(true);
    await until(async () => !!(await box(TILE)), 15000, 'the oracle scene').catch(() => {});
    const cardOf = async () => {
      await mouse('mouseMoved', 1020, 600); await still(); await over(TILE);
      await until(async () => !!(await box('.preview')), 5000, 'the preview').catch(() => {});
      const c = await box('.preview'), left = Math.round(c.x), top = Math.round(c.y), foot = Math.round(c.y + c.h), down = Math.round(c.y + c.h / 2), x = left + 71;
      const img = await shot(left - 4, top - 4, 80, foot - top + 34);
      return { left, foot, inside: img.at(left + 3, down)[0], edge: img.at(left, down)[0], edges: [img.at(x, top)[0], img.at(x, foot - 1)[0]], under: img.at(x, foot + 1)[0], lower: img.at(x, foot + 10)[0], far: img.at(x, foot + 26)[0], face: await box(`${TILE} .face`), top };
    };
    const dark = await cardOf();
    precondition('the preview card is up, on the page\'s own ground', dark.inside === 31 && dark.far >= 17 && dark.far <= 18, dark);
    check('the preview card has the real one\'s light edge, whole on one row above and below and on one column, and its shade', [dark.edge, ...dark.edges].every((v) => Math.abs(v - 53) <= 3) && Math.abs(dark.under - 11) <= 2 && dark.lower > dark.under && dark.lower < dark.far, dark);
    check('upright under the pointer the bot in the list is 29.25 wide and tall, as the real one', [dark.face.w, dark.face.h].every((v) => Math.abs(v - 29.25) <= 0.5), dark.face);

    // At rest: every pixel of the panel's picture that is not the ground (18), and the name's place, which its size does not move.
    await mouse('mouseMoved', 1020, 600); await still();
    const who = await box('.who-face'), tile = await box(TILE), [w, h] = await extent(Math.round(who.x) - 6, Math.round(who.y) - 6, 76, 18);
    const tilted = { w, h, who, name: await box('.who-name') };
    const listed = await extent(Math.round(tile.x) + 4, Math.round(tile.y) + 4, 46, 31);
    check('at rest, tilted, the bot in the list is 37 by 34', Math.abs(listed[0] - 37) <= 1 && Math.abs(listed[1] - 34) <= 1, listed);
    check('the panel\'s picture at rest is 64 by 60 on the screen, in its 64 box, the name 16 under it', Math.abs(tilted.w - 64) <= 1 && Math.abs(tilted.h - 60) <= 1 && who.w === 64 && who.h === 64 && Math.abs(tilted.name.y - who.y - who.h - 16) <= 0.5, tilted);
    await keep('main-view.png');
    // The grey, low in each picture, away from its eyes and edges.
    const grey = async (b) => { const x = Math.round(b.x + b.w / 2), y = Math.round(b.y + b.h * 0.72); return (await shot(x, y, 1, 1)).at(x, y)[0]; };
    const greys = { panel: await grey(who), list: await grey(tile) };
    check('a bot with no look is the real one\'s grey, 119, in the list and in the panel', Object.values(greys).every((v) => Math.abs(v - 119) <= 1), greys);

    // The dot is laid in as Rail.tsx lays it, on the open bot, whose face is behind it, and taken out again. On a tile that is not open the ground is the list's own.
    const dotted = async (open) => {
      await ev(([sel, open]) => { const t = document.querySelector(sel), d = document.createElement('span'); d.className = 'unread'; d.dataset.laid = ''; d.style.animation = 'none'; if (!open) t.removeAttribute('aria-current'); t.append(d); }, [TILE, open]);
      const d = await box('[data-laid]'), x = Math.round(d.x), y = Math.floor(d.y), img = await shot(x - 6, y - 6, 20, 20);
      if (!open) await keep('main-view-unread.png');
      await ev((open) => { const d = document.querySelector('[data-laid]'), t = d.parentElement; d.remove(); if (!open) t.setAttribute('aria-current', 'page'); }, open);
      return { dot: img.at(x + 4, y + 4), ring: [img.at(x - 1, y + 4)[0], img.at(x + 4, y - 1)[0]], face: img.at(x - 5, y - 1)[0] };
    };
    const dots = { shut: await dotted(false), open: await dotted(true) };
    check('round the unread dot the face is cut away to the ground: 14 on a tile that is not open, the open one\'s own 32', Object.entries({ shut: 14, open: 32 }).every(([k, v]) => dots[k].ring.every((r) => Math.abs(r - v) <= 2) && dots[k].dot[2] === 255 && dots[k].face > 100), dots);

    // The answered question on the page: straight down from the middle of its foot.
    const q = await box('.transcript .qcard-box');
    precondition('the scene has a question\'s card whose foot is in sight', !!q && q.y + q.h > 100 && q.y + q.h < 680, q);
    const qx = Math.round(q.x + q.w - 40), foot = Math.round(q.y + q.h), low = await shot(qx, foot, 1, 12), cast = [1, 2, 4, 6, 10].map((n) => low.at(qx, foot + n)[0]);
    check('the question\'s card has the real one\'s shade: 16 just under it, no darker further down, and gone 10 below', Math.abs(cast[0] - 16) <= 1 && cast.every((v, i) => !i || v >= cast[i - 1]) && cast[2] <= 17 && cast.at(-1) === 18, cast);

    await over('.who-face');
    const f = await box('.who-face .face'), l = Math.round(f.x), t = Math.round(f.y), pic = await shot(l - 6, t - 6, 64, 64);
    const eye = await ev(() => { const s = getComputedStyle(document.querySelector('.who-face .face'), '::before'); return { x: parseFloat(s.left), y: parseFloat(s.top), w: parseFloat(s.width), h: parseFloat(s.height) }; });
    // The left eye's own left edge: the pencil is drawn over the middle.
    const under = { box: f, ground: pic.at(l - 4, t + 26)[0], face: pic.at(l + 8, t + 44)[0], eye: pic.at(l + Math.round(eye.x), t + Math.round((eye.y + eye.h / 2) * 1.136))[0], corner: pic.at(l + 2, t + 2)[0], outside: pic.at(l, t)[0] };
    check('under the pencil the picture is 52, darkened to 36, its eyes faintly there, darker, and its corner filled 2 px in', Math.abs(f.w - 52) <= 0.5 && Math.abs(f.h - 52) <= 0.5 && Math.abs(under.face - 36) <= 2 && Math.abs(under.eye - 18) <= 1 && Math.abs(under.corner - 36) <= 2 && under.outside < 30, under);

    await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
    await mouse('mouseMoved', 1020, 600); await still(); await keep('main-view-light.png');
    const light = await cardOf();
    await over('.who-face');
    const lp = await shot(l - 6, t - 6, 64, 64), lit = { face: lp.at(l + 8, t + 44)[0], eye: lp.at(l + Math.round(eye.x), t + Math.round((eye.y + eye.h / 2) * 1.136))[0] };
    check('in light the card has an edge darker than itself and a shade under it, and the eyes are still darker than the face', light.edge <= light.inside - 10 && light.under <= light.far - 15 && light.lower > light.under && lit.eye <= lit.face - 15 && lit.face >= 225, { light, lit });
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await mouse('mouseMoved', 200, 700).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
