// The interaction table, its list of gaps and what reads ours (scripts/lib/interactions.mjs), with no browser: the
// recordings read into rows, the verdict on them, and the driver on a made-up page with a clock of its own, where
// each way a page once passed without being the oracle's is played: it must come out as a difference.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import * as lib from './lib/interactions.mjs';
import { collect } from './oracle/collect.mjs';
import { brightest, decode, differ, ground, line } from './lib/pixels.mjs';

const { KNOWN, drive, holds, judge, recorded, sameTip } = lib;
const rows = recorded();
const row = (id) => rows.find((r) => r.id === id);

// An RGB PNG of w x h from at(x, y) -> [r, g, b], its lines through all five PNG filters in turn. (No checksums.)
function png(w, h, at) {
  const chunk = (type, data) => { const n = Buffer.alloc(4); n.writeUInt32BE(data.length); return Buffer.concat([n, Buffer.from(type), data, Buffer.alloc(4)]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const px = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => at(x, y)).flat());
  const out = [];
  px.forEach((l, y) => {
    out.push(y % 5);
    l.forEach((v, x) => {
      const a = l[x - 3] ?? 0, b = px[y - 1]?.[x] ?? 0, c = (x >= 3 && px[y - 1]?.[x - 3]) || 0, p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      out.push((v - [0, a, b, (a + b) >> 1, paeth][y % 5]) & 255);
    });
  });
  return Buffer.concat([Buffer.alloc(8), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(out))), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}

/** A page of one button, for drive(): `elements(over, held, since)` is what collect() reads, `picture(over)` what a
 *  screenshot shows at (x, y), `answers` what any other question in the page gets, by a word in its source. */
function madeUp({ box, elements, picture = () => () => [18, 18, 18], hintAt = Infinity, answers = {} }) {
  let t = 0, at = [0, 0], landed = 0, held = false;
  const over = () => at[0] >= box[0] && at[0] <= box[0] + box[2] && at[1] >= box[1] && at[1] <= box[1] + box[3];
  const hint = () => over() && t - landed >= hintAt;
  const page = { send: async (method, p) => {
    if (method === 'Page.captureScreenshot') return { data: png(p.clip.width, p.clip.height, picture(over(), held)) };
    if (p.type === 'mouseMoved') { at = [p.x, p.y]; landed = t; }
    if (p.type === 'mousePressed') held = true;
    if (p.type === 'mouseReleased') held = false;
    return {};
  } };
  const ev = async (f) => {
    const src = String(f);
    t += /requestAnimationFrame/.test(src) ? 32 : 4;
    if (f === collect) return { viewport: [1040, 760, 1], page: 'rgb(18, 18, 18)', elements: elements(over(), held, hint()) };
    for (const [word, answer] of Object.entries(answers)) if (src.includes(word)) return answer(over());
    if (/__tip/.test(src) && !/addEventListener/.test(src)) { const ms = hint() ? hintAt : null; return /since/.test(src) ? { ms, since: t - landed } : ms; }
    if (/length >= 2/.test(src)) return true;
    return undefined;
  };
  return { page, ev, wait: async (ms) => { t += ms; } };
}
const button = (label, box, style = {}) => ({ i: 0, tag: 'button', label, box, style: { color: 'rgb(245, 245, 245)', 'background-color': 'rgb(31, 31, 31)', ...style } });
const said = async (id, made) => (await drive([row(id)], madeUp(made))).get(id);

test('every listed gap names a recorded row, and each row is named once', () => {
  assert.ok(rows.length > 0);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  for (const id of Object.keys(KNOWN)) assert.ok(row(id), id);
});

test('Share lights up on the oracle: a Share that does not is a difference, one that does is not', () => {
  const share = row('ground Share');
  assert.equal(holds(share, { rest: [31, 31, 31], hover: [31, 31, 31] }), false);
  assert.equal(holds(share, { rest: [31, 31, 31], hover: [44, 44, 44] }), true);
  assert.equal(holds(share, undefined), false); // not on the page is no match
});

test('a new difference fails, a listed one does not, and a listed one that matches again does', () => {
  const share = [row('ground Share')], off = new Map([['ground Share', { rest: [31, 31, 31], hover: [31, 31, 31] }]]), on = new Map([['ground Share', { rest: [31, 31, 31], hover: [43, 43, 43] }]]);
  const gap = { 'ground Share': 'no hover look' };
  assert.match(judge(share, off, {}).join(), /ours differs/);
  assert.deepEqual(judge(share, off, gap), []);
  assert.match(judge(share, on, gap).join(), /take it off the list/);
  assert.deepEqual(judge(share, on, {}), []);
});

test('an empty table fails, and so does a gap nothing is recorded for', () => {
  assert.match(judge([], new Map(), {}).join(), /empty/);
  assert.match(judge([row('press Close')], new Map([['press Close', 'nothing changes']]), { 'press Clsoe': '' }).join(), /nothing by that name/);
});

test('a row that was never read is red, also when it is listed as a gap', () => {
  assert.match(judge([row('lights Hide')], new Map(), { 'lights Hide': 'no hover look' }).join(), /was not read/);
  assert.deepEqual(judge([row('ring Share')], new Map([['ring Share', null]]), { 'ring Share': '' }), []); // read, and there is none
});

test('Voice is one row: the panel has no Language row to read, and one that came back is red', async () => {
  assert.equal(row('hover Language'), undefined);
  assert.equal(row('tip Language'), undefined);
  const box = [908, 515, 99, 24];
  assert.equal(holds(row('gone Language'), await said('gone Language', { box, elements: () => [{ ...button('Language', box), tag: 'button' }] })), false);
  assert.equal(holds(row('gone Language'), await said('gone Language', { box, elements: () => [] })), true);
});

test('react is left out on purpose and listed alone: reply and more are still held, in place and lit', () => {
  const acts = row('actions bot message'), lit = [[[18, 18, 18], [27, 27, 27]], [[18, 18, 18], [27, 27, 27]]], ours = { away: 0, centres: [18, 44], below: [0, 0], sizes: [24, 24, 24, 24], lit };
  assert.equal(Object.hasOwn(KNOWN, 'actions bot message'), false);
  assert.equal(holds(acts, ours), true);
  assert.equal(holds(acts, { ...ours, centres: [18, 50] }), false);
  assert.equal(holds(acts, { ...ours, lit: [lit[0], [lit[0][0], lit[0][0]]] }), false);
  assert.match(judge([row('react bot message')], new Map([['react bot message', true]])).join(), /take it off the list/);
});

test('1: voice chat is 219 and voice input 48 under the pointer: the commonest colour inside, not one in a shadow', () => {
  assert.equal(holds(row('ground Start voice chat'), { rest: [245, 245, 245], hover: [219, 219, 219] }), true);
  assert.equal(holds(row('ground Start voice chat'), { rest: [245, 245, 245], hover: [213, 213, 213] }), false);
  assert.equal(holds(row('ground Start voice input'), { rest: [39, 39, 39], hover: [48, 48, 48] }), true);
  assert.equal(Object.hasOwn(KNOWN, 'ground Start voice chat'), false);
});

test('2: a hint on Share that comes 300 ms after the pointer is seen, where the oracle has none', async () => {
  const box = [600, 12, 72, 36], elements = (over, held, hint) => [button('Share', box), ...(hint ? [{ i: 1, tag: 'div', role: 'tooltip', text: 'Save', box: [600, 56, 60, 24], style: { color: 'rgb(245, 245, 245)', 'background-color': 'rgb(31, 31, 31)' } }] : [])];
  assert.equal(holds(row('tip Share'), await said('tip Share', { box, elements, hintAt: 300 })), false);
  assert.equal(holds(row('tip Share'), await said('tip Share', { box, elements })), true); // control: none at all
});

test('3: Voice at 40 under the pointer is not the oracle\'s 43', () => {
  assert.equal(holds(row('ground Voice'), { rest: [31, 31, 31], hover: [40, 40, 40] }), false);
  assert.equal(holds(row('ground Voice'), { rest: [31, 31, 31], hover: [44, 44, 44] }), true);
});

test('4: Hide with a grey ground under its white word is a difference, and so is a word that stays grey', () => {
  const hide = row('lights Hide'), word = [[167, 167, 167], [245, 245, 245]], none = [[18, 18, 18], [18, 18, 18]];
  assert.equal(holds(hide, { lights: true, word, ground: [[18, 18, 18], [31, 31, 31]] }), false);
  assert.equal(holds(hide, { lights: true, word: [word[0], word[0]], ground: none }), false);
  assert.equal(holds(hide, { lights: true, word, ground: none }), true);
});

test('4: a red panel edge is a difference, a grey 68 one is not', async () => {
  const box = [720, 0, 8, 760], elements = () => [];
  const edge = (r, g, b) => ({ box, elements, picture: (over) => (x) => (x !== 1 ? [18, 18, 18] : over ? [r, g, b] : [31, 31, 31]),
    answers: { getBoundingClientRect: (over) => ({ at: [724, 380], box, buttons: [], look: over ? 'lit' : 'not', line: over ? `rgb(${r}, ${g}, ${b})` : 'rgba(0, 0, 0, 0)' }) } });
  assert.equal(holds(row('lights Panel edge'), await said('lights Panel edge', edge(68, 0, 0))), false);
  assert.equal(holds(row('lights Panel edge'), await said('lights Panel edge', edge(68, 68, 68))), true);
});

test('4: a picture tile must get brighter and show its own two buttons, and only under the pointer', () => {
  const tile = row('lights Picture tile'), lit = [[220, 30, 30], [229, 31, 31]], buttons = [[21, 28], [46, 28]];
  assert.equal(holds(tile, { lights: true, ground: lit, away: 0, buttons }), true);
  assert.equal(holds(tile, { lights: true, ground: lit, away: 0, buttons: [] }), false);
  assert.equal(holds(tile, { lights: true, ground: lit, away: 2, buttons }), false);
  assert.equal(holds(tile, { lights: true, ground: [lit[0], lit[0]], away: 0, buttons }), false);
});

test('5: a scale while Close is held down is a change, by its box and by its picture', async () => {
  const box = [992, 12, 36, 36], small = [993, 13, 34, 34];
  assert.notEqual(await said('press Close', { box, elements: (over, held) => [button('Close', held ? small : box)] }), 'nothing changes');
  // A filter or a shift the box does not show is still drawn.
  assert.notEqual(await said('press Close', { box, elements: () => [button('Close', box)], picture: (over, held) => () => (held ? [60, 60, 60] : [31, 31, 31]) }), 'nothing changes');
  assert.equal(await said('press Close', { box, elements: () => [button('Close', box)] }), 'nothing changes'); // control
});

test('6: a message\'s actions that are always on screen are a difference, right place or not', async () => {
  const box = [380, 78, 328, 36], right = { at: [544, 96], centres: [-44, -18], below: [0, 0], sizes: [24, 24, 24, 24], places: [[336, 96], [362, 96]] };
  const actions = (away) => ({ box, elements: () => [], picture: (over) => () => (over ? [18, 18, 18] : [27, 27, 27]), answers: { centres: (over) => (over || away ? { ...right, any: 2 } : { at: right.at, any: 0, centres: [], below: [], sizes: [], places: [] }), 'b.x + b.width / 2, b.y + b.height / 2]': () => right.at } });
  assert.equal(holds(row('actions own message'), await said('actions own message', actions(true))), false);
  assert.equal(holds(row('actions own message'), await said('actions own message', actions(false))), true); // control
});

test('a see-through ring, one that is always there and one that is not drawn are no keyboard\'s ring', () => {
  const ring = row('ring Share'), ours = { colour: [24, 132, 252, 1], width: 2, before: false, drawn: 1 };
  assert.equal(holds(ring, ours), true);
  for (const off of [{ colour: [24, 132, 252, 0.2] }, { before: true }, { drawn: 0 }, { drawn: 0.5 }, { width: 1 }]) assert.equal(holds(ring, { ...ours, ...off }), false);
});

test('a ring is drawn all the way round: a smoothed one on a 28 pt circle is, at 1x and 2x, a half one is not', () => {
  const circle = (s, half) => decode(png(38 * s, 38 * s, (x, y) => {
    const d = Math.hypot((x + 0.5) / s - 19, (y + 0.5) / s - 19), on = Math.max(0, Math.min(1, (d - 15) * s + 0.5, (17 - d) * s + 0.5));
    return half && x < 19 * s ? [14, 14, 14] : [24, 132, 252].map((v) => Math.round(14 + (v - 14) * on));
  }));
  for (const s of [1, 2]) assert.deepEqual([lib.drawnRing(circle(s), [24, 132, 252], s), lib.drawnRing(circle(s, true), [24, 132, 252], s) < 0.7], [1, true]);
});

test('an opening is "no motion" only when watched from before it came until it stood still; one that never comes is red', () => {
  const still = { looks: ['a'], moves: [], born: true, still: true };
  assert.equal(lib.opening(still), 'no motion');
  assert.equal(lib.opening({ ...still, born: false }), 'not seen'); // it was there before the watching began
  assert.equal(lib.opening({ ...still, still: false }), 'not seen');
  assert.equal(lib.opening({ ...still, looks: [], born: false, still: false }), 'not seen'); // it never opened
  assert.deepEqual(lib.opening({ ...still, moves: ['opacity'] }), { looks: 1, moves: ['opacity'] });
  assert.deepEqual(lib.opening({ ...still, looks: ['a', 'b'] }), { looks: 2, moves: [] });
});

// The watcher itself, on a made-up page: frames every `frame` ms, the menu in the page `opens` ms after the watching
// began (the press on a slow Mac), its box by `at(ms since it came)`.
function watched({ opens, frame = 16, at = () => 0, moves = () => {}, limit = 10000 }) {
  let t = 0, up = false, queue = [], births = [];
  const heard = {}, el = { getBoundingClientRect: () => ({ x: at(t - opens), y: 0, width: 200, height: 78 }), closest: () => ({ getAnimations: () => [] }) };
  class Element { animate() { return { effect: { getTiming: () => ({ iterations: 1 }) } }; } }
  const page = { performance: { now: () => t }, window: {}, Element, getComputedStyle: () => ({ opacity: '1', transform: 'none', filter: 'none' }), requestAnimationFrame: (f) => queue.push(f),
    MutationObserver: class { constructor(f) { this.f = f; } observe() { births.push(this.f); } disconnect() { births = []; } },
    document: { body: {}, querySelector: () => (up ? el : null), addEventListener: (k, f) => { heard[k] = f; }, removeEventListener: (k) => { delete heard[k]; } } };
  new Function(...Object.keys(page), `(${lib.watchOpening})(${limit})`)(...Object.values(page));
  for (let n = 0; n < 5000 && !page.window.__opens.over; n++) {
    t += frame;
    if (!up && t >= opens) { up = true; births.forEach((f) => f()); moves(heard, new Element()); }
    queue.splice(0).forEach((f) => f());
  }
  return lib.opening(page.window.__opens);
}

test('the watcher waits for a slow press and slow frames, and sees motion and nothing at all for what they are', () => {
  // On gate-a, run 51111842903, the press took longer than the 380 ms the watching lasted: "not seen".
  for (const opens of [20, 390, 1500, 8000]) for (const frame of [16, 120, 400]) assert.equal(watched({ opens, frame }), 'no motion', `opened after ${opens} ms, a frame every ${frame}`);
  assert.equal(watched({ opens: Infinity }), 'not seen');
  assert.deepEqual(watched({ opens: 390, at: (ms) => Math.max(0, 12 - ms / 10) }).moves, []);
  assert.ok(watched({ opens: 390, at: (ms) => Math.max(0, 12 - ms / 10) }).looks > 1); // slides in, frame by frame
  const target = { closest: () => true, getAnimations: () => [] };
  assert.deepEqual(watched({ opens: 390, frame: 400, moves: (heard) => heard.transitionrun({ target, propertyName: 'opacity' }) }), { looks: 1, moves: ['opacity'] }); // over before the first slow frame
  assert.deepEqual(watched({ opens: 390, frame: 400, moves: (heard, e) => e.animate() }), { looks: 1, moves: ['animate'] });
  assert.equal(watched({ opens: 20, at: (ms) => ms }).looks > 1, true); // never comes to rest
});

test('a hint waits about 300 ms: at once is a difference, and so is a second', () => {
  for (const [ms, ok] of [[16, false], [null, false], [300, true], [420, true], [900, false], [[0, 16], false], [[290, 306], true], [[290, 900], true], [[884, 900], false]]) assert.equal(holds(row('tip after New Bot'), ms), ok, String(ms));
});

test('pixels: a screenshot is read through every PNG filter, and its ground, ink, line and changes are found', () => {
  const at = (x, y) => [(x * 37 + y * 11) & 255, (x * y) & 255, (x + y * 53) & 255], img = decode(png(9, 11, at));
  for (let y = 0; y < 11; y++) for (let x = 0; x < 9; x++) assert.deepEqual(img.at(x, y), at(x, y));
  const word = decode(png(10, 5, (x, y) => (x === 4 && y === 2 ? [245, 245, 245] : x === 5 ? [90, 90, 90] : [18, 18, 18])));
  assert.deepEqual([ground(word), brightest(word), line(word)], [[18, 18, 18], [245, 245, 245], { colour: [90, 90, 90], columns: 1 }]);
  assert.equal(differ(img, img), 0);
  assert.equal(differ(word, decode(png(10, 5, () => [18, 18, 18]))), 6);
});

test('a tooltip the oracle does not show is a difference', () => {
  assert.equal(sameTip(null, { words: 'Save', box: [0, 0, 1, 1] }), false);
  assert.equal(sameTip(null, null), true);
});
