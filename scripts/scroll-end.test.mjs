// The transcript's end (app/src/chat/scroll-end.ts), run on a made-up box through the courses a person and a page can take, with
// what the page did before beside it. The box moves as a browser's does: it stops at its ends, a row growing above moves the
// scroll down with it, and word of a scroll comes later than the scroll.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { HAND, LOOK, WORD, followEnd, goesUp } from '../app/src/chat/scroll-end.ts';

// As it was: following is a yes or no, and any word of a scroll that finds the end elsewhere lets go.
function before() {
  let on = true, jumping = false; const end = (el) => el.scrollHeight - el.clientHeight;
  return { get following() { return on; }, get jumping() { return jumping; }, pin: (el) => { el.scrollTop = end(el); }, follow(jump = false) { on = true; jumping = jump; }, letGo() { on = false; }, touched() {},
    wheel() { jumping = false; return false; }, fingerDown() { jumping = false; }, fingerMoved: () => false, arrive() {},
    settle: (el) => (on = Math.abs(end(el) - el.scrollTop) < 2),
    heard(el) { const here = Math.abs(end(el) - el.scrollTop) < 2; if (jumping && !here) return false; jumping = false; return (on = here); } };
}
function page(make) {
  let clock = 1000; const f = make(() => clock); let top = 0, high = 5000, room = 700; const looks = [];
  const el = { get scrollTop() { return top; }, set scrollTop(v) { top = Math.max(0, Math.min(v, high - room)); }, get scrollHeight() { return high; }, get clientHeight() { return room; }, clientWidth: 632 };
  const p = { f, el, gap: () => high - room - top,
    word: () => f.heard(el), // the scroll is told of
    size: () => { if (f.following) f.pin(el); }, // the page hears that something changed size, after the word of a scroll
    wait: (ms) => { clock += ms; }, hand: (ms) => f.touched(ms), by: (y) => { el.scrollTop = top + y; }, up: (y) => { p.wait(400); p.hand(); p.by(-y); p.wait(16); p.word(); }, down: (y) => { p.by(y); p.word(); },
    above: (y) => { high += y; el.scrollTop = top + y; }, below: (y) => { high += y; el.scrollTop = top; }, box: (y) => { room -= y; el.scrollTop = top; },
    grow: (y) => { p.below(y); p.size(); p.word(); }, jump: () => { f.follow(true); f.arrive(el, 0, () => {}, (look, ms) => { assert.equal(ms, LOOK); looks.push(look); }); },
    // As Transcript.tsx answers them: a jump that is stopped is let go of where it stands, and the browser then takes the step.
    halt: () => { if (f.jumping) f.settle(el); },
    wheel: (y) => { if (y < 0) p.hand(); if (f.wheel(y)) p.halt(); p.by(y); p.wait(16); p.word(); },
    // `ahead`: how much further on the browser's jump is than the page knows. The browser's own step is reckoned from what the page knows.
    key: (key, shiftKey, y, ahead = 0) => {
      if (goesUp({ key, shiftKey })) { p.hand(); p.halt(); }
      if (f.goesOn?.({ key, shiftKey, altKey: false, ctrlKey: false, metaKey: false })) { p.by(ahead); p.wait(16); p.word(); return; } // kept from the browser
      if (ahead) { p.by(ahead); p.wait(16); p.word(); p.by(-ahead); p.wait(16); p.word(); }
      p.by(y); p.wait(16); p.word();
    },
    finger: (...ys) => { p.hand(); f.fingerDown(ys[0]); for (const y of ys.slice(1)) { p.hand(); if (f.fingerMoved(y)) p.halt(); } p.word(); },
    arrive: () => { for (let n = 0; n < 3; n++) { p.wait(LOOK); for (const look of looks.splice(0)) look(); } }, // the browser has dropped its smooth scroll, and time goes
    land: () => { el.scrollTop = high; p.word(); } };
  f.pin(el); p.word(); return p;
}
const away = (p) => { p.up(600); p.grow(400); }; // scrolled up, and a reply comes
const onTheWay = (p) => { away(p); p.jump(); p.by(300); p.word(); }; // 700 left of a jump
const turned = (p) => { p.hand(); p.f.wheel(-900); p.by(-900); p.above(-20); p.below(5); p.el.clientWidth = 952; };
// [what happens, how far over the end they then stand, and how far before the mend when that was another place]
const COURSES = [
  ['at the end, the last row grows before the word comes', (p) => { p.below(28); p.word(); p.size(); }, 0, 28],
  ['at the end, the browser moves down with a row above, then the end moves on', (p) => { p.above(225); p.below(30); p.word(); p.size(); }, 0, 30],
  ['at the end, the browser moves down, then the message box grows', (p) => { p.above(3); p.box(260); p.word(); p.size(); }, 0, 260],
  ['at the end, the conversation gets shorter, then longer', (p) => { p.below(-300); p.size(); p.word(); p.below(200); p.word(); p.size(); }, 0, 200],
  ['at the end, one step up', (p) => p.up(100), 100],
  ['back to the end by hand after a reply, one step up', (p) => { away(p); p.down(5000); p.up(100); }, 100],
  ['the same, two steps', (p) => { away(p); p.down(5000); p.up(100); p.up(100); }, 200],
  ['the same, a whole Page Up', (p) => { away(p); p.down(5000); p.up(540); }, 540],
  ['back to the end by Jump to latest in one step, one step up', (p) => { away(p); p.jump(); p.land(); p.up(100); }, 100],
  ['back to the end after old rows above were measured taller, one step up', (p) => { p.up(600); p.above(500); p.size(); p.word(); p.down(5000); p.up(100); }, 100],
  ['the wheel turned up in the middle of a jump', (p) => { away(p); p.jump(); p.by(300); p.word(); p.wheel(-100); p.arrive(); }, 800],
  ['the same, past where the end was before the reply', (p) => { away(p); p.jump(); p.by(750); p.word(); p.wheel(-100); p.arrive(); }, 350],
  // 1,000 from the end, 300 of a jump behind them, and a hand that is not on its way up: they still come to the end.
  ['a second tap on Jump to latest lands on the conversation', (p) => { onTheWay(p); p.finger(500); p.wait(100); p.arrive(); }, 0, 700],
  ['the same, the finger drifting by a few pixels', (p) => { onTheWay(p); p.finger(500, 503, 497); p.arrive(); }, 0, 700],
  ['a finger that moves in the middle of a jump', (p) => { onTheWay(p); p.finger(500, 505, 540); p.arrive(); }, 700],
  ['Space in the middle of a jump', (p) => { onTheWay(p); p.key(' ', false, 540); p.arrive(); }, 0, 160],
  ['the same, the browser further on than the page knows', (p) => { onTheWay(p); p.key(' ', false, 540, 174); p.arrive(); }, 0, 160],
  ['Page Down in the middle of a jump, the browser further on', (p) => { onTheWay(p); p.key('PageDown', false, 540, 174); p.arrive(); }, 0, 160],
  ['Shift+Space in the middle of a jump', (p) => { onTheWay(p); p.key(' ', true, -540); p.arrive(); }, 1240],
  ['the scroll bar dragged up in the middle of a jump', (p) => { onTheWay(p); p.hand(Infinity); p.by(-50); p.word(); p.arrive(); }, 750],
  ['the scroll bar dragged up in the middle of a jump, as a reply grows', (p) => { onTheWay(p); p.hand(Infinity); p.by(-50); p.below(22); p.word(); p.size(); p.arrive(); }, 772, 0],
  ['a screen reader goes up in the middle of a jump', (p) => { onTheWay(p); p.by(-300); p.word(); p.arrive(); }, 1000],
  ['the same, a pixel at a time', (p) => { onTheWay(p); for (let n = 0; n < 6; n++) { p.by(-1); p.word(); } p.arrive(); }, 706],
  ['words above shrink in the middle of a jump: the browser goes up, nobody has', (p) => { onTheWay(p); p.above(-100); p.word(); p.arrive(); }, 0, 700],
  ['the same with pictures that grow, the column wider and the end where it was', (p) => { onTheWay(p); p.above(-20); p.below(20); p.el.clientWidth = 952; p.word(); p.arrive(); }, 0, 720],
  ['a button held in the middle of a jump, and nothing else', (p) => { onTheWay(p); p.hand(Infinity); p.by(50); p.word(); p.arrive(); }, 0, 650],
  ['a wheel spinning down in the middle of a jump', (p) => { onTheWay(p); for (let n = 0; n < 10; n++) p.wheel(3); p.arrive(); }, 0, 670],
  ['the same, small steps up among the ones down', (p) => { onTheWay(p); for (let n = 0; n < 10; n++) { p.wheel(3); p.wheel(-2); } p.arrive(); }, 0, 690],
  ['the same, then turned up one notch', (p) => { onTheWay(p); for (let n = 0; n < 20; n++) p.wheel(10); p.wheel(-120); p.arrive(); }, 620],
  ['a wheel turned up by a pixel at a time in the middle of a jump', (p) => { onTheWay(p); for (let n = 0; n < 6; n++) p.wheel(-1); p.arrive(); }, 706],
  ['the same, a step down among them', (p) => { onTheWay(p); for (const y of [-2, 1, -2, -2, -2]) p.wheel(y); p.arrive(); }, 707],
  ['a jump under way, and nothing else', (p) => { away(p); p.jump(); p.by(300); p.word(); assert.equal(p.f.jumping && p.f.following, true); p.land(); assert.equal(p.f.jumping, false); }, 0],
  ['a jump under way, a reply grows', (p) => { away(p); p.jump(); p.by(300); p.word(); p.grow(50); }, 0],
  ['a kept place that is the end, one step up', (p) => { p.f.letGo(); p.below(400); p.el.scrollTop = 1e9; p.f.settle(p.el); p.up(100); }, 100],
  ['a kept place over the end, a reply comes', (p) => { p.f.letGo(); p.by(-300); p.f.settle(p.el); p.grow(50); }, 350],
  ['scrolled up, a message of their own', (p) => { away(p); p.f.follow(); p.below(40); p.f.pin(p.el); p.word(); }, 0],
  ['the same, then one step up', (p) => { away(p); p.f.follow(); p.below(40); p.f.pin(p.el); p.word(); p.up(100); }, 100],
  ['twenty steps of half a pixel up', (p) => { for (let n = 0; n < 20; n++) p.up(0.5); }, 10],
  ['twenty steps of one pixel up', (p) => { for (let n = 0; n < 20; n++) p.up(1); }, 20],
  // The browser's own step up, as the panel closes with pictures in sight: no hand, so nobody's.
  ['at the end, the words above shrink and the pictures in sight grow', (p) => { p.above(-20); p.below(5); p.word(); p.size(); }, 0, 5],
  ['the same, ten times', (p) => { for (let n = 0; n < 10; n++) { p.above(-20); p.below(5); p.word(); p.size(); } }, 0, 50],
  ['the same, long after a hand', (p) => { p.hand(); p.wait(HAND + 1); p.above(-20); p.below(5); p.word(); p.size(); }, 0, 5],
  ['a wheel up in the same frame as that', (p) => { p.hand(); p.by(-120); p.above(-20); p.below(5); p.word(); p.size(); }, 125],
  ['a slow frame: the wheel, and its word 150 ms later, as that happens', (p) => { p.hand(); p.by(-120); p.above(-20); p.below(5); p.wait(150); p.word(); p.size(); }, 125],
  // The wheel turned up as the panel closes: the column gets wider, the end moves, and the word of the wheel's own scroll comes after.
  ['the wheel as the panel closes, its word 150 ms later', (p) => { turned(p); p.wait(150); p.word(); p.size(); }, 905],
  ['the same, its word 300 ms later', (p) => { turned(p); p.wait(300); p.word(); p.size(); }, 905],
  ['the same, its word as late as it is waited for', (p) => { turned(p); p.wait(WORD); p.word(); p.size(); }, 905],
  ['the same, the page measuring itself between the wheel and its word', (p) => { turned(p); p.size(); p.wait(16); p.word(); }, 905, 0],
  // A wheel that has been told of, or had nothing to scroll, is over: the browser's own step long after it is nobody's.
  ['half a pixel up on the wheel, and long after it the browser\'s own step', (p) => { p.wheel(-0.5); p.wait(HAND + 1); p.above(-20); p.below(5); p.word(); p.size(); }, 0, 5.5],
  ['a wheel up with nothing to scroll, a long reply, and long after it the browser\'s own step', (p) => { p.below(-4300); p.size(); p.word(); p.wheel(-100); p.below(4300); p.size(); p.word(); p.wait(HAND + 1); p.above(-20); p.below(5); p.word(); p.size(); }, 0, 5],
  ['a wheel up that scrolled nothing, and more than a second after it the browser\'s own step', (p) => { p.hand(); p.f.wheel(-1); p.wait(WORD + 1); p.above(-20); p.below(5); p.word(); p.size(); }, 0, 5],
  ['a wheel mostly sideways, and the browser\'s own step before a second is gone', (p) => { p.hand(); p.f.wheel(-1, false); p.wait(HAND + 1); p.above(-20); p.below(5); p.word(); p.size(); }, 0, 5],
  ['a trackpad let go of, its momentum still sending wheels as that happens', (p) => { for (let n = 0; n < 60; n++) { p.hand(); p.wait(16); } p.hand(); p.by(-9); p.above(-20); p.below(5); p.wait(16); p.word(); p.size(); }, 14],
  ['words marked upward with the button held for 3 s while an answer grows', (p) => { p.hand(Infinity); p.wait(3000); p.by(-40); p.below(22); p.word(); p.size(); }, 62],
  // A wheel that a box of its own takes is no hand on the transcript (Transcript.tsx says which): the end is kept.
  ['a wheel in a box of its own while an answer grows', (p) => { p.below(22); p.word(); p.size(); }, 0, 22],
  // No hand is seen of a screen reader or find in page: undone when the end moves in the same frame, once.
  ['a screen reader goes up, nothing else moves', (p) => { p.by(-300); p.word(); }, 300],
  ['a screen reader goes up as an answer grows in the same frame', (p) => { p.by(-300); p.below(22); p.word(); p.size(); }, 0, 322],
  ['the same, and then goes up again', (p) => { p.by(-300); p.below(22); p.word(); p.size(); p.by(-300); p.word(); }, 300, 622],
  // Known: a step up by script or a screen reader, and the browser has gone further down than that before the page hears of it: it
  // has seen no step up. A step longer than what the browser went stops the jump.
  ['a step up of 400 in the middle of a jump, the browser 334 further on', (p) => { onTheWay(p); p.by(-400); p.by(334); p.word(); p.arrive(); }, 766],
  ['the same, the browser 512 further on', (p) => { onTheWay(p); p.by(-400); p.by(512); p.word(); p.arrive(); }, 0, 588],
  // Known: these two cannot be told from the browser's own step by where they stand. The next step up lets go.
  ['a step up and more grown above, before one word of both', (p) => { p.hand(); p.by(-100); p.above(200); p.word(); }, 0, 100],
  ['the same, then one more step', (p) => { p.hand(); p.by(-100); p.above(200); p.word(); p.up(100); }, 100, 200],
];

for (const [what, course, now, was = now] of COURSES) test(`${what}: ${now}${was === now ? '' : `, before ${was}`}`, () => {
  const [a, b] = [followEnd, before].map((make) => { const p = page(make); course(p); return p; });
  assert.equal(a.gap(), now); assert.equal(b.gap(), was, 'as it was');
  assert.equal(a.f.following, now < 2);
});

// What the first jump left behind (3 px up on the wheel, how far down it was) counts for nothing in the second.
test('a second jump on the same page starts afresh', () => {
  const p = page(followEnd);
  for (const nth of ['first', 'second']) {
    p.up(600); p.jump(); p.word(); assert.equal(p.f.jumping, true, `${nth}, as it starts`);
    p.by(300); p.word(); p.wheel(-3); assert.equal(p.f.jumping, true, `${nth}, 3 px up on the wheel`);
    p.land(); assert.equal(p.gap(), 0); assert.equal(p.f.jumping, false);
  }
});

test('a key is kept from the browser only in the middle of a jump, only on its way down, and only by itself', () => {
  const p = page(followEnd), key = (key, more = {}) => ({ key, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...more });
  p.up(600); for (const k of [' ', 'ArrowDown', 'PageDown', 'End']) assert.equal(p.f.goesOn(key(k)), false, `${k}, no jump`);
  p.jump(); for (const k of [' ', 'ArrowDown', 'PageDown', 'End']) assert.equal(p.f.goesOn(key(k)), true, k);
  for (const k of ['ArrowUp', 'PageUp', 'Home', 'Tab', 'Enter', 'a']) assert.equal(p.f.goesOn(key(k)), false, k);
  for (const held of ['shiftKey', 'altKey', 'ctrlKey', 'metaKey']) for (const k of [' ', 'ArrowDown']) assert.equal(p.f.goesOn(key(k, { [held]: true })), false, `${held} ${k}`);
  p.land(); assert.equal(p.f.goesOn(key(' ')), false, 'there');
});

test('beyond the end, as a phone bounces, the scroll is left alone', () => {
  const f = followEnd(), sets = [], el = { top: 4300, get scrollTop() { return this.top; }, set scrollTop(v) { sets.push(v); this.top = v; }, scrollHeight: 5000, clientHeight: 700, clientWidth: 632 };
  f.pin(el); f.heard(el); sets.length = 0;
  for (const top of [4310, 4340, 4320, 4300]) { el.top = top; f.heard(el); }
  assert.deepEqual(sets, []); assert.equal(f.following, true);
});

test('5,000 made-up courses: one at the end stays there, one scrolled up is never moved, and a step up is never undone', () => {
  let seed = 7; const r = (n) => (seed = (seed * 48271) % 2147483647) % n; let ups = 0, held = 0;
  for (let k = 0; k < 5000; k++) {
    const p = page(followEnd), did = [];
    for (let n = 0; n < 14; n++) {
      const was = p.gap(), on = p.f.following, y = 1 + r(400), what = ['up', 'down', 'end', 'above', 'below', 'box', 'late', 'jump', 'mid', 'own'][r(10)]; did.push(`${what} ${y}`);
      const said = () => did.join(', ');
      if (what === 'up') { const top = p.el.scrollTop, step = Math.min(top, y + 2); p.up(step); if (step >= 2) { ups++; assert.equal(p.gap(), was + step, said()); assert.equal(p.f.following, false, said()); } }
      else if (what === 'down') p.down(y); else if (what === 'end') p.down(1e6);
      else if (what === 'above') { p.wait(400); p.above(r(2) ? y : -Math.min(y, 100)); p.size(); p.word(); } else if (what === 'below') p.grow(y);
      else if (what === 'box') { const b = p.el.clientHeight > 400 ? r(200) : -r(200); p.box(b); p.size(); p.word(); if (!on) continue; }
      else if (what === 'late') { p.wait(400); const a = r(2) ? y : -Math.min(y, 100), b = r(100); p.above(a); p.below(Math.abs(a + b) < 2 ? b + 4 : b); p.word(); p.size(); p.word(); }
      else if (what === 'jump') { p.jump(); p.land(); } else if (what === 'own') { p.f.follow(); p.below(40); p.f.pin(p.el); p.word(); }
      else if (what === 'mid') { if (was < 300) continue; p.jump(); p.by(100); p.word(); p.wheel(-50); assert.equal(p.gap(), was - 50, said()); assert.equal(p.f.following, false, said()); continue; }
      if (['above', 'below', 'box', 'late', 'jump', 'own', 'end'].includes(what) && (on || ['jump', 'own', 'end'].includes(what))) { held++; assert.equal(p.gap() < 2 && p.f.following, true, said()); }
      if (!on && ['above', 'late'].includes(what) && !p.f.following) assert.ok(p.gap() >= was - 2, said());
    }
  }
  assert.ok(ups > 5000 && held > 20000, `${ups} ${held}`);
});

// The panel closing and opening, frame by frame, as the app draws it: 300 ms, the column 632 wide with it and 952 without, a
// message at most four fifths of the column and 560, three square pictures in a row, 22 a line. The words the browser wraps
// anew are laid out as the page first asks, so by the word of a scroll it has already moved to keep the top message in place.
function slides(make, seed, times) {
  const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const rows = Array.from({ length: 24 }, (_, i) => (i === 23 - (seed % 2) || r(6) === 0 ? { pictures: true } : { chars: 10 + r(700) }));
  const tall = (row, wide) => { const box = Math.min(560, Math.round(0.8 * (wide - 32))); return row.pictures ? Math.round((box - 12) / 3) + 16 : Math.ceil((row.chars * 7.3) / (box - 24)) * 22 + 18; };
  let wide = 632, top = 0, clock = 0; const high = () => 128 + rows.reduce((n, row) => n + tall(row, wide), 0), max = () => Math.max(0, high() - 700);
  const el = { get scrollTop() { return top; }, set scrollTop(v) { top = Math.max(0, Math.min(v, max())); }, get scrollHeight() { return high(); }, get clientWidth() { return wide; }, clientHeight: 700 };
  const lay = (w) => { // the first row that reaches into sight keeps its place
    let y = 76, i = 0; while (i < 23 && y + tall(rows[i], wide) <= top) y += tall(rows[i++], wide); const off = y - top;
    wide = w; y = 76; for (let k = 0; k < i; k++) y += tall(rows[k], wide); el.scrollTop = y - off;
  };
  const f = make(() => clock); f.pin(el); f.heard(el); let left = 0;
  for (let n = 0; n < times; n++) {
    const [from, to] = n % 2 ? [952, 632] : [632, 952], step = [16, 33, 50, 90][r(4)]; clock += 1000;
    for (let t = step; ; t += step) { const k = Math.min(1, t / 300); lay(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); clock += step; f.heard(el); if (f.following) f.pin(el); if (k === 1) break; }
    f.heard(el); if (high() - top - 700 >= 2 || !f.following) { left = n % 2 ? 'opened' : 'closed'; break; }
  }
  return left;
}
test('1,000 made-up conversations with pictures last, the panel closed and opened ten times: none leaves its end', () => {
  const count = (make, times) => { const n = { closed: 0, opened: 0, 0: 0 }; for (let k = 1; k <= 1000; k++) n[slides(make, k * 7919, times)]++; return n; };
  assert.deepEqual(count(followEnd, 20), { closed: 0, opened: 0, 0: 1000 });
  const was = count(before, 20); assert.ok(was.closed > 100 && was.opened > 100, JSON.stringify(was)); // the model does what the browser did
});

test('the transcript keeps this nowhere else', () => {
  const src = readFileSync(new URL('../app/src/components/Transcript.tsx', import.meta.url), 'utf8');
  assert.equal(/\b(pinned|jumping|put)\.current\b/.test(src), false);
  assert.match(src, /end\.heard\(el, below\)/);
  // What the courses above take for granted of the page.
  assert.match(src, /if \(goesUp\(e\)\) halt\(/);
  assert.match(src, /if \(goesUp\(e\)\) restore\.current = null/); // or a place that is waited for keeps every word of a scroll from being heard
  assert.match(src, /stepRows\(e\)\n.*\n      if \(end\.goesOn\(e\) && \(e\.target === e\.currentTarget \|\| .*\.matches\('\[data-key\], \.turn'\)\)\) e\.preventDefault\(\)/);
  assert.match(src, /if \(end\.wheel\(e\.deltaY, scrolls\)\) halt\(/);
  assert.match(src, /const scrolls = !e\.ctrlKey && Math\.abs\(e\.deltaX\) <= Math\.abs\(e\.deltaY\)\n/); // no word is waited for from a wheel that may scroll nothing
  assert.match(src, /if \(end\.fingerMoved\(e\.targetTouches\[0\]\.clientY\)\) halt\(/);
  assert.match(src, /onTouchStart=\{\(e\) => \{\s+end\.touched\(\)\s+end\.fingerDown\(e\.targetTouches\[0\]\.clientY\)/);
  assert.match(src, /if \(jumping\) halt\(el\)\s+else if \(moved\) setAtEnd\(end\.settle\(el, below\)\)/); // Find
  assert.match(src, /\n    halt\(el\)\n    restore\.current = null\n    const row = rows\[to\]/); // Alt with an arrow
  assert.equal(src.match(/\bhalt\(/g).length, 5); // three hands, a step to a message and Find: so a finger that only comes down does not
  assert.match(src, /behavior: still \? 'auto' : 'smooth'\}\)\n    end\.arrive\(el, below, setAtEnd\)/);
  assert.match(readFileSync(new URL('../app/src/components/FindBar.tsx', import.meta.url), 'utf8'), /if \(away\) cancelJump\.current = centerInTranscript\(transcript, cur\)\n    const stopped = matchShown\(away\)/);
});

// Node calls the listeners of one target in the order they were added, capture or not, as Chrome does on the window itself.
test('Show in conversation is heard by the panel first, though the conversation came to the page first: a phone\'s sheet is gone before the message under it is given the focus', async (t) => {
  const hooks = registerHooks({ resolve: (name, context, next) => next(name === './oneMessage' ? `data:text/javascript,${encodeURIComponent('export const HEAD = 60, FOOT = 4, footOf = () => 0, rowsOf = (row) => [row], standOn = () => {}')}` : name, context) });
  const was = globalThis.window;
  globalThis.window = new EventTarget();
  t.after(() => { hooks.deregister(); if (was) globalThis.window = was; else delete globalThis.window; });
  const { onReveal, reveal } = await import(`${new URL('../app/src/components/reveal.ts', import.meta.url)}?first`);
  const heard = [], off = [onReveal((key) => heard.push(`message ${key}`)), onReveal((key) => heard.push(`panel ${key}`), true)];
  reveal('seq-3');
  assert.deepEqual(heard, ['panel seq-3', 'message seq-3']);
  off.forEach((stop) => stop());
  reveal('seq-4');
  assert.equal(heard.length, 2, 'both can stop hearing it');
  assert.match(readFileSync(new URL('../app/src/components/Details.tsx', import.meta.url), 'utf8'), /onReveal\(\(\) => \{\n.*onClose\?\.\(\)\n      \}, true\)/);
});

// The transcript as it is drawn (Transcript.tsx), its box, its sizes and the way to the message in the test's hands.
test('Show in conversation while the message box gets lower: nothing takes the person back to the end on the way, and the end is followed only if the way ends there', async (t) => {
  const { pages } = await import('./lib/home-page.mjs');
  let ask, over, top = 0, room = 700, high = 5000;
  const sizes = [], had = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { constructor(f) { sizes.push(f); } observe() {} disconnect() { sizes.length = 0; } };
  t.after(() => { if (had) globalThis.ResizeObserver = had; else delete globalThis.ResizeObserver; });
  const p = await pages(t, { firstUnseen: () => null, seenSeq: () => null, seenAt: () => null, useLocalDay: () => 'today', keptAt: () => null, topOf: () => null, rowOf: () => ({}), onReveal: (f) => { ask = f; }, showRow: (_box, _row, done) => { over = done; } });
  const page = await p.mount('components/Transcript.tsx'), { effectsAgain } = await import('react');
  const el = { get scrollTop() { return top; }, set scrollTop(v) { top = Math.max(0, Math.min(v, high - room)); }, get scrollHeight() { return high; }, get clientHeight() { return room; }, clientWidth: 632, dataset: {}, firstElementChild: null, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ top: 0, bottom: room }), contains: () => false, closest: () => null, addEventListener() {}, removeEventListener() {} };
  let v = page.draw({ bot: 'Ada', startedAt: null, bubbles: [], working: null, error: null });
  const box = () => v.all.find((x) => x.props?.className === 'transcript').props;
  box().ref.current = el; effectsAgain(); v = page.draw();
  const word = () => box().onScroll({ currentTarget: el }), size = () => sizes.forEach((f) => f());
  const lower = (y) => { room += y; el.scrollTop = top; }; // the browser holds the place at the end, which has moved up
  assert.equal(top, 4300, 'control: it stands at its end');
  lower(20); size(); word(); assert.equal(top, 4280, 'control: and follows it');
  ask('seq-3');
  lower(20); word(); size(); // the way has not begun, and this is the end
  el.scrollTop = 0; lower(20); size();
  assert.equal(top, 0, 'at the message, and nobody is taken back');
  word(); lower(20); size(); over(); size();
  assert.equal(top, 0, 'nor when the way is over');
  // A message that stands at the end: the end is followed again when the way is over, and not before.
  ask('seq-40'); el.scrollTop = high; word();
  high += 100; size(); assert.equal(top, 4220, 'a reply that grows on the way moves nobody');
  el.scrollTop = high; word(); over(); high += 100; size();
  assert.equal(top, high - room, 'then its end is followed as before');
});

// New stands 200 px below the padded top at the end. Another 400 px below it puts it 200 px out of sight.
async function opening(t, tall = false) {
  const { pages } = await import('./lib/home-page.mjs');
  const seen = await import('../app/src/chat/seen.ts');
  const p = await pages(t, { ...seen, useLocalDay: () => 'today', keptAt: () => null, topOf: () => null });
  const page = await p.mount('components/Transcript.tsx'), { effectsAgain } = await import('react');
  const before = { ResizeObserver: globalThis.ResizeObserver, getComputedStyle: globalThis.getComputedStyle };
  t.after(() => { for (const [name, value] of Object.entries(before)) if (value === undefined) delete globalThis[name]; else globalThis[name] = value; });
  const head = 40, padding = 24;
  let resize, top = 0, high = tall ? 5400 : 5000, room = 700;
  globalThis.ResizeObserver = class { constructor(f) { resize = f; } observe() {} disconnect() {} };
  globalThis.getComputedStyle = () => ({ paddingTop: `${padding}px` });
  const line = { getBoundingClientRect: () => ({ top: head + padding + 4500 - top }) };
  const el = {
    get scrollTop() { return top; }, set scrollTop(v) { top = Math.max(0, Math.min(v, high - room)); },
    get scrollHeight() { return high; }, get clientHeight() { return room; }, clientWidth: 632, dataset: {}, firstElementChild: null,
    getBoundingClientRect: () => ({ top: head, bottom: head + room }), querySelector: (s) => s === '.new-line' ? line : null, closest: () => null,
  };
  const bubbles = [{ key: 'seq-1', seq: 1, role: 'user', text: 'Hello' }, { key: 'seq-2', seq: 2, replay: 'opening', role: 'assistant', text: 'Welcome back' }];
  seen.markSeen('ada', bubbles.slice(0, 1));
  let v = page.draw({ bot: 'Ada', of: { botId: 'ada', hostId: 'host' }, place: 'ada', startedAt: null, bubbles, working: null, error: null, openingSettled: false });
  const box = () => v.all.find((x) => x.props?.className === 'transcript').props;
  const draw = (more) => { v = page.draw(more); };
  box().ref.current = el; effectsAgain(); draw();
  const marked = () => v.all.find((x) => x.props?.b?.key === 'seq-2')?.props.fresh;
  assert.equal(marked(), true, 'New stands over the first unread reply');
  const word = () => { box().onScroll({ currentTarget: el }); draw(); };
  return {
    el, marked, word, gap: () => high - room - top, offset: () => line.getBoundingClientRect().top - head - padding,
    settle: () => draw({ openingSettled: true }), // the very same bubbles
    grow: () => { high += 400; resize(); word(); },
    shrink: () => { room -= 400; resize(); word(); },
    replay: () => { high += 400; draw({ bubbles: [...bubbles, { key: 'seq-3', seq: 3, replay: 'opening', role: 'assistant', text: 'More while away' }] }); },
  };
}

for (const change of ['grow', 'shrink']) test(`short unread replies fit, the opening settles, then the ${change === 'grow' ? 'reply grows' : 'window shrinks'}: still at the end`, async (t) => {
  const h = await opening(t);
  assert.equal(h.offset(), 200);
  h.settle();
  h[change]();
  assert.ok(Math.abs(h.gap()) < 2, `gap after ${change}: ${h.gap()} px`);
  assert.equal(h.marked(), true);
  assert.equal(h.offset(), -200);
});

for (const tall of [true, false]) test(`unread replies overflow in the ${tall ? 'first' : 'second'} batch before the opening settles: New at the top`, async (t) => {
  const h = await opening(t, tall);
  if (!tall) { assert.equal(h.offset(), 200); h.replay(); }
  assert.equal(h.offset(), 0);
  h.settle(); h.grow();
  assert.equal(h.offset(), 0);
  assert.equal(h.gap(), 600);
});

test('a reader scrolls up just before the opening settles: neither quiet nor later growth moves them', async (t) => {
  const h = await opening(t);
  h.el.scrollTop -= 120;
  const left = h.el.scrollTop;
  h.settle(); // the browser has not sent the scroll event yet
  assert.equal(h.el.scrollTop, left);
  h.word(); h.grow();
  assert.equal(h.el.scrollTop, left);
});

for (const stopped of [false, true]) test(`leave during Jump to latest: keep ${stopped ? 'the place where the reader stopped it' : 'the destination'}`, async (t) => {
  const { pages } = await import('./lib/home-page.mjs');
  let saved = null;
  const p = await pages(t, {
    firstUnseen: () => null, seenSeq: () => null, seenAt: () => null, useLocalDay: () => 'today',
    keptAt: () => saved, keep: (_, place) => { saved = place; }, keyOf: (b) => b.key,
    topOf: (el) => ({ key: `seq-${1 + el.scrollTop / 100}`, offset: 0 }),
  });
  const page = await p.mount('components/Transcript.tsx'), { effectsAgain, reset } = await import('react');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const el = {
    scrollTop: 0, scrollHeight: 4000, clientHeight: 600, clientWidth: 632, closest: () => null,
    scrollTo({ top, behavior }) { if (behavior === 'smooth') assert.equal(top, 3400); else this.scrollTop = top; },
  };
  const bubbles = Array.from({ length: 40 }, (_, i) => ({ key: `seq-${i + 1}`, seq: i + 1, role: 'assistant', text: `Reply ${i + 1}` }));
  let v = page.draw({ bot: 'Ada', of: { botId: 'ada', hostId: 'host' }, place: 'ada', startedAt: null, bubbles, working: null, error: null });
  const box = () => v.all.find((x) => x.props?.className === 'transcript').props;
  box().ref.current = el; effectsAgain();
  const scroll = (top) => { el.scrollTop = top; box().onScroll({ currentTarget: el }); v = page.draw(); };
  scroll(900);
  assert.equal(saved?.key, 'seq-10');
  v.all.find((x) => x.props?.className === 'jump-latest').props.onClick({ currentTarget: { closest: () => null } });
  scroll(1900); // A frame on the way down.
  if (stopped) {
    box().onWheel({ currentTarget: el, target: el, deltaX: 0, deltaY: -100 });
    scroll(1800);
  }
  reset(); // Picking another bot unmounts this transcript.
  if (stopped) assert.equal(saved?.key, 'seq-19');
  else assert.equal(saved, null, 'a row passed during the jump became the return address');
});
