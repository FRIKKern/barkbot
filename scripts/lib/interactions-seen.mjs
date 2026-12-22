// What only an eye had found (22 December 2026), held to the same pictures of the oracle 1.11.1 that showed it: edges,
// shadows, a line, a size, a place to the pixel, and where the conversation stands when the panel has closed and opened.
// The numbers are in fixtures/oracle-1.11.1/interactions.json, `seen`. Ours is read the way they were: from a picture at
// 1042 x 760 and 1x, the test conversation's own words on screen, so a hairline is as thin and a shadow as deep.
// LOOKS holds one reading for each, of the whole window's picture and where the thing stands in it. A reading passes on
// the oracle's own picture and fails on one where the thing is painted over (interactions.test.mjs, on made-up pictures).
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
  'seen Reply on your own message': '6800 of light under the pointer: it lights up, the real one does not',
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

/** A colour as a grey; NaN when it is none, and NaN is alike to nothing. */
const light = (c) => (Math.max(...c) - Math.min(...c) <= 6 ? Math.max(...c) : NaN);
/** A picture's column or row as greys. */
export const column = (img, x) => Array.from({ length: img.height }, (_, y) => light(img.at(x, y)));
export const across = (img, y) => Array.from({ length: img.width }, (_, x) => light(img.at(x, y)));
/** An upright line between two grounds: its grey and its width, or [0, 0] with none. */
export function between(row) {
  const ground = Math.max(row[0], row.at(-1)), lit = row.filter((v) => v > ground + 3);
  return lit.length ? [Math.max(...lit), lit.length] : [0, 0];
}
/** A piece of a picture. */
export const crop = (img, x, y, width, height) => ({ width, height, at: (i, k) => img.at(Math.round(x) + i, Math.round(y) + k) });
/** The first pixel of a column of any colour that is not the ground it starts on; NaN when it is all ground. */
export function starts(img) {
  const at = Array.from({ length: img.height }, (_, y) => Math.max(...img.at(0, y))), n = at.findIndex((v) => Math.abs(v - at[0]) > 6);
  return n < 0 ? NaN : n;
}
/** The greys of a picture: [the most common, the lightest]. */
export function ink(img) {
  const all = Array.from({ length: img.width * img.height }, (_, i) => light(img.at(i % img.width, Math.floor(i / img.width)))), n = new Map();
  for (const v of all) n.set(v, (n.get(v) ?? 0) + 1);
  return [[...n].sort((a, b) => b[1] - a[1])[0][0], Math.max(...all)];
}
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

/** What is drawn on a ground: [the ground, all the light above it added up]. For a thin line: its brightest pixel goes up
 *  and down with where the line falls between two pixels, the sum of its light does not. */
export function glow(img) {
  const [ground] = ink(img);
  return [ground, Array.from({ length: img.width * img.height }, (_, i) => Math.max(0, light(img.at(i % img.width, Math.floor(i / img.width))) - ground)).reduce((a, b) => a + b, 0)];
}
// An edge, and the darkest of the shadow just under it, halfway along where nothing else is.
const under = (img, b, x) => { const c = column(crop(img, x, b[1] + b[3] - 4, 1, 14), 0); return [Math.max(...c.slice(0, 5)), Math.min(...c.slice(4))]; };
/** What is read: from the whole window's picture and the box [x, y, width, height] of the thing in it. */
export const LOOKS = {
  // By `points`, [across, top] each: read as drawn. A box at half a pixel is drawn from the one above, and the eye compares that.
  'where the messages and the message box stand': (img, points) => points.map(([x, y]) => Math.round(y) - 3 + starts(crop(img, x, Math.round(y) - 3, 1, 9))),
  'line beside the bot list': (img, b) => between(across(crop(img, b[0] + b[2] - 5, 400, 9, 1), 0)),
  "picture of the bot's computer, two corners": (img, b) => [light(crop(img, ...b).at(5, 5)), light(crop(img, ...b).at(Math.round(b[2]) - 6, Math.round(b[3]) - 6))],
  'name pill edge': (img, b) => under(img, b, b[0] + b[2] / 2)[0],
  'name pill shadow': (img, b) => under(img, b, b[0] + b[2] / 2)[1],
  'preview card edge': (img, b) => under(img, b, b[0] + 25)[0],
  'preview card shadow': (img, b) => under(img, b, b[0] + 25)[1],
  'bot upright in the list': (img, b) => extent(crop(img, b[0] + 4, b[1] + 4, 46, 46), 90),
  // Well inside the face, where the panel's own ground cannot be taken for an eye: [the darkened face, the eyes' ink, the
  // pencil's, how many eyes: upright runs of columns with 6 pixels or more of it].
  'eyes behind the pencil': (img, b) => {
    const c = crop(img, b[0] + 12, b[1] + 14, 40, 36), [face, pencil] = ink(c), dark = Math.min(...Array.from({ length: c.height }, (_, y) => Math.min(...across(c, y))));
    const eye = Array.from({ length: c.width }, (_, x) => dark < face - 6 && column(c, x).filter((v) => v <= dark + 3).length >= 6);
    return [face, dark, pencil, eye.filter((v, x) => v && !eye[x - 1]).length];
  },
  'microphone foot': (img, b) => foot(crop(img, b[0] + 5, b[1] + 5, 18, 18)),
  'message box edge under the pointer': (img, b) => Math.max(...column(crop(img, 400, b[1] - 2, 1, 5), 0)),
  // The darkest just under it, and the page 7 below, where it is gone.
  'message box shadow': (img, b) => { const c = column(crop(img, 400, b[1] + b[3], 1, 8), 0); return [Math.min(...c), c.at(-1)]; },
  // [its ground, its ink]
  'grey words in the message box': (img, b) => ink(crop(img, b[0] + 40, b[1] + 8, 160, b[3] - 16)),
  // [its ground, its icon's light]
  'Reply on your own message': (img, b) => glow(crop(img, ...b)),
  // From its lower edge as drawn to the message box's: the rows of page between them, NaN without the two.
  'Jump to latest above the message box': (img, b, field) => {
    const y0 = Math.round(b[1] + b[3]) - 5, c = column(crop(img, b[0] + b[2] / 2, y0, 1, Math.round(field[1]) + 3 - y0), 0);
    const edge = c.findIndex((v, i) => i > 0 && v > c[i - 1] + 3 && v > c[i + 1] + 8), box = c.findIndex((v, i) => edge > 0 && i > edge + 2 && v > c[i - 1] + 6);
    return box < 0 ? NaN : box - edge - 1;
  },
  // [its edge, its ground just inside]
  'Jump to latest edge': (img, b) => { const c = column(crop(img, b[0] + b[2] / 2, b[1] + b[3] - 5, 1, 7), 0), e = c.indexOf(Math.max(...c)); return [c[e], c[e - 2] ?? NaN]; },
  'chosen voice edge': (img, b) => Math.max(...across(crop(img, b[0] - 2, b[1] + b[3] / 2, 6, 1), 0)),
};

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
  // The whole window's picture. Never a piece of it by `clip`: a clipped screenshot is drawn anew from the piece's own
  // corner, and a hairline at half a pixel comes out another grey than on the screen (41, where the window has 52).
  const shot = async () => decode((await page.send('Page.captureScreenshot', { format: 'png' })).data);
  const look = async (what, ...at) => set(what, LOOKS[what](await shot(), ...at));
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: 1, mobile: false });
  try {
    await liveMessages({ ev, wait }, 0); // as many messages as the oracle's pictures hold: the scroll ends on the same pixel
    await ev(() => document.activeElement?.blur()); await away();
    // The tops of the last eight, from the first line of the oracle's picture down, and the message box.
    await look('where the messages and the message box stand', await ev(() => [...document.querySelectorAll('.transcript :is(.bubble, .picture-tiles .tile:first-child, .qcard-box), .composer')].map((e) => e.getBoundingClientRect()).filter((r) => r.y > 60 && r.height > 0).map((r) => [r.x + r.width / 2, r.y])));
    const field = await box('.composer');
    if (field) { await look('message box shadow', field); await look('grey words in the message box', field); }
    const card = await box('.computer .thumb');
    if (card) await look("picture of the bot's computer, two corners", card);
    const rail = await box('.rail');
    if (rail) await look('line beside the bot list', rail);
    const pill = await box('.bot-pill');
    if (pill) { await look('name pill edge', pill); await look('name pill shadow', pill); }
    const tile = await box('.rail-list .rail-tile');
    if (tile) {
      await move(...mid(tile));
      const over = await comes('.preview');
      await look('bot upright in the list', tile);
      if (over) { await look('preview card edge', over); await look('preview card shadow', over); }
      await away();
    }
    const face = await box('.who-face');
    if (face) { await move(...mid(face), 700); await look('eyes behind the pencil', face); await away(); }
    const mic = await box('button[aria-label="Start voice input"]');
    if (mic) { await move(...mid(mic), 100); await look('microphone foot', mic); if (field) await look('message box edge under the pointer', field); await away(); }
    // Reply, beside your last message under the pointer and then under it itself: its ground and its icon's light each time.
    const own = await box('.bubble[data-role=user]', true);
    if (own) {
      await move(...mid(own), 200);
      const at = await ev(() => { const b = [...document.querySelectorAll('.bubble[data-role=user]')].at(-1).closest('.turn').querySelector('[data-act=reply]')?.getBoundingClientRect(); return b?.width ? [b.x, b.y, b.width, b.height] : null; });
      if (at) { const rest = LOOKS['Reply on your own message'](await shot(), at); await move(...mid(at), 200); set('Reply on your own message', [...rest, ...LOOKS['Reply on your own message'](await shot(), at)]); }
      await away();
    }
    // Scrolled 38 up, as in the oracle's pictures: the button that goes back down. The pointer is far from where it comes.
    await move(880, 640); await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop -= 38; });
    const jump = await comes('.jump-latest');
    if (jump && field) { await look('Jump to latest above the message box', jump, field); await look('Jump to latest edge', jump); }
    await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop = t.scrollHeight; }); await still();
    // The conversation at its end, the panel closed and open again: pt left under what is shown, NaN if the panel is not as told.
    const below = async (panel) => (await ev((want) => { const t = document.querySelector('.transcript'); return document.querySelector('.app').dataset.panel === want && (document.querySelector('aside.details').getBoundingClientRect().width > 1) === (want === 'open') ? Math.round(t.scrollHeight - t.clientHeight - t.scrollTop) : null; }, panel)) ?? NaN;
    const close = await box('aside.details button[aria-label="Close"]');
    if (close) {
      await click(...mid(close)); await away(); await still();
      const closed = await below('closed'), name = await box('.bot-pill');
      await click(...mid(name)); await away(); await still();
      set('conversation at its end, panel closed and open', [closed, await below('open')]);
    }
    const voice = await box('button[data-picker="voice-picker"]');
    if (voice) {
      await click(...mid(voice));
      const chosen = await comes('.voice-card[aria-checked=true]');
      if (chosen) await look('chosen voice edge', chosen);
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await still(100);
    }
    await ev(() => document.activeElement?.blur()); await away();
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
  return ours;
}
