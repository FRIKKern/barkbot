// A browser without locks (plain http from another machine), or one that refuses them. Words were written under a picture, another tab took them as this one was quiet,
// and this one wrote on before it heard of that and sent it all. The words leave the other tab, and so does their picture: it does not stand there alone and unsent after
// a load. What the other tab's person wrote on stays, with its picture. The real page, viewer, box and stores, with no browser (lib/viewer-page.mjs).
import assert from 'node:assert/strict';
import {after, beforeEach, test} from 'node:test';
import {W, reset, server} from './lib/tabs.mjs';
import {person} from './lib/viewer-page.mjs';

const real = Date.now, alive = setInterval(() => {}, 1000);
let off = 0;
Date.now = () => real() + off;
after(() => clearInterval(alive));
beforeEach(() => { reset(); off = 0; });
const Q = 'what is this drawn on', MORE = `${Q}, and by whom`, D = 'to the bot', MIN = 70_000, DAY = 25 * 3600_000, MAY = /may have been sent/;
const LOCKS = {'with locks': false, 'without locks': true, 'with locks refused': 'refused'}, NONE = ['without locks', 'with locks refused'];
const words = (me) => me.box.text.split('\n').filter(Boolean).sort();
const has = (me, all, pictures, why) => assert.deepEqual([words(me), me.box.pictures.length], [[...all].sort(), pictures], why);
const empty = (me, why) => { has(me, [], 0, why); assert.equal(me.box.line ?? '', '', why); };
const start = async (locks, ses) => { W.nolocks = LOCKS[locks]; const me = await person({ses}); await me.rest(); return me; };
const again = async (me, killed) => { const next = await me.again(killed); await next.rest(10); return next; };
const settled = async (...all) => { for (const me of all) await me.rest(15); };
const hears = (me) => { W.lag.delete(me.t); W.deliver(me.t); };
const sent = (...all) => assert.deepEqual(server.ran.map((x) => x.content), all);
/** Tab 1 was quiet for over a minute, and hears late: tab 2 opens the bot and has the words and the picture, and tab 1 writes on before it knows. */
const moment = async (locks, more = MORE) => {
  const A = await start(locks); await A.look(['north', 'south']); await A.ask(Q); off += MIN; W.lag.add(A.t);
  const B = await start(locks); has(B, [Q], 1, 'tab 2 has them'); await A.ask(more); assert.equal(A.viewer.text, more); return {A, B};
};
/** The pictures in the bot's own box, as its person takes them out or adds one. */
const pictures = async (me, f) => { [...me.t.root.all.values()].find((c) => c.name === 'Composer' && !(c.up?.id ?? '').includes('Viewer')).slots[3].set(f); await settled(me); };
const HAND = {id: 'by-hand', name: 'north.png', data: 'bm9ydGg=', src: 'data:image/png;base64,bm9ydGg='};
/** Each later look at the bot finds nothing: tab 2 loaded, a new tab, and one a day later. */
const nothing = async (...open) => {
  let me = open.at(-1); for (const x of open.slice(0, -1)) x.gone();
  me = me ? await again(me) : await start(Object.keys(LOCKS).find((k) => LOCKS[k] === W.nolocks)); empty(me, 'loaded'); me = await again(me); empty(me, 'loaded once more'); me.gone();
  off += DAY; const E = await person(); await E.rest(10); empty(E, 'a day later'); E.gone();
};

for (const locks of NONE) {
  test(`tab 1 hears, and sends it all: tab 2 is empty, also loaded; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); await A.send(); await settled(A, B); sent(MORE); empty(B); await nothing(A, B); });
  test(`tab 1 sends it all before it hears; ${locks}`, async () => { const {A, B} = await moment(locks); await A.send(); await settled(A, B); hears(A); await settled(A, B); sent(MORE); empty(B); await nothing(A, B); });
  test(`both are gone, and no tab opens the bot for a day; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); await A.send(); await settled(A, B); A.gone(); B.gone(); off += DAY; const E = await start(locks); empty(E); E.gone(); });
  test(`tab 2 is closed before tab 1 sends; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); B.gone(); await A.send(); await settled(A); sent(MORE); A.gone(); await nothing(); });
  test(`tab 2 is killed before tab 1 sends; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); B.gone(true); await A.send(); await settled(A); sent(MORE); A.gone(); const C = await start(locks); empty(C); const E = await again(C); empty(E, 'loaded'); E.gone(); });
  test(`tab 2 is at another bot as tab 1 sends; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); await B.open('bo'); await A.send(); await settled(A, B); A.gone(); await B.open('ada'); empty(B); await nothing(B); });
  test(`tab 1 pauses twice, and writes on each time; ${locks}`, async () => { const {A, B} = await moment(locks); off += 55_000; await A.ask(`${MORE} and when`); hears(A); await settled(A, B); await A.send(); await settled(A, B); sent(`${MORE} and when`); await nothing(A, B); });
  test(`tab 1 sends just what tab 2 has; ${locks}`, async () => { const A = await start(locks); await A.look(['north']); await A.ask(Q); off += MIN; W.lag.add(A.t); const B = await start(locks); await A.send(); await settled(A, B); hears(A); await settled(A, B); sent(Q); empty(B); await nothing(A, B); });
  test(`tab 1 is refused, is loaded, and sends it then; ${locks}`, async () => {
    const {A, B} = await moment(locks); hears(A); await settled(A, B); server.next = ['refuse']; await A.send(); await settled(A, B); has(B, [Q], 1, 'it did not go'); const A2 = await again(A); await settled(A2, B);
    assert.ok(A2.box.text.includes(MORE)); await A2.enter(); await settled(A2, B); assert.equal(server.ran.length, 1); await settled(B); const was = [words(B), B.box.pictures.length]; const B2 = await again(B); assert.ok(!(B2.box.pictures.length && !words(B2).length), `no picture alone: ${JSON.stringify([was, words(B2), B2.box.pictures])}`); A2.gone(); B2.gone();
  });
  test(`three tabs; ${locks}`, async () => { const {A, B} = await moment(locks), C = await start(locks); hears(A); await settled(A, B, C); await A.send(); await settled(A, B, C); empty(B); empty(C); C.gone(); await nothing(A, B); });

  test(`tab 2 is closed before tab 1 sends, and no tab opens the bot for a day: no picture stands alone; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); B.gone(); await A.send(); await settled(A); A.gone(); off += DAY; const E = await start(locks); assert.ok(!E.box.pictures.length || words(E).length, JSON.stringify(E.box)); E.gone(); });
  for (const how of ['killed', 'closed']) test(`tab 2 is ${how} before tab 1 sends, which hears late: the next tab has nothing, as before; ${locks}`, async () => { const {A, B} = await moment(locks); B.gone(how === 'killed'); await A.send(); await settled(A); hears(A); await settled(A); A.gone(); const C = await start(locks); empty(C); C.gone(); });
  test(`tab 1 is refused and loaded, and tab 2 is closed before it sends it then; ${locks}`, async () => {
    const {A, B} = await moment(locks); hears(A); await settled(A, B); server.next = ['refuse']; await A.send(); await settled(A, B); const A2 = await again(A); await settled(A2, B); B.gone(); await A2.enter(); await settled(A2); A2.gone(); off += MIN; const C = await start(locks); assert.ok(!C.box.pictures.length || words(C).length, `no picture alone: ${JSON.stringify(C.box)}`); C.gone();
  });

  // ── What stays ──
  test(`a third tab's person wrote on from what tab 2 has: it stays there with its picture; ${locks}`, async () => {
    const {A, B} = await moment(locks); let C = await start(locks); has(C, [Q], 1); await C.type(`${Q}, I wonder`); await settled(C); hears(A); await settled(A, B); await A.send(); await settled(A, B, C); empty(B); has(C, [`${Q}, I wonder`], 1);
    assert.deepEqual(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.let.')), [], 'the picture stands in a box, and is not noted as gone'); A.gone(); B.gone(); C = await again(C, true); has(C, [`${Q}, I wonder`], 1, 'killed'); C = await again(C); has(C, [`${Q}, I wonder`], 1, 'loaded'); C.gone();
  });
  for (const heard of [true, false]) test(`tab 2's person wrote on: it stays there with its picture${heard ? '' : ', also as tab 1 hears late'}; ${locks}`, async () => {
    const {A, B} = await moment(locks); await B.type(`${Q}, I wonder`); await settled(B); if (heard) hears(A), await settled(A, B); await A.send(); await settled(A, B); hears(A); await settled(A, B); has(B, [`${Q}, I wonder`], 1);
    A.gone(); let C = await again(B); has(C, [`${Q}, I wonder`], 1, 'loaded'); C = await again(C, true); has(C, [`${Q}, I wonder`], 1, 'killed'); C.gone(); off += DAY; const E = await person(); await E.rest(10); has(E, [`${Q}, I wonder`], 1, 'a day later'); E.gone();
  });
  test(`the same, and tab 2 is killed before tab 1 hears of it; ${locks}`, async () => { const {A, B} = await moment(locks); await B.type(`${Q}, I wonder`); await settled(B); B.gone(true); await A.send(); await settled(A); hears(A); await settled(A); A.gone(); off += MIN; const C = await start(locks); has(C, [`${Q}, I wonder`], 1); const E = await again(C); has(E, [`${Q}, I wonder`], 1, 'loaded'); E.gone(); });
  test(`what tab 2's person writes after the words left is there alone; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); await A.send(); await settled(A, B); empty(B); await B.type(D); await settled(B); const C = await again(B); has(C, [D], 0); C.gone(); A.gone(); });
  test(`tab 1 is refused: tab 2 has its words and their picture still, also loaded; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); server.next = ['refuse']; await A.send(); await settled(A, B); has(B, [Q], 1); const C = await again(B); assert.ok(words(C).includes(Q)); assert.equal(C.box.pictures.length, 1); C.gone(); A.gone(); });
  test(`tab 1 has no answer: tab 2 has its words and their picture still; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await settled(A, B); server.next = ['lost']; await A.send(); await settled(A, B); assert.match(A.viewer.line ?? '', MAY); has(B, [Q], 1); const C = await again(B); assert.ok(words(C).includes(Q)); assert.ok(C.box.pictures.length); C.gone(); A.gone(); });
  test(`a draft with a picture of tab 1's own box is on its way from tab 2, and is refused: it is there with its picture, also as tab 2 is killed; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); await A.shut(); has(A, [Q], 1); off += MIN; const B = await start(locks); has(B, [Q], 1); let go; server.next = [() => new Promise((ok) => { go = ok; })]; await B.enter(false); await settled(A, B); assert.equal(server.asked.length, 1);
    go('refuse'); await settled(A, B); has(B, [Q], 1); B.gone(true); A.gone(); off += MIN; const C = await start(locks); has(C, [Q], 1); C.gone();
  });
  test(`tab 1 sends something else: tab 2 has its words and their picture still; ${locks}`, async () => { const {A, B} = await moment(locks, D); hears(A); await settled(A, B); await A.send(); await settled(A, B); has(B, [Q], 1); const C = await again(B); has(C, [Q], 1); C.gone(); A.gone(); });
  // Not just that picture went: what tab 2 has was neither sent nor taken out there.
  test(`tab 1 takes the picture out, and sends the words only: tab 2 has its words and their picture still; ${locks}`, async () => {
    const {A, B} = await moment(locks); hears(A); await settled(A, B); await A.shut(); await settled(A, B); assert.ok(A.box.text.includes(MORE)); await pictures(A, () => []); await A.enter(); await settled(A, B); assert.equal(server.ran.length, 1); assert.deepEqual(server.asked.at(-1).refs ?? [], []);
    has(B, [Q], 1); const C = await again(B); has(C, [Q], 1, 'loaded'); C.gone(); A.gone();
  });
  for (const heard of [true, false]) test(`tab 1 sends the words with another picture: tab 2 has its words and their picture still${heard ? '' : ', also as tab 1 hears late'}; ${locks}`, async () => {
    const {A, B} = await moment(locks); if (heard) hears(A), await settled(A, B); await A.step(1); await A.ask(MORE); await A.send(); await settled(A, B); hears(A); await settled(A, B); sent(MORE); has(B, [Q], 1); assert.match(B.box.pictures[0], /north/);
    const C = await again(B); has(C, [Q], 1, 'loaded'); C.gone(); A.gone(); off += MIN; const E = await start(locks); assert.ok(words(E).includes(Q)); assert.ok(E.box.pictures.some((p) => /north/.test(p))); E.gone();
  });
  for (const heard of [true, false]) test(`the same picture is added by hand in tab 2 before tab 1 sends it: all of it stays there${heard ? '' : ', also as tab 1 hears late'}; ${locks}`, async () => {
    const {A, B} = await moment(locks); await pictures(B, (all) => [...all, HAND]); if (heard) hears(A), await settled(A, B); await A.send(); await settled(A, B); hears(A); await settled(A, B); has(B, [Q], 2);
    const C = await again(B); has(C, [Q], 2, 'loaded'); C.gone(); A.gone(); off += DAY; const E = await person(); await E.rest(10); has(E, [Q], 2, 'a day later'); E.gone();
  });
  test(`the same picture is added by hand in tab 2 after the words left: it stays, and the other does not come back; ${locks}`, async () => {
    const {A, B} = await moment(locks); hears(A); await settled(A, B); await A.send(); await settled(A, B); empty(B); await pictures(B, (all) => [...all, HAND]); has(B, [], 1); let C = await again(B); has(C, [], 1, 'loaded'); C = await again(C); has(C, [], 1, 'once more'); C.gone(); A.gone();
  });
}
test('with locks: tab 1 writes on and sends it all, and tab 2 has nothing, as before', async () => { const A = await start('with locks'); await A.look(['north']); await A.ask(Q); off += MIN; const B = await start('with locks'); await A.ask(MORE); await A.send(); await settled(A, B); sent(MORE); empty(B); const C = await again(B); empty(C); C.gone(); A.gone(); });
