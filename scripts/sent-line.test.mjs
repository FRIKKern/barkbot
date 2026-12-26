// A browser that has no room does not say "can't keep" of words that were sent from another tab, nor asks for them to be sent (app/src/chat/draft-kept.ts `stands`, own-draft.ts `partIn`,
// outbox.ts `partHere`). In doubt it says so still. The real page (lib/viewer-page.mjs); what a person can't be brought to do there is on lib/tabs.mjs's `writer`.
import assert from 'node:assert/strict';
import {after, test} from 'node:test';
import {W, reset, server, sleep, writer} from './lib/tabs.mjs';
import {BIG, CANT, LINE, LONG, dice, full, roomy, times} from './lib/kept-orders.mjs';
import {person} from './lib/viewer-page.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const S = 'can you come to the meeting on Friday', SEND = 'Send it before you load the page again.';
const IT = 'This was sent from another tab. Look in the conversation before sending it again.', PART = 'Some of this was sent already. Look in the conversation before sending it.';
const ROOMS = [null, 0, 40, 100, 200, 300, 500, 800], room = (n) => (n === null ? roomy() : full(n));
const ownOf = (t) => import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href);
/** A wrote it, B corrected it back to just that and sent it; A shows it still. */
const sentThere = async (n, how) => { reset(); const a = await person(); await a.type(S); if (how) { server.next = [how]; await a.enter(); } const b = await person(); assert.equal(b.box.text, S); await b.type(`${S}?`); await b.type(S); room(n); await b.enter(); await a.rest(20); assert.equal(server.ran.length, 1); return {a, b}; };
/** B wrote it, A wrote on from it, and B sent it. */
const partSent = async () => { reset(); const b = await person(); await b.type(S); const a = await person(); await a.type(`${S} at noon`); await b.enter(); await a.rest(20); assert.equal(a.box.line, PART); return {a, b}; };

for (const n of ROOMS) test(`sent from another tab, ${n ?? 'plenty'} letters of room: this one does not say that it can't be kept, whatever is written there next`, async () => {
  const {a, b} = await sentThere(n), first = a.box.line;
  if (n === null || n >= 200) assert.equal(first, IT);
  for (const next of ['and the next thing', BIG, '']) { await b.type(next); await a.rest(20); assert.deepEqual([a.box.text, a.box.line], [S, first], next.slice(0, 20)); }
});
test('the same of a message that came back to its box', async () => {
  const {a, b} = await sentThere(null, 'refuse');
  for (const next of ['and the next thing', '']) { await b.type(next); await a.rest(20); assert.equal(a.box.text, S); assert.ok(a.box.line.includes(IT), a.box.line); assert.equal(times(a.box.line), 0, a.box.line); }
});
test('one letter more, and no room for it: it is not what was sent, so the line stands', async () => {
  const {a, b} = await sentThere(null); await b.type('and the next thing'); W.quota = () => true;
  await a.type(`${S}!`); assert.equal(times(a.box.line), 1); await a.type(`${S}! ${BIG}`); assert.equal(times(a.box.line), 1);
  roomy(); await a.type(`${S}! Bye`); assert.equal(times(a.box.line), 0);
});
for (const how of ['refuse', 'lost']) test(`${how}: B's message was not taken, so nothing says that it was, and A's words are kept or the line stands`, async () => {
  for (const n of ROOMS) {
    reset(); const a = await person(); await a.type(S); const b = await person(); await b.type(`${S}?`); await b.type(S); room(n); server.next = [how]; await b.enter(); await a.rest(20); await b.type('and the next thing'); await a.rest(20);
    const {text, line} = a.box; assert.equal(text, S); assert.ok(!line?.includes(IT)); b.gone(true); roomy(); const next = await a.again(true);
    assert.equal(times(line), next.box.text.includes(S) ? 0 : 1, `${n}: ${line}`);
  }
});
test('its row went with no word that it was sent (it moved, its message is on its way, or a later one was sent): in doubt the line stands', async () => {
  const t = await (reset(), writer()), {notKept} = await ownOf(t); t.write(LONG, []); await sleep(10); const {id} = t.m.box, page = t.o.thisPage();
  for (const [said, not] of [[{id, how: 'gone'}, true], [{id, how: 'gone', sent: true}, false], [{id: 'another', how: 'gone', sent: true}, true], [{id, how: 'sent'}, true]]) for (const of of [page, id]) {
    roomy(); t.write(LONG, []); t.m.box.id = id; await t.d.hold('ada', {...t.m.box}, {maybe: '', beside: (x) => x}); assert.equal(notKept('ada'), false);
    t.ls.removeItem(`barkbot.old.ada.${page}`); t.ls.removeItem(`barkbot.old.ada.${id}`); t.ls.setItem(`barkbot.old.ada.${of}`, JSON.stringify(said)); if (of === id || said.how === 'sent' || said.id !== id) t.ls.removeItem(`barkbot.own.ada.${page}`);
    t.ls.setItem('barkbot.draft.ada', 'of another'); t.fire('storage', {key: 'barkbot.draft.ada', newValue: 'of another'}); assert.equal(notKept('ada'), not, JSON.stringify([said, of === page]));
  }
});

for (const n of ROOMS) test(`some of it was sent, ${n ?? 'plenty'} letters of room: it says so as long as that stands there, and never asks for it to be sent`, async () => {
  const {a} = await partSent(); room(n);
  for (const x of ['at noon, or', `at noon, or ${LONG}`, `at noon, or ${BIG}`, `at noon, or ${BIG}, bye`]) {
    await a.type(`${S} ${x}`); assert.ok([PART, `${PART} ${CANT}`].includes(a.box.line), `${x.slice(0, 30)}: ${a.box.line}`);
  }
  const {text, line} = a.box; roomy(); const next = await a.again(true); assert.equal(times(line), next.box.text === text ? 0 : 1, 'true, and only then');
});
test('what was sent is taken out, and the browser is full: the rest is to be sent, and it says so; put back, not', async () => {
  const {a} = await partSent(); W.quota = () => true; await a.type(`${S} ${BIG}`); assert.equal(a.box.line, `${PART} ${CANT}`);
  await a.type(BIG); assert.equal(a.box.line, LINE); await a.type(`${S} ${BIG}`); assert.equal(a.box.line, `${PART} ${CANT}`);
  await a.type(''); assert.equal(a.box.line, null); await a.type(`${S} ${BIG}`); assert.equal(a.box.line, LINE, 'a new draft, that reads the same');
});
test('another bot and back: it is said of its own words only', async () => {
  const {a} = await partSent(); W.quota = () => true; await a.type(`${S} ${BIG}`); await a.open('bo'); await a.type(`${S} ${BIG}`); assert.equal(a.box.line, LINE);
  await a.open('ada'); assert.equal(a.box.line, `${PART} ${CANT}`);
});
test('a file of it was sent: the same, by the file', async () => {
  reset(); const f = {id: 'f', name: 'note.txt', size: '3B', data: 'bm8='}, b = await writer(); b.write('', [f]); await sleep(30); const a = await writer(); await sleep(10); a.write('look', [f]); await sleep(20); b.write('here is the note', [f]); await sleep(10); await b.send('ok'); await sleep(30); assert.equal(a.says(), PART);
  W.quota = () => true; const {notKept} = await ownOf(a); a.write(`look ${BIG}`, [f]); await sleep(20); assert.equal(notKept('ada'), true); assert.equal(a.says(), PART); a.write(`look ${BIG}`, []); await sleep(20); assert.equal(a.says(), undefined);
});
test('a day after, it says nothing of it', async () => {
  const {a} = await partSent(), real = Date.now; W.quota = () => true; await a.type(`${S} ${BIG}`);
  try { Date.now = () => real() + 25 * 3600e3; await a.type(`${S} ${BIG} Bye`); assert.equal(a.box.line, LINE); } finally { Date.now = real; }
});

// Made orders, always the same ones: two or three tabs, little room or none. Words that a load would lose, and that were not sent, never stand with no line; nor is it asked to send what the page says was sent.
const WORDS = [S, LONG, 'and the keys to the back door', 'no, the other one'];
for (let seed = 0; seed < 36; seed++) test(`made order ${seed}`, async () => {
  reset(); const d = dice(seed * 7 + 3), pick = (all) => all[Math.floor(d() * all.length)], tabs = [await person()]; await tabs[0].type(S); while (tabs.length < 2 + (seed % 2)) tabs.push(await person());
  if (seed % 4 < 2) full(pick([0, 40, 100, 200, 300])); else full(pick([500, 800, 1500]));
  for (let i = 0; i < 9; i++) {
    const me = pick(tabs), what = pick(['on', 'on', 'back', 'new', 'big', 'empty', 'send', 'send', 'refuse']), {text} = me.box;
    if (what === 'on') await me.type(`${text} ${pick(WORDS)}`.trim()); else if (what === 'back') { await me.type(`${text}?`); await me.type(text); } else if (what === 'new') await me.type(pick(WORDS)); else if (what === 'big') await me.type(`${text} ${BIG}`.trim()); else if (what === 'empty') await me.type('');
    else { server.next = [what === 'send' ? 'ok' : what]; await me.enter(); server.next = []; }
    for (const t of tabs) await t.rest(8);
    for (const {box: {line}} of tabs) assert.ok(!line?.includes(SEND) || !/ook in the conversation before sending/.test(line), line);
  }
  const had = tabs.map((t) => t.box); for (const t of tabs) t.gone(true); roomy(); const {box: next} = await person();
  for (const {text, line} of had) if ([...WORDS, BIG].some((x) => text.includes(x) && !next.text.includes(x)) && !server.ran.some((r) => r.content === text)) assert.equal(times(line), 1, JSON.stringify({text, line, next: next.text}));
});
