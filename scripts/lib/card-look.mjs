// Three looks held to the pictures of the real app, 1.11.1 (h-oracle, h-avatar), and read as those were: from a
// screenshot at 1x, dark, or as a box. Only relations and numbers are taken; the drawings are ours.
//   the preview card   a light edge, 53 on its 31, one px inside, and a shade: 11 on the page's 18 just under it, 18 again 22 lower
//   a bot in the list  upright under the pointer it is 29.25 wide and tall, tilted 37 across
//   the panel's picture under the pencil   its eyes 18 on its 36, and round only at the very corner; at rest, tilted, it is 64 by 60
// In light, where nothing is recorded: an edge darker than the card, and a shade. At 390 the phone's list is the same list.
import { decode } from './pixels.mjs';

export async function cardLook({ check, precondition, ev, open, base, page, mouse, until, windowFocus }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const still = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
  });
  const box = (sel) => ev((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; }, sel);
  const over = async (sel) => { const b = await box(sel); await mouse('mouseMoved', b.x + b.w / 2, b.y + b.h / 2); await still(); };
  const shot = async () => decode((await page.send('Page.captureScreenshot', { format: 'png' })).data);
  const TILE = ".rail-list .rail-tile[aria-current='page']";
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  try {
    await size(1040, 760);
    await open(`${base}/gate/oracle-hover-bot-tile-2`); await windowFocus(true);
    await until(async () => !!(await box(TILE)), 15000, 'the oracle scene').catch(() => {});
    const cardOf = async () => {
      await mouse('mouseMoved', 1020, 600); await still(); await over(TILE);
      await until(async () => !!(await box('.preview')), 5000, 'the preview').catch(() => {});
      const c = await box('.preview'), img = await shot(), left = Math.round(c.x), top = Math.round(c.y), foot = Math.round(c.y + c.h), down = Math.round(c.y + c.h / 2), x = left + 71;
      return { left, foot, inside: img.at(left + 3, down)[0], edge: img.at(left, down)[0], under: img.at(x, foot + 1)[0], lower: img.at(x, foot + 10)[0], far: img.at(x, foot + 26)[0], face: await box(`${TILE} .face`), top };
    };
    const dark = await cardOf();
    precondition('the preview card is up, on the page\'s own ground', dark.inside === 31 && dark.far >= 17 && dark.far <= 18, dark);
    check('the preview card has the real one\'s light edge and shade', Math.abs(dark.edge - 53) <= 3 && Math.abs(dark.under - 11) <= 2 && dark.lower > dark.under && dark.lower < dark.far, dark);
    check('upright under the pointer the bot in the list is 29.25 wide and tall, as the real one', [dark.face.w, dark.face.h].every((v) => Math.abs(v - 29.25) <= 0.5), dark.face);

    // At rest: every pixel of the panel's picture that is not the ground (18), and the name's place, which its size does not move.
    await mouse('mouseMoved', 1020, 600); await still();
    const rest = await shot(), who = await box('.who-face'), xs = [], ys = [];
    for (let y = Math.round(who.y) - 6; y < who.y + who.h + 6; y++) for (let x = Math.round(who.x) - 6; x < who.x + who.w + 6; x++) if (Math.abs(rest.at(x, y)[0] - 18) > 12) { xs.push(x); ys.push(y); }
    const tilted = { w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1, who, name: await box('.who-name') };
    check('the panel\'s picture at rest is 64 by 60 on the screen, in its 64 box, the name 16 under it', Math.abs(tilted.w - 64) <= 1 && Math.abs(tilted.h - 60) <= 1 && who.w === 64 && who.h === 64 && Math.abs(tilted.name.y - who.y - who.h - 16) <= 0.5, tilted);
    await over('.who-face');
    const f = await box('.who-face .face'), pic = await shot(), l = Math.round(f.x), t = Math.round(f.y);
    const eye = await ev(() => { const s = getComputedStyle(document.querySelector('.who-face .face'), '::before'); return { x: parseFloat(s.left), y: parseFloat(s.top), w: parseFloat(s.width), h: parseFloat(s.height) }; });
    // The left eye's own left edge: the pencil is drawn over the middle.
    const under = { box: f, ground: pic.at(l - 4, t + 26)[0], face: pic.at(l + 8, t + 44)[0], eye: pic.at(l + Math.round(eye.x), t + Math.round((eye.y + eye.h / 2) * 1.136))[0], corner: pic.at(l + 2, t + 2)[0], outside: pic.at(l, t)[0] };
    check('under the pencil the picture is 52, darkened to 36, its eyes faintly there, darker, and its corner filled 2 px in', Math.abs(f.w - 52) <= 0.5 && Math.abs(f.h - 52) <= 0.5 && Math.abs(under.face - 36) <= 2 && under.eye >= 12 && under.eye <= 22 && Math.abs(under.corner - 36) <= 2 && under.outside < 30, under);

    await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
    const light = await cardOf();
    await over('.who-face');
    const lp = await shot(), lit = { face: lp.at(l + 8, t + 44)[0], eye: lp.at(l + Math.round(eye.x), t + Math.round((eye.y + eye.h / 2) * 1.136))[0] };
    check('in light the card has an edge darker than itself and a shade under it, and the eyes are still darker than the face', light.edge <= light.inside - 10 && light.under <= light.far - 15 && light.lower > light.under && lit.eye <= lit.face - 15, { light, lit });
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await mouse('mouseMoved', 200, 700).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
