// Messages from Enter until they are taken (app/src/chat/outbox.ts): what a page keeps, what the next page of the same
// browser finds, and what a box holds once words come back to it. Node only: a stand-in for the browser's storage; the
// store for pictures and files is a map. That the page uses it so is scripts/lib/keep-words.mjs.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const files = (globalThis.__outFiles = new Map());
const KEPT = `const m = globalThis.__outFiles; export const keepOut = async (id, pictures, files) => void m.set(id, {pictures, files}), readOut = async (id) => m.get(id) ?? null, forgetOut = async (id) => void m.delete(id)`;
registerHooks({ resolve: (name, context, next) => (name === './waiting-kept' ? next('data:text/javascript,' + encodeURIComponent(KEPT), context) : next(name, context)) });

class Storage { setItem(k, v) { this[k] = String(v); } getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; } removeItem(k) { delete this[k]; } }
const localStorage = new Storage();
globalThis.window = { localStorage };
const locks = new Set();
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: async (name) => void locks.add(name), query: async () => ({ held: [...locks].map((name) => ({ name })) }) } } });
/** A page of its own: the module anew, as after a reload. The page before it is gone unless `open`. */
let n = 0;
const page = async (open = false) => { if (!open) locks.clear(); return import(`../app/src/chat/outbox.ts?page=${++n}`); };
const tick = () => new Promise((r) => setImmediate(r));
const fresh = () => { files.clear(); locks.clear(); for (const k of Object.keys(localStorage)) delete localStorage[k]; };

const ADA = 'ada', BEA = 'bea', MAYBE = 'This one may have been sent, but again is safe.';
const PIC = { name: 'dot.png', data: 'cGlj' }, NOTE = { name: 'note.txt', size: '7B', data: 'bm90ZQ==' };
const held = (text, pictures = [], waiting = []) => ({ text, pictures, files: waiting });
const EMPTY = held('');
const beside = (line) => `beside: ${line}`;

test('from Enter a message is kept with its picture and file, and its own bot alone finds it after a reload', async () => {
  fresh();
  const a = await page();
  a.enter(ADA, held('hello', [PIC], [NOTE]), 3);
  assert.equal(a.onTheWay(ADA).length, 1);
  const b = await page();
  assert.deepEqual(b.onTheWay(ADA), []);
  assert.deepEqual(await b.left(BEA, MAYBE, beside), []);
  const [m, more] = await b.left(ADA, MAYBE, beside);
  assert.equal(more, undefined);
  assert.deepEqual(m.held, held('hello', [PIC], [NOTE]));
  assert.match(m.line, /was not sent/, 'it never was on its way');
});

test('one that was on its way itself is said to have maybe gone; one taken is nowhere', async () => {
  fresh();
  const a = await page();
  a.reached(a.enter(ADA, held('perhaps'), 0), 2);
  const gone = a.enter(ADA, held('taken', [PIC]), 0);
  a.reached(gone, 2); a.drop(gone); await tick();
  assert.equal(files.size, 0);
  const left = await (await page()).left(ADA, MAYBE, beside);
  assert.deepEqual(left.map((l) => [l.held.text, l.line]), [['perhaps', MAYBE]]);
});

test('a message on its way in another tab that is still open is that tab\'s', async () => {
  fresh();
  const a = await page();
  a.reached(a.enter(ADA, held('mine'), 0), 2);
  assert.deepEqual(await (await page(true)).left(ADA, MAYBE, beside), []);
  assert.equal((await (await page()).left(ADA, MAYBE, beside)).length, 1);
});

test('back in the box untouched, its words and its line are there after a reload; once the box changes, only the draft is', async () => {
  fresh();
  const a = await page(), o = a.enter(ADA, held('try', [PIC]), 0);
  a.box(o, 'This message was not sent (busy).');
  a.changed(ADA, held('try', [PIC]));
  const b = await page(), [m] = await b.left(ADA, MAYBE, beside);
  const box = b.rejoin([m], held('try', [PIC]), beside);
  assert.deepEqual([box.held, box.line, box.joined], [held('try', [PIC]), 'This message was not sent (busy).', false]);
  b.box(m.out, m.line);
  b.changed(ADA, held('try')); await tick();
  assert.deepEqual(await (await page()).left(ADA, MAYBE, beside), [], 'a picture taken out is not put back');
  assert.equal(files.size, 0);
});

test('words come back before what the box holds, in the order they were sent, and never twice', async () => {
  const { rejoin } = await page();
  const one = { held: held('one', [PIC]), line: 'not sent' }, two = { held: held('two', [], [NOTE]), line: MAYBE };
  assert.deepEqual(rejoin([one, two], held('three'), beside), { held: held('one\ntwo\nthree', [PIC], [NOTE]), line: beside(MAYBE), only: undefined, joined: true });
  assert.deepEqual(rejoin([one], EMPTY, beside), { held: held('one', [PIC]), line: 'not sent', only: undefined, joined: true });
  assert.equal(rejoin([one], held('one\nmore', [PIC]), beside).joined, false);
  // Part of a word is not the words: "ok" is not in "looks ok to me".
  assert.equal(rejoin([{ held: held('ok'), line: 'x' }], held('looks ok to me'), beside).held.text, 'ok\nlooks ok to me');
  assert.deepEqual(rejoin([{ held: held('', [PIC]), line: 'x' }], EMPTY, beside).held, held('', [PIC]));
});

test('its own stored row says it went: the same words, after it left; never an older message with the same words', async () => {
  const { enter, isRow } = await page();
  const o = enter(ADA, held('ok'), 7), at = new Date().toISOString();
  assert.equal(isRow(o, { role: 'user', text: ' ok ', seq: 8, at }), true);
  for (const row of [{ role: 'user', text: 'ok', seq: 7, at }, { role: 'assistant', text: 'ok', seq: 8, at }, { role: 'user', text: 'okay', seq: 8, at }, { role: 'user', text: 'ok', at }, { role: 'user', text: 'ok', seq: 8, at, images: ['x'] }, { role: 'user', text: 'ok', seq: 8, at: '2026-01-01T00:00:00Z' }]) assert.equal(isRow(o, row), false, JSON.stringify(row));
});

test('two tabs of one bot: what one sends leaves the other\'s box; what stands in one\'s box is not taken over or wiped by the other', async () => {
  fresh();
  const a = await page(), b = await page(true);
  // Both show the same draft; tab one sends it. The browser tells tab two, which has it in no box any more.
  const o = a.enter(ADA, held('same draft', [PIC]), 0), key = `barkbot.out.${ADA}.${o.id}`;
  const heard = b.sentElsewhere({ key, oldValue: null, newValue: localStorage.getItem(key) });
  assert.equal(b.holdsOut(heard, held('same draft', [PIC])), true);
  assert.equal(b.holdsOut(heard, held('same draft and more', [PIC])), false, 'other words stay');
  assert.equal(a.sentElsewhere({ key, oldValue: null, newValue: localStorage.getItem(key) }), null, 'not its own');
  a.reached(o, 2);
  assert.equal(b.sentElsewhere({ key, oldValue: '{}', newValue: localStorage.getItem(key) }), null, 'told once, as it leaves');
  assert.deepEqual(await b.left(ADA, MAYBE, beside), [], 'nor does a reload of tab two find it unsent');
  // It fails: back in tab one's box. Tab two, opened now, has the shared draft with its line, and changing it wipes nothing.
  a.box(o, 'not sent'); a.changed(ADA, held('same draft', [PIC]));
  const c = await page(true), left = await c.left(ADA, MAYBE, beside);
  assert.equal(left[0].theirs, true);
  assert.deepEqual(c.rejoin(left, held('same draft', [PIC]), beside), { held: held('same draft', [PIC]), line: 'not sent', only: undefined, joined: false });
  assert.deepEqual(c.rejoin(left, held('mine'), beside).held, held('mine'), 'and it is not put beside other words there');
  c.changed(ADA, held('mine')); await tick();
  // Tab two's own words took the shared draft. Tab one, reloaded, still finds what it had, beside them.
  const again = await page(true); locks.delete([...locks][0]);
  const mine = await (await page(true)).left(ADA, MAYBE, beside);
  assert.deepEqual(again.rejoin(mine.map((m) => ({ ...m, theirs: undefined })), held('mine'), beside).held, held('same draft\nmine', [PIC]));
});

test('two sent within one millisecond stand in the order they were sent', async (t) => {
  fresh();
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const a = await page();
  for (const w of ['one', 'two', 'three']) a.enter(ADA, held(w), 0);
  assert.deepEqual((await (await page()).left(ADA, MAYBE, beside)).map((l) => l.held.text), ['one', 'two', 'three']);
});

test('a page gone before a picture was kept: the words are back, and the line names what is missing', async () => {
  fresh();
  const a = await page();
  a.reached(a.enter(ADA, held('look', [PIC], [NOTE]), 0), 2);
  const [id] = files.keys(); files.set(id, { pictures: [PIC], files: [] });
  const [m] = await (await page()).left(ADA, MAYBE, beside);
  assert.deepEqual([m.held, m.line], [held('look', [PIC]), `${beside(MAYBE)} Not kept, so add again: note.txt.`]);
});

test('a day later its key is not used again, and the line says so', async (t) => {
  fresh();
  const a = await page();
  a.reached(a.enter(ADA, held('perhaps'), 0), 2);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 24 * 3600 * 1000 });
  assert.equal((await (await page()).left(ADA, MAYBE, beside))[0].line, beside(MAYBE));
});

test('storage that is full or blocked: the page itself still has the message', async () => {
  fresh();
  const a = await page();
  localStorage.setItem = () => { throw new Error('full'); };
  try { a.enter(ADA, held('kept here'), 0); assert.equal(a.onTheWay(ADA)[0].held.text, 'kept here'); } finally { delete localStorage.setItem; }
});
