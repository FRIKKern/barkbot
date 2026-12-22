// What only an eye had found (22 December 2026), held to the same pictures of the oracle 1.11.1 that showed it: edges,
// shadows, a line, a size, a place to the pixel, and where the conversation stands when the panel has closed and opened.
// The numbers are in fixtures/oracle-1.11.1/interactions.json, `seen`. Ours is read the way they were: from a picture at
// 1042 x 760 and 1x, the test conversation's own words on screen, so a hairline is as thin and a shadow as deep.
//
// SEEN_GAPS is this file's part of the list in interactions.mjs, under the same rule: what matches again comes off.
// `ours` in the fixture is a value we keep on purpose, with the oracle's beside it: it is held too, at ours.
import { readJSON } from './data.mjs';
import { decode } from './pixels.mjs';

const FILE = 'fixtures/oracle-1.11.1/interactions.json';
export const SEEN_GAPS = {
  'seen conversation at its end, panel closed and open': '23 pt short with the panel closed, when pictures were sent',
  'seen line beside the bot list': 'no line',
  'seen preview card edge': 'no edge: 31, its ground',
  'seen preview card shadow': 'no shadow: 18, the ground under it',
  'seen name pill edge': '37',
  'seen name pill shadow': 'next to none: 17 on 18',
  'seen bot upright in the list': '34 across',
  'seen eyes behind the pencil': 'hidden: 36, the darkened face',
  'seen microphone foot': '5 wide: it stands on a foot',
  'seen Reply on your own message': '223 under the pointer: it lights up, the real one does not',
  'seen message box edge under the pointer': 'does not light up: 41',
  'seen message box shadow': 'no shadow: 18, the ground under it',
  'seen Jump to latest above the message box': '12: it stands 4 too high, and the box 1',
  'seen Jump to latest edge': '51',
  "seen picture of the bot's computer, two corners": 'one flat 39',
  'seen where the messages and the message box stand': 'the messages stand alike; the message box 1 higher',
};

/** The rows: { id: 'seen <what>', kind: 'seen', control, nth, file, real, within, oracle } (`oracle`: only where ours is kept). */
export const seenRows = () => readJSON(...FILE.split('/')).seen.map(({ what, value, within = 1, ours, why }) => ({
  id: `seen ${what}`, kind: 'seen', control: what, nth: 0, file: FILE, real: ours ?? value, within, ...(ours !== undefined && { oracle: value, why }),
}));

/** Alike: every number within `within` (one for all, or one for each), and as many of them. */
export const sameSeen = (real, ours, within) => (Array.isArray(real)
  ? Array.isArray(ours) && ours.length === real.length && real.every((v, i) => sameSeen(v, ours[i], Array.isArray(within) ? within[i] : within))
  : typeof ours === 'number' && Math.abs(ours - real) <= within);

const light = (c) => Math.max(...c);
/** A picture's column or row as greys. */
export const column = (img, x) => Array.from({ length: img.height }, (_, y) => light(img.at(x, y)));
export const across = (img, y) => Array.from({ length: img.width }, (_, x) => light(img.at(x, y)));
/** An upright line between two grounds: its grey and its width, or [0, 0] with none. */
export function between(row) {
  const ground = Math.max(row[0], row.at(-1)), lit = row.filter((v) => v > ground + 3);
  return lit.length ? [Math.max(...lit), lit.length] : [0, 0];
}
/** The first pixel of a column that is not the ground it starts on. */
export const starts = (col) => col.findIndex((v) => Math.abs(v - col[0]) > 6);
/** The size of what is lighter than `from` in a picture: [width, height]. */
export function extent(img, from) {
  const xs = [], ys = [];
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (light(img.at(x, y)) >= from) { xs.push(x); ys.push(y); }
  return xs.length ? [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1] : [0, 0];
}
/** How many pixels wide the lowest row with ink in it is. */
export function foot(img, by = 40) {
  const ground = light(img.at(0, 0));
  for (let y = img.height - 1; y >= 0; y--) { const n = across(img, y).filter((v) => v > ground + by).length; if (n) return n; }
  return 0;
}

/** Reads ours, on a page of the app that holds no Shell of its own (so one alone answers the keys). `liveMessages` is
 *  interactions.mjs's. Leaves the window's size as it was, and the pointer away. */
export async function readSeen({ page, ev, wait }, liveMessages) {
  const ours = new Map(), set = (what, v) => ours.set(`seen ${what}`, v);
  const mouse = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
  // Until nothing on the page has moved for 300 ms and three frames, 5 s at most: no fixed time that a slow Mac can miss.
  const still = async (ms = 0) => {
    await wait(ms);
    await ev(async () => {
      const look = () => [...document.querySelectorAll('.transcript, aside.details, .convo, .composer, .preview, .jump-latest, .overlay [role=dialog]')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, e.scrollTop, e.scrollHeight]; }).join();
      const t0 = performance.now(), turning = () => document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running');
      for (let was = look(), since = t0, n = 0; performance.now() - t0 < 5000 && (n < 3 || performance.now() - since < 300);) {
        await new Promise((ok) => requestAnimationFrame(ok));
        const now = look();
        if (now === was && !turning()) n++; else { n = 0; since = performance.now(); was = now; }
      }
    });
  };
  const move = async (x, y, ms = 0) => { await mouse('mouseMoved', x - 1, y); await mouse('mouseMoved', x, y); await still(ms); };
  const away = () => move(400, 672, 100);
  const click = async (x, y) => { await mouse('mouseMoved', x, y); for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, x, y, { button: 'left', clickCount: 1 }); };
  const box = (sel, last = false) => ev(([q, l]) => { const r = [...document.querySelectorAll(q)].at(l ? -1 : 0)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height] : null; }, [sel, last]);
  // What has yet to come: until it is there, 5 s at most.
  const comes = async (sel) => { let b = null; for (const end = performance.now() + 5000; !(b = await box(sel)) && performance.now() < end;) await wait(50); await still(); return b && box(sel); };
  const mid = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
  // A piece of the whole window's picture. Never asked for by `clip`: a clipped screenshot is drawn anew from the piece's
  // own corner, and a hairline at half a pixel comes out another grey than on the screen (41, where the window has 52).
  const shot = async (x, y, width, height) => {
    const all = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data), [l, t] = [Math.round(x), Math.round(y)];
    return { width, height, at: (i, k) => all.at(l + i, t + k) };
  };
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: 1, mobile: false });
  try {
    await liveMessages({ ev, wait }, 0); // as many messages as the oracle's pictures hold: the scroll ends on the same pixel
    await ev(() => document.activeElement?.blur()); await away();
    // Where things stand: the tops of the last eight, from the first line of the oracle's picture down, and the message box.
    // Read as drawn: a box at half a pixel is drawn from the one above, and that is what the eye compares.
    const tops = await ev(() => [...document.querySelectorAll('.transcript :is(.bubble, .picture-tiles .tile:first-child, .qcard-box), .composer')].map((e) => e.getBoundingClientRect()).filter((r) => r.y > 60 && r.height > 0).map((r) => [r.x + r.width / 2, r.y]));
    const drawn = [];
    for (const [x, y] of tops) drawn.push(Math.round(y) - 4 + starts(column(await shot(x, Math.round(y) - 4, 1, 10), 0)));
    set('where the messages and the message box stand', drawn);
    const field = await box('.composer');
    if (field) {
      set('message box shadow', Math.min(...column(await shot(400, field[1] + field[3], 1, 7), 0).slice(1)));
    }
    const card = await box('.computer .thumb');
    if (card) { const img = await shot(card[0], card[1], Math.round(card[2]), Math.round(card[3])); set("picture of the bot's computer, two corners", [light(img.at(5, 5)), light(img.at(img.width - 6, img.height - 6))]); }
    const rail = await box('.rail');
    if (rail) set('line beside the bot list', between(across(await shot(rail[0] + rail[2] - 5, 400, 9, 1), 0)));
    // An edge, and the darkest of the shadow just under it, halfway along where nothing else is.
    const edge = async (b, x) => { const c = column(await shot(x, b[1] + b[3] - 4, 1, 14), 0); return [Math.max(...c.slice(0, 5)), Math.min(...c.slice(4))]; };
    const pill = await box('.bot-pill');
    if (pill) { const [e, s] = await edge(pill, pill[0] + pill[2] / 2); set('name pill edge', e); set('name pill shadow', s); }
    const tile = await box('.rail-list .rail-tile');
    if (tile) {
      await move(...mid(tile));
      const over = await comes('.preview');
      set('bot upright in the list', extent(await shot(tile[0] + 4, tile[1] + 4, 46, 46), 90));
      if (over) { const [e, s] = await edge(over, over[0] + 25); set('preview card edge', e); set('preview card shadow', s); }
      await away();
    }
    const face = await box('.who-face');
    if (face) { await move(...mid(face), 700); const img = await shot(face[0] + 12, face[1] + 14, 40, 36); set('eyes behind the pencil', Math.min(...Array.from({ length: img.height }, (_, y) => Math.min(...across(img, y))))); await away(); }
    const mic = await box('button[aria-label="Start voice input"]');
    if (mic) { await move(...mid(mic), 100); set('microphone foot', foot(await shot(mic[0] + 5, mic[1] + 5, 18, 18))); set('message box edge under the pointer', Math.max(...column(await shot(400, field[1] - 2, 1, 6), 0).slice(0, 5))); await away(); }
    // The ink of a message's two buttons, by their style: the dots are too small to read a full ink from.
    const own = await box('.bubble[data-role=user]', true);
    if (own) {
      await move(...mid(own), 200);
      const at = await ev(() => { const b = [...document.querySelectorAll('.bubble[data-role=user]')].at(-1).closest('.turn').querySelector('[data-act=reply]')?.getBoundingClientRect(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; });
      const ink = () => ev(([x, y]) => (getComputedStyle(document.elementFromPoint(x, y)?.closest('button') ?? document.body).color.match(/[\d.]+/g) ?? []).map(Number), at);
      if (at) { const drawn = ([r, , , a = 1], ground) => Math.round(r * a + ground * (1 - a)), rest = drawn(await ink(), 18); await move(...at, 200); set('Reply on your own message', [rest, drawn(await ink(), 27)]); }
      await away();
    }
    const words = await ev(() => { const e = document.querySelector('.composer [role=textbox]'); const c = e && [getComputedStyle(e, '::before'), getComputedStyle(e, '::after')].find((s) => /Message/.test(s.content)); return (c?.color ?? '').match(/[\d.]+/g)?.map(Number) ?? null; });
    if (words) set('grey words in the message box', Math.round(words[0] * (words[3] ?? 1) + 31 * (1 - (words[3] ?? 1))));
    // Scrolled 38 up, as in the oracle's pictures: the button that goes back down.
    await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop -= 38; }); 
    const jump = await comes('.jump-latest');
    if (jump && field) {
      set('Jump to latest above the message box', Math.round(field[1]) - Math.round(jump[1] + jump[3]));
      set('Jump to latest edge', Math.max(...column(await shot(jump[0] + jump[2] / 2, jump[1] + jump[3] - 3, 1, 4), 0)));
    }
    await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop = t.scrollHeight; }); await still();
    // The conversation at its end, the panel closed and open again: pt left under what is shown.
    const below = () => ev(() => { const t = document.querySelector('.transcript'); return Math.round(t.scrollHeight - t.clientHeight - t.scrollTop); });
    const close = await box('aside.details button[aria-label="Close"]');
    if (close) {
      await click(...mid(close)); await away(); await still();
      const closed = await below(), name = await box('.bot-pill');
      await click(...mid(name)); await away(); await still();
      set('conversation at its end, panel closed and open', [closed, await below()]);
    }
    const voice = await box('button[data-picker="voice-picker"]');
    if (voice) {
      await click(...mid(voice));
      const chosen = await comes('.voice-card[aria-checked=true]');
      if (chosen) set('chosen voice edge', Math.max(...across(await shot(chosen[0] - 2, chosen[1] + chosen[3] / 2, 6, 1), 0)));
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await still(100);
    }
    await ev(() => document.activeElement?.blur()); await away();
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
  return ours;
}
