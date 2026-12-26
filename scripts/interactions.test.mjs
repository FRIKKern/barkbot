// The interaction table, its list of gaps and what reads ours (scripts/lib/interactions.mjs), with no browser: the
// recordings read into rows, the verdict on them, and the driver on a made-up page with a clock of its own, where
// each way a page once passed without being the oracle's is played: it must come out as a difference.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import * as lib from './lib/interactions.mjs';
import { collect } from './oracle/collect.mjs';
import { brightest, decode, differ, ground, line } from './lib/pixels.mjs';
import { LOOKS, SEEN_GAPS, across, between, extent, foot, sameSeen, seenRows } from './lib/interactions-seen.mjs';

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
    if (/__watch\.seen/.test(src)) return { seen: hint() ? hintAt : null, since: t - landed };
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
  for (const id of Object.keys(lib.GAPS)) assert.ok(row(id), id);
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

test('5: New Bot\'s hint stays while the button is held down: one that goes is a change, with the same picture', async () => {
  const box = [30, 624, 28, 28], hint = { i: 1, tag: 'div', role: 'tooltip', text: 'New Bot', box: [16, 592, 56, 24], style: { color: 'rgb(245, 245, 245)', 'background-color': 'rgb(31, 31, 31)' } };
  const press = (kept) => said('press New Bot', { box, hintAt: 300, elements: (over, held, shown) => [button('New Bot', box), ...(shown && (kept || !held) ? [hint] : [])] });
  assert.deepEqual((await press(false)).hint, ['New Bot', null]);
  assert.equal(await press(true), 'nothing changes'); // control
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

// The watcher itself, on a made-up page: the page gets the press `press` ms after the watching began (a slow Mac's calls
// to the browser), draws a frame every `frame` ms, and what it opens is `state(ms since the press)`: null when it is
// not there, else its left edge. `changes`: when the page itself changes, in ms since the press.
function watched({ press = 20, frame = 16, state = () => 0, changes = [0], moves = () => {}, rest = true }) {
  let t = 0, queue = [], observers = [], n = 0;
  const heard = [], now = () => state(t - press);
  const el = { getBoundingClientRect: () => ({ x: now(), y: 0, width: 200, height: 78 }), closest: () => ({ getAnimations: () => [] }), checkVisibility: () => true };
  class Element { closest() { return true; } animate() { return { effect: { getTiming: () => ({ iterations: 1 }) } }; } }
  const { animate } = Element.prototype, page = { performance: { now: () => t }, window: {}, Element, getComputedStyle: () => ({ opacity: '1', transform: 'none', filter: 'none' }), requestAnimationFrame: (f) => queue.push(f),
    MutationObserver: class { constructor(f) { this.f = f; } observe() { observers.push(this.f); } disconnect() { observers = observers.filter((f) => f !== this.f); } },
    document: { querySelectorAll: () => (t >= press && now() !== null ? [el] : []), addEventListener: (k, f, o) => heard.push({ k, f, o }) } };
  new Function(...Object.keys(page), `(${lib.watch})(['it', ['click'], ${rest}])`)(...Object.values(page));
  const fire = (k, e) => heard.filter((h) => h.k === k && !h.o.signal.aborted).forEach((h) => h.f(e));
  const todo = [...changes].sort((a, b) => a - b), w = page.window.__watch;
  for (let next = frame; n < 20000 && !w.over; n++) {
    const change = todo.length ? press + todo[0] : Infinity;
    if (t < press && press <= Math.min(next, change)) { t = press; fire('click'); }
    else if (change <= next && t >= press) { t = change; todo.shift(); observers.forEach((f) => f()); if (now() !== null) moves(fire, new Element()); }
    else { t = next; next += frame; queue.splice(0).forEach((f) => f()); }
  }
  assert.ok(w.over && !observers.length && heard.every((h) => h.o.signal.aborted) && Element.prototype.animate === animate, 'it is over and nothing of it is left in the page');
  return w;
}
const opened = (of) => lib.opening(watched(of));

test('an opening is measured from the press the page got: slow calls and slow frames cost nothing', () => {
  // On gate-a, run 51111842903, the press took longer than the 380 ms the watching lasted: "not seen".
  for (const press of [20, 390, 1500, 8000]) for (const frame of [16, 120, 400]) assert.equal(opened({ press, frame }), 'no motion', `the press after ${press} ms, a frame every ${frame}`);
  assert.equal(opened({ state: () => null }), 'not seen'); // it never opens
  assert.equal(opened({ press: Infinity }), 'not seen'); // the press never comes
  assert.equal(lib.opening({ ...watched({}), early: true }), 'not seen'); // it was there before the press
});

test('1: what opens, closes and opens again is red', () => {
  const blink = (ms) => (ms < 0 || (ms >= 16 && ms < 280) ? null : 0);
  assert.deepEqual(opened({ state: blink, changes: [0, 16, 280] }), { looks: 3, moves: [] });
  assert.deepEqual(opened({ state: blink, changes: [0, 16, 280], frame: 400 }), { looks: 3, moves: [] });
});

test('2: a menu that opens 2 s after the press is red, however slow the calls were', () => {
  for (const press of [20, 1500]) assert.equal(opened({ press, state: (ms) => (ms < 2000 ? null : 0), changes: [2000] }), 'opened 2000 ms after the press');
  assert.equal(opened({ state: (ms) => (ms < 340 ? null : 0), changes: [340] }), 'no motion');
});

test('4: motion that is over before the first slow frame is red, whatever moves it', () => {
  const slide = { state: (ms) => Math.max(0, 12 - ms / 10), changes: [0, 40, 80, 120], frame: 400 };
  assert.ok(opened(slide).looks > 1);
  assert.ok(opened({ ...slide, changes: [0] }).looks > 1); // the page changes once, the rest is seen at the next frame
  const target = { closest: () => true, getAnimations: () => [] };
  for (const [event, name] of [['transitionrun', 'propertyName'], ['animationstart', 'animationName']]) assert.deepEqual(opened({ frame: 400, moves: (fire) => fire(event, { target, [name]: 'in' }) }), { looks: 1, moves: ['in'] });
  assert.deepEqual(opened({ frame: 400, moves: (fire, e) => e.animate() }), { looks: 1, moves: ['animate'] });
  assert.ok(opened({ state: (ms) => ms }).looks > 1); // it never comes to rest
});

test('motion that was recorded and that ours does not have is red, too', () => {
  const opens = { id: 'opens Made up', kind: 'opens', control: 'Made up', nth: 0, file: 'made up', real: 'fades in' }, ours = (v) => judge([opens], new Map([[opens.id, v]]), {});
  assert.match(ours('no motion').join(), /opens Made up: ours differs/);
  assert.deepEqual(ours('fades in'), []); // control
  assert.deepEqual(judge([{ ...opens, real: 'no motion' }], new Map([[opens.id, 'no motion']]), {}), []); // control
  const fade = { ...opens, id: 'fade Made up', kind: 'fade', real: [{ property: 'opacity', ms: 150, easing: 'ease' }] };
  for (const none of [[], null]) assert.match(judge([fade], new Map([[fade.id, none]]), {}).join(), /fade Made up: ours differs/);
  assert.deepEqual(judge([fade], new Map([[fade.id, fade.real]]), {}), []); // control
});

test('3: a hint waits about 300 ms: at once and after a second are never a pass, whatever the frames', () => {
  const hint = (ms, frame, press) => watched({ press, frame, rest: false, state: (n) => (n < ms ? null : 0), changes: [ms] }), after = row('tip after New Bot');
  for (const press of [20, 1500]) for (const frame of [16, 120, 400, 900]) {
    assert.equal(holds(after, hint(300, frame, press)), true, `300, a frame every ${frame}`);
    for (const ms of [0, 1000]) assert.equal(holds(after, hint(ms, frame, press)), false, `${ms}, a frame every ${frame}`);
  }
  assert.equal(holds(after, undefined), false);
  // Seen in a frame, not in the change that brought it: from a wide gap nobody can tell.
  for (const [not, seen, say] of [[0, 250, 'too slow to judge'], [0, 1050, 'too slow to judge'], [500, 1050, 'too slow to judge'], [290, 306, 'in time'], [0, 16, 'off'], [984, 1000, 'off']]) assert.equal(lib.timely({ not, seen, exact: false }, [220, 600]), say);
});

test('5: Jump to latest must come soon after the wheel, not only in the end', () => {
  const jump = row('jump Jump to latest'), look = { ground: [[44, 44, 44], [44, 44, 44]], size: 32 }, came = (ms) => watched({ rest: false, state: (n) => (n < ms ? null : 0), changes: [ms] });
  assert.equal(holds(jump, { ...look, came: came(200) }), true);
  assert.equal(holds(jump, { ...look, came: came(2000) }), false);
  assert.equal(holds(jump, look), false);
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

test('what an eye had found: a line, a size and a foot are read from a picture, and a missing one is nothing', () => {
  const strip = (at) => decode(png(9, 1, (x) => { const v = at(x); return [v, v, v]; }));
  assert.deepEqual(between(across(strip((x) => (x === 3 ? 28 : x < 4 ? 14 : 18)), 0)), [28, 1]);
  assert.deepEqual(between(across(strip((x) => (x < 4 ? 14 : 18)), 0)), [0, 0]); // two grounds and no line: ours before it was drawn
  const face = decode(png(46, 46, (x, y) => (x >= 8 && x < 37 && y >= 9 && y < 38 ? [119, 119, 119] : [32, 32, 32])));
  assert.deepEqual(extent(face, 90), [29, 29]);
  const stand = (wide) => decode(png(18, 18, (x, y) => (y < 14 && x > 6 && x < 11 ? [245, 245, 245] : y === 15 && Math.abs(x - 8.5) < wide / 2 ? [146, 146, 146] : [48, 48, 48])));
  assert.deepEqual([foot(stand(2)), foot(stand(4))], [2, 4]);
});

test('each reading passes on a window drawn as recorded, and fails with the thing painted over', () => {
  // A made-up window: rectangles [x, y, width, height, grey or colour], the last one on top. `over` goes on top of them all.
  const drawn = (...rects) => (...over) => ({ width: 1042, height: 760, at: (x, y) => { const r = [...rects, ...over].findLast(([l, t, w, h]) => x >= l && x < l + w && y >= t && y < t + h), c = r?.[4] ?? 18; return Array.isArray(c) ? c : [c, c, c]; } });
  const rounds = (n) => Array.from({ length: n }, (_, i) => i);
  const field = [104, 700, 602, 44], box = [[...field, 53], [105, 701, 600, 42, 31]], shade = rounds(6).map((i) => [104, 744 + i, 602, 1, 13 + i * 0.8]), points = [[171, 72.4], [541, 324.4], [405, 700]];
  const edged = ([x, y, w, h], edge, dark) => [[x, y + h, w, 6, dark], [x, y, w, h, edge], [x + 1, y + 1, w - 2, h - 2, 31]];
  const pill = [353, 10, 100, 40], card = [79, 125, 261, 61], thumb = [949, 377, 64, 40], tile = [17, 129, 54, 54], face = [850, 68, 64, 64], mic = [634, 708, 28, 28], jump = [389, 660, 32, 32], reply = [194, 445, 24, 24], voice = [726, 218, 138, 84];
  const T = { // what: [the window, where the thing is, ...what is painted over it]
    'where the messages and the message box stand': [drawn([104, 72, 134, 36, 31], [226, 200, 480, 121, [220, 30, 30]], [376, 324, 330, 36, 66], ...box), [points], [100, 60, 610, 690, 18]],
    'line beside the bot list': [drawn([0, 0, 88, 760, 14], [87, 0, 1, 760, 28]), [[0, 0, 88, 760]], [87, 0, 1, 760, 14], [80, 0, 12, 760, 28], [87, 0, 1, 760, [28, 0, 0]]],
    "picture of the bot's computer, two corners": [drawn([...thumb, 87], [980, 377, 33, 40, 59]), [thumb], [...thumb, 39]],
    'name pill edge': [drawn(...edged(pill, 42, 13)), [pill], [340, 0, 130, 70, 18]],
    'name pill shadow': [drawn(...edged(pill, 42, 13)), [pill], [340, 50, 130, 20, 18]],
    'preview card edge': [drawn(...edged(card, 53, 11)), [card], [70, 110, 290, 100, 18]],
    'preview card shadow': [drawn(...edged(card, 53, 11)), [card], [70, 186, 290, 20, 18]],
    'bot upright in the list': [drawn([...tile, 32], [29, 141, 29, 29, 119]), [tile], [...tile, 32]],
    'eyes behind the pencil': [drawn([856, 74, 50, 52, 36], [872, 96, 6, 14, 18], [887, 96, 7, 14, 18], [880, 94, 4, 12, 243]), [face],
      [840, 60, 90, 90, 18], [856, 74, 50, 52, 36], [880, 94, 4, 12, 36], [872, 96, 6, 14, 36]], // no face, only a dark face, no pencil, one eye
    'microphone foot': [drawn([...mic, 48], [645, 716, 6, 8, 245], [647, 724, 2, 5, 104]), [mic], [...mic, 48], [645, 728, 6, 1, 104], [648, 728, 1, 1, 48]], // gone, on a foot, on a tip
    'message box edge under the pointer': [drawn([...field, 78], [105, 701, 600, 42, 31]), [field], [104, 696, 602, 50, 31]],
    'message box shadow': [drawn(...box, ...shade), [field], [104, 744, 602, 16, 18], [104, 744, 602, 16, 13]],
    'grey words in the message box': [drawn(...box, [149, 715, 104, 14, 147], [160, 715, 90, 14, 31]), [field], [140, 704, 200, 36, 31], [149, 715, 11, 14, [147, 0, 0]]],
    'Jump to latest above the message box': [drawn([...jump, 68], [390, 661, 30, 30, 44], ...box), [jump, field], [380, 655, 50, 40, 18], [380, 655, 50, 60, 31]],
    'Jump to latest edge': [drawn([...jump, 68], [390, 661, 30, 30, 44], ...box), [jump], [380, 655, 50, 40, 18], [380, 655, 50, 40, 68]],
    'chosen voice edge': [drawn([...voice, 122], [727, 219, 136, 82, 48]), [voice], [720, 214, 150, 92, 31]],
  };
  const rows = seenRows(), of = (what) => rows.find((r) => r.control === what);
  // One more value than its picture gives (Reply is read twice), and one that is no picture (the panel).
  const other = ['Reply on your own message', 'conversation at its end, panel closed and open'];
  assert.deepEqual([...Object.keys(T), ...other].sort(), rows.map((r) => r.control).sort());
  for (const [what, [window, at, ...over]] of Object.entries(T)) {
    const real = what.startsWith('where') ? [72, 324, 700] : of(what).real, same = (img) => sameSeen(real, LOOKS[what](img, ...at), of(what).within);
    assert.equal(same(window()), true, `${what}: ${JSON.stringify(LOOKS[what](window(), ...at))}`);
    for (const rect of over) assert.equal(same(window(rect)), false, `${what}, painted over with ${rect}`);
  }
  // Its icon, a line 1 thick, at any place between two pixels: the brightest pixel changes, the light does not.
  const [, rest, , lit] = of(other[0]).real, line = 34, tone = (sum, ground) => ground + sum / line;
  const act = (ground, ink, at = 0) => { const on = (part) => (Array.isArray(ink) ? ink : [ink, ink, ink]).map((v) => ground + (v - ground) * part); return drawn([...reply, ground], [198, 454, 17, 1, on(1 - at)], [198, 455, 17, 1, on(1)], [198, 456, 17, 1, on(at)])(); };
  const said = (...pics) => sameSeen(of(other[0]).real, pics.flatMap((p) => LOOKS[other[0]](p, reply)), of(other[0]).within), [a, b] = [tone(rest, 18), tone(lit, 27)];
  for (const at of [0, 0.4, 0.5, 1]) assert.equal(said(act(18, a, at), act(27, b, at)), true, `${at} of a pixel down`);
  const old = 27 + (b - 27) * (223 - 27) / (171 - 27), dark = 27 + (b - 27) * (150 - 27) / (171 - 27);
  for (const [x, y] of [[18, 27], [a, old], [a, dark], [[a, 0, 0], [b, 0, 0]]]) assert.equal(said(act(18, x), act(27, y)), false); // unseen, as it lit up before, too dark, red
});

test('what an eye had found is held to the number, and ours to ours where it is kept on purpose', () => {
  const rows = seenRows(), of = (what) => rows.find((r) => r.control === what);
  const end = of('conversation at its end, panel closed and open'), voice = of('chosen voice edge'), stand = of('where the messages and the message box stand');
  assert.equal(holds(end, [23, 0]), false);
  assert.equal(holds(end, [0, 0]), true);
  assert.deepEqual([voice.real, voice.oracle], [122, 68]);
  assert.equal(holds(voice, 68), false); // the oracle's own would be too faint: ours stays
  assert.equal(holds(voice, 122), true);
  assert.equal(holds(stand, stand.real.map((v) => v - 1)), false); // to the pixel
  assert.equal(sameSeen([1, 2], [1], 1), false);
  assert.match(judge([end], new Map([[end.id, [0, 0]]]), { [end.id]: '' }).join(), /take it off the list/);
  for (const id of Object.keys(SEEN_GAPS)) assert.ok(rows.some((r) => r.id === id), id);
});

test('a gap that comes and goes is held between the oracle\'s value and its own, and beyond is red', () => {
  const end = seenRows().find((r) => r.control === 'conversation at its end, panel closed and open');
  const made = { [end.id]: { why: 'a made-up gap, none comes and goes today', upTo: [23, 0] } };
  const said = (v, known = made) => judge([end], new Map([[end.id, v]]), known).join();
  for (const v of [[23, 0], [9, 0], [0, 0]]) assert.equal(said(v), '', JSON.stringify(v));
  for (const v of [[25, 0], [46, 0], [-2, 0], [23, 23], [9, 2], [0, 23], [NaN, 0], [23], null]) assert.match(said(v), /not between/, JSON.stringify(v));
  assert.match(judge([end], new Map(), made).join(), /was not read/);
  assert.match(said([0, 0], { [end.id]: 'a plain gap' }), /take it off the list/); // control: every other gap still comes off
  assert.deepEqual(Object.entries(lib.GAPS).filter(([, g]) => g.upTo !== undefined).map(([id]) => id), []); // none today
  assert.equal(said([0, 0], SEEN_GAPS), '');
  for (const v of [[23, 0], [9, 0]]) assert.match(said(v, SEEN_GAPS), /ours differs/, JSON.stringify(v)); // mended: the real list allows neither
});
