// The transcript's end (app/src/chat/scroll-end.ts), run on a made-up box through the courses a person and a page can take, with
// what the page did before beside it. The box moves as a browser's does: it stops at its ends, a row growing above moves the
// scroll down with it, and word of a scroll comes later than the scroll.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { followEnd } from '../app/src/chat/scroll-end.ts';

// As it was: following is a yes or no, and any word of a scroll that finds the end elsewhere lets go.
function before() {
  let on = true, jumping = false; const end = (el) => el.scrollHeight - el.clientHeight;
  return { get following() { return on; }, get jumping() { return jumping; }, pin: (el) => { el.scrollTop = end(el); }, follow(jump = false) { on = true; jumping = jump; }, letGo() { on = false; }, hand() { jumping = false; },
    settle: (el) => (on = Math.abs(end(el) - el.scrollTop) < 2),
    heard(el) { const here = Math.abs(end(el) - el.scrollTop) < 2; if (jumping && !here) return false; jumping = false; return (on = here); } };
}
function page(make) {
  const f = make(); let top = 0, high = 5000, room = 700;
  const el = { get scrollTop() { return top; }, set scrollTop(v) { top = Math.max(0, Math.min(v, high - room)); }, get scrollHeight() { return high; }, get clientHeight() { return room; } };
  const p = { f, el, gap: () => high - room - top,
    word: () => f.heard(el), // the scroll is told of
    size: () => { if (f.following) f.pin(el); }, // the page hears that something changed size, after the word of a scroll
    by: (y) => { el.scrollTop = top + y; }, up: (y) => { p.by(-y); p.word(); }, down: (y) => { p.by(y); p.word(); },
    above: (y) => { high += y; el.scrollTop = top + y; }, below: (y) => { high += y; el.scrollTop = top; }, box: (y) => { room -= y; el.scrollTop = top; },
    grow: (y) => { p.below(y); p.size(); p.word(); }, jump: () => { f.follow(true); }, land: () => { el.scrollTop = high; p.word(); } };
  f.pin(el); p.word(); return p;
}
const away = (p) => { p.up(600); p.grow(400); }; // scrolled up, and a reply comes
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
  ['the wheel turned up in the middle of a jump', (p) => { away(p); p.jump(); p.by(300); p.word(); p.f.hand(); p.up(100); }, 800],
  ['the same, past where the end was before the reply', (p) => { away(p); p.jump(); p.by(750); p.word(); p.f.hand(); p.up(100); }, 350],
  ['a jump under way, and nothing else', (p) => { away(p); p.jump(); p.by(300); p.word(); assert.equal(p.f.jumping && p.f.following, true); p.land(); assert.equal(p.f.jumping, false); }, 0],
  ['a jump under way, a reply grows', (p) => { away(p); p.jump(); p.by(300); p.word(); p.grow(50); }, 0],
  ['a kept place that is the end, one step up', (p) => { p.f.letGo(); p.below(400); p.el.scrollTop = 1e9; p.f.settle(p.el); p.up(100); }, 100],
  ['a kept place over the end, a reply comes', (p) => { p.f.letGo(); p.by(-300); p.f.settle(p.el); p.grow(50); }, 350],
  ['scrolled up, a message of their own', (p) => { away(p); p.f.follow(); p.below(40); p.f.pin(p.el); p.word(); }, 0],
  ['the same, then one step up', (p) => { away(p); p.f.follow(); p.below(40); p.f.pin(p.el); p.word(); p.up(100); }, 100],
  ['twenty steps of half a pixel up', (p) => { for (let n = 0; n < 20; n++) p.up(0.5); }, 10],
  ['twenty steps of one pixel up', (p) => { for (let n = 0; n < 20; n++) p.up(1); }, 20],
  // Not mended yet: the browser's own step up, as the panel closes with pictures in sight.
  ['at the end, the words above shrink and the pictures in sight grow', (p) => { p.above(-20); p.below(5); p.word(); p.size(); }, 5],
  // Known: these two cannot be told from the browser's own step by where they stand. The next step up lets go.
  ['a step up and more grown above, before one word of both', (p) => { p.by(-100); p.above(200); p.word(); }, 0, 100],
  ['the same, then one more step', (p) => { p.by(-100); p.above(200); p.word(); p.up(100); }, 100, 200],
];

for (const [what, course, now, was = now] of COURSES) test(`${what}: ${now}${was === now ? '' : `, before ${was}`}`, () => {
  const [a, b] = [followEnd, before].map((make) => { const p = page(make); course(p); return p; });
  assert.equal(a.gap(), now); assert.equal(b.gap(), was, 'as it was');
  assert.equal(a.f.following, now < 2);
});

test('beyond the end, as a phone bounces, the scroll is left alone', () => {
  const f = followEnd(), sets = [], el = { top: 4300, get scrollTop() { return this.top; }, set scrollTop(v) { sets.push(v); this.top = v; }, scrollHeight: 5000, clientHeight: 700 };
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
      else if (what === 'above') { p.above(y); p.size(); p.word(); } else if (what === 'below') p.grow(y);
      else if (what === 'box') { const b = p.el.clientHeight > 400 ? r(200) : -r(200); p.box(b); p.size(); p.word(); if (!on) continue; }
      else if (what === 'late') { p.above(y); p.below(r(100)); p.word(); p.size(); p.word(); }
      else if (what === 'jump') { p.jump(); p.land(); } else if (what === 'own') { p.f.follow(); p.below(40); p.f.pin(p.el); p.word(); }
      else if (what === 'mid') { if (was < 300) continue; p.jump(); p.by(100); p.word(); p.f.hand(); p.up(50); assert.equal(p.gap(), was - 50, said()); assert.equal(p.f.following, false, said()); continue; }
      if (['above', 'below', 'box', 'late', 'jump', 'own', 'end'].includes(what) && (on || ['jump', 'own', 'end'].includes(what))) { held++; assert.equal(p.gap() < 2 && p.f.following, true, said()); }
      if (!on && ['above', 'late'].includes(what)) assert.ok(p.gap() >= was, said());
    }
  }
  assert.ok(ups > 5000 && held > 20000, `${ups} ${held}`);
});

test('the transcript keeps this nowhere else', () => {
  const src = readFileSync(new URL('../app/src/components/Transcript.tsx', import.meta.url), 'utf8');
  assert.equal(/\b(pinned|jumping|put)\.current\b/.test(src), false);
  assert.match(src, /end\.heard\(el, below\)/);
});
