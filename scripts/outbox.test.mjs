// Messages from Enter until they are taken (app/src/chat/outbox.ts, draft-kept.ts, sent-notes.ts): what a page keeps, what
// the next page or another tab of the same browser finds, and what a box holds once words come back to it. Node only: a
// stand-in for the browser's storage and locks; the store for pictures and files is a map that can be made to fail. That the
// page uses it so is scripts/lib/keep-words.mjs and keep-words-same.mjs.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

globalThis.__marks = new Map(); // what a bot's tile says: Draft or not
const store = (globalThis.__store = { all: new Map(), tries: new Map(), fails: false });
const KEPT = `const s = globalThis.__store, some = (w) => w && (w.pictures.length || w.files.length) ? w : null
const put = (k, w) => { if (s.fails) return false; some(w) ? s.all.set(k, w) : s.all.delete(k); return true }
const none = {pictures: [], files: []}, not = (w, ids, keep) => ({pictures: w.pictures.filter((x) => ids.has(x.id) === keep), files: w.files.filter((x) => ids.has(x.id) === keep)})
export const readWaiting = async (id) => { s.reads = (s.reads ?? 0) + 1; if (s.held) await new Promise((r) => s.held.push(r)); return s.all.get(id) ?? null }, readOut = async (id) => s.all.get('out:' + id) ?? null, forgetOut = async (id) => put('out:' + id, none)
export const keepWaiting = async (id, pictures, files, mine) => { if (s.stuck) await new Promise(() => {}); const w = not(s.all.get(id) ?? none, mine, false); const all = {pictures: [...pictures, ...w.pictures], files: [...files, ...w.files]}; globalThis.__marks.set(id, !!some(all)); return put(id, all) }
export const letGoOf = async (id, ids) => put(id, not(s.all.get(id) ?? none, new Set(ids), false))
export const keepOut = async (id, pictures, files) => put('out:' + id, {pictures, files})
export const readTry = async (id) => { if (s.silent) await new Promise(() => {}); return s.fails ? undefined : (s.tries.get(id) ?? null) }, pruneTries = async () => true, keepTry = async (id, t) => !s.fails && !s.noKeep?.(t) && !!s.tries.set(id, { ...structuredClone(t), at: 1 })
export const moveOut = async (bot, id, pictures, files) => put('out:' + id, {pictures, files}) && put(bot, not(s.all.get(bot) ?? none, new Set([...pictures, ...files].map((x) => x.id)), false))`;
registerHooks({ resolve(name, context, next) {
  if (name === './waiting-kept') return next('data:text/javascript,' + encodeURIComponent(KEPT), context);
  if (name === './drafts') return next('data:text/javascript,' + encodeURIComponent(`const k = (b) => 'barkbot.draft.' + b
export const wordsKey = k
export const markWaiting = (b, on) => void globalThis.__marks.set(b, on)
export const beforeMark = () => false // its marks take no room here: line-handed-on.test.mjs has the real one
export const readWords = (b) => window.localStorage.getItem(k(b)), keepWords = (b, w) => { try { w ? window.localStorage.setItem(k(b), w) : window.localStorage.removeItem(k(b)); return true } catch { return false } }`), context);
  // Each page is its own set of modules: ?page= goes on to what they import.
  if (context.parentURL?.includes('/app/src/chat/') && name.startsWith('./')) return next(`${name.replace(/\.ts$/, '')}.ts${new URL(context.parentURL).search}`, context);
  return next(name, context);
} });
class Storage { setItem(k, v) { this[k] = String(v); } getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; } removeItem(k) { delete this[k]; } }
const localStorage = new Storage();
globalThis.window = { localStorage };
const locks = new Set(), queues = new Map();
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: {
  request(name, f) {
    if (name.startsWith('barkbot.page.')) { locks.add(name); return new Promise(() => {}); }
    const turn = (queues.get(name) ?? Promise.resolve()).then(f);
    queues.set(name, turn.catch(() => {}));
    return turn;
  },
  query: async () => ({ held: [...locks].map((name) => ({ name })) }),
} } });
let n = 0;
/** A page of its own, as after a reload. The pages before it are gone unless `open`. */
const page = async (open = false) => {
  if (!open) locks.clear();
  const at = `?page=${++n}`;
  const [outbox, draft, notes] = await Promise.all(['outbox', 'draft-kept', 'sent-notes'].map((f) => import(`../app/src/chat/${f}.ts${at}`)));
  const p = { ...outbox, ...notes, draft, outboxBack: outbox.back };
  /** Opens Ada: what stands in her box. */
  p.start = async (session = S, box) => { const found = await draft.load(ADA, session, box, LINES, () => true); draft.placed(ADA, LINES); draft.drawn(ADA); await tick(); return (p.holds = found ?? outbox.EMPTY); };
  p.type = async (d) => { const h = { ...held(''), id: outbox.newId(), ...d }; const kept = draft.hold(ADA, h, LINES); outbox.changed(ADA, h.id, kept); await kept; await tick(); return h; };
  /** Enter: the message goes and the box is empty. */
  p.send = async (h, went = true, session = S) => { const o = outbox.enter(ADA, h, 0, false, h.line); draft.moving(ADA); o.session = session; if (went) { o.parts ??= { refs: [], images: [], imageNames: [], files: [] }; o.sends = [...o.sends, tried(p, o, session)]; notes.note(o.id, session, o.text, o.parts.refs); outbox.save(o); } const kept = draft.hold(ADA, outbox.EMPTY, LINES); outbox.changed(ADA, '', kept); await kept; await tick(); return o; };
  p.back = async (o, h, line) => { outbox.box(o, line); await draft.hold(ADA, { ...h, id: o.id, line }, LINES); await tick(); };
  return p;
};
/** A message's turn, as the page asks for it. */
const BLIND = 'Another tab is open, and it may have been sent there: look first.';
/** A turn, and a send that asks before it goes; `f` may say how it went (`o.how`), else a reason is a sure no. */
const go = (p, o, session, f) => p.turn(o, session, async (ask) => { const not = await ask(); if (not) return not; o.how = 'out'; const why = await f(); if (o.how === 'out' && why !== null) o.how = 'no'; return why; }, DOUBT);
/** A try on its way. */
const tried = (p, o, session, more = {}) => ({ id: p.newId(), key: o.key, to: p.hashOf(session), at: Date.now(), how: 'out', parts: o.parts, ...more });
const tick = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
const fresh = () => { store.all.clear(); store.tries.clear(); store.fails = false; store.stuck = store.silent = false; store.held = null; store.noKeep = null; locks.clear(); queues.clear(); for (const k of Object.keys(localStorage)) delete localStorage[k]; };
const ADA = 'ada', S = 'session', SAFE = 'It may have been sent, but again is safe.', LOOK = 'It may have been sent: look first.', MAYBE = LOOK;
const DOUBT = { other: LOOK, earlier: LOOK, blind: BLIND };
const LINES = { maybe: MAYBE, beside: (l) => l.replace(SAFE, LOOK) };
const pic = (id) => ({ id, name: 'image.png', data: `data-${id}` }), NOTE = { id: 'note', name: 'note.txt', size: '7B', data: 'bm90ZQ==' };
const held = (text, pictures = [], files = []) => ({ text, pictures, files });
const what = (h) => [h.text, h.pictures.map((p) => p.id).join(), h.files.map((f) => f.id).join()].join('|');

test('from Enter a message is kept with its picture and file; after a reload it is back, whole and still itself', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('hello', [pic('p')], [NOTE])), o = await a.send(h);
  const box = await (await page()).start();
  assert.deepEqual([what(box), box.line, box.id], ['hello|p|note', MAYBE, o.id]);
  assert.equal(o.id, h.id, 'one id: the box\'s is the message\'s');
  const again = await (await page()).start();
  assert.deepEqual([what(again), again.line, again.id], ['hello|p|note', MAYBE, o.id], 'and once more');
});

test('one that never went says it was not sent; one taken is nowhere', async () => {
  fresh();
  const a = await page(); await a.start();
  await a.send(await a.type(held('not yet')), false);
  const gone = await a.send(await a.type(held('taken', [pic('p')])));
  a.took(gone.id); a.drop(gone); await tick();
  const box = await (await page()).start();
  assert.equal(what(box), 'not yet||');
  assert.match(box.line, /was not sent/);
  assert.deepEqual([...store.all.keys()], []);
});

test('the answer to a message about the picture in the viewer is lost, and another goes from the bot\'s own box meanwhile: sent again it goes under its own key, once', async () => {
  fresh();
  const a = await page(); await a.start();
  const keys = [], sends = (o, how) => go(a, o, S, async () => { keys.push([o.text, o.key]); o.how = how; o.parts = { refs: [], images: [], imageNames: [], files: [] }; return how === 'ok' ? null : SAFE; });
  const one = a.enter(ADA, { ...held('one'), id: a.newId() }, 0, true);
  assert.equal(await sends(one, 'safe'), SAFE);
  a.box(one, SAFE, true);
  const two = a.enter(ADA, { ...held('two'), id: a.newId() }, 0);
  assert.equal(await sends(two, 'ok'), null);
  a.took(two.id); a.drop(two);
  const left = a.viewerLeft(ADA, { ...held('one'), id: one.id, line: SAFE }, { id: 'p', name: 'image.png', data: '', ref: 'p' }, LINES.beside);
  assert.deepEqual([left.out.id, left.held.text], [one.id, 'one']);
  const again = a.enter(ADA, left.held, 0);
  assert.equal(await sends(again, 'ok'), null);
  assert.deepEqual(keys.map(([w]) => w), ['one', 'two', 'one']);
  assert.equal(keys[2][1], keys[0][1], 'Barkpark answers it with the first one\'s answer, and runs nothing');
  assert.notEqual(keys[1][1], keys[0][1]);
});

test('two pictures of one name are two: one on its way, the other in the box, and a reload brings both', async () => {
  fresh();
  const a = await page(); await a.start();
  await a.send(await a.type(held('', [pic('one')])));
  await a.type(held('', [pic('two')]));
  const box = await (await page()).start();
  assert.deepEqual([what(box), box.line], ['|one,two|', LOOK]);
});

test('two tabs: a tab that sends its own leaves the other\'s draft, words and picture', async () => {
  fresh();
  const a = await page(); await a.start();
  const b = await page(true); await b.start();
  const mine = await a.type(held('mine', [pic('one')]));
  await b.type(held('theirs', [pic('two')]));
  await a.send(mine);
  const box = await (await page(true)).start();
  assert.equal(what(box), 'theirs|two|');
});

test('a change makes it another message, also when it is changed back; and the browser keeps none of the words it had', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('try')), o = await a.send(h);
  await a.back(o, h, SAFE);
  await a.type({ ...held('tr'), line: LOOK });
  const once = await a.type({ ...held('try'), line: LOOK });
  const box = await (await page()).start();
  assert.deepEqual([box.id, box.line], [once.id, LOOK]);
  assert.notEqual(box.id, o.id);
  const c = await page(); await c.start(); await c.type({ ...held(''), id: '' });
  assert.deepEqual(Object.values({ ...localStorage }).filter((v) => /try|"tr"/.test(v)), []);
});

test('words come back before what the box holds, in the order they were sent, once', async (t) => {
  fresh();
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const a = await page(); await a.start();
  for (const [w, p] of [['one', 'p1'], ['two', 'p2']]) await a.send(await a.type(held(w, [pic(p)])));
  await a.type(held('three'));
  for (const _ of [1, 2]) { const box = await (await page()).start(); assert.deepEqual([what(box), box.line], ['one\ntwo\nthree|p1,p2|', LOOK]); }
});

test('its rows say it went only when they cannot be another\'s', async () => {
  fresh();
  const a = await page(); await a.start();
  const at = () => new Date().toISOString(), row = (seq, more = {}) => ({ role: 'user', text: ' ok ', seq, at: at(), ...more });
  const first = await a.send(await a.type(held('ok'))); a.took(first.id); a.drop(first);
  const o = await a.send(await a.type(held('ok')));
  assert.equal(a.sure(o, [row(2)], S), false, 'the row may be the first one\'s');
  assert.equal(a.sure(o, [row(2), row(3)], S), true);
  for (const other of ['another', null]) assert.equal(a.sure(o, [row(2), row(3)], other), false, 'the rows are of another conversation');
  for (const bad of [{ role: 'assistant' }, { text: 'okay' }, { seq: undefined }, { images: ['x'] }, { at: '2026-01-01T00:00:00Z' }]) assert.equal(a.sure(o, [row(2), row(3, bad)], S), false, JSON.stringify(bad));
  // Pictures go by Barkpark's own ids.
  const p = a.enter(ADA, { ...held('', [pic('b')]), id: a.newId() }, 0);
  p.parts = { refs: ['B'] }; p.sends = [tried(a, p, S)];
  assert.equal(a.sure(p, [row(4, { text: '', images: ['A'] })], S), false);
  assert.equal(a.sure(p, [row(4, { text: '', images: ['B'] })], S), true);
});

test('Enter on one message in two tabs: the second waits for the first, and does not go when that did', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('once')), o = await a.send(h, false);
  await a.back(o, h, 'not sent');
  const b = await page(true), box = await b.start();
  assert.equal(box.id, o.id);
  const one = a.enter(ADA, { ...h, id: o.id }, 0), two = b.enter(ADA, box, 0);
  let ran = 0;
  const once = (p, m) => go(p, m, S, async () => { ran++; await tick(); p.took(m.id); return null; });
  assert.deepEqual(await Promise.all([once(a, one), once(b, two)]), [null, null]);
  assert.equal(ran, 1);
  assert.equal(b.enter(ADA, box, 0), 'taken', 'nor later');
  // What the browser tells the other tab, both ways.
  const entered = { key: `barkbot.out.ada.${o.id}`, newValue: JSON.stringify(one) }, c = await page(true);
  assert.deepEqual([c.goingIn(entered), c.goingIn(entered)], [o.id, null], 'once');
  assert.equal(a.goingIn(entered), null, 'not its own');
  assert.equal(b.goingIn(entered), null, 'its person pressed Enter since');
  assert.equal(b.takenIn({ key: `barkbot.went.${o.id}`, newValue: localStorage.getItem(`barkbot.went.${o.id}`) }), o.id);
});

test('the second tab goes on with the key and the stored files the first tab\'s try had', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('look', [pic('p')])), o = await a.send(h, false);
  await a.back(o, h, 'not sent');
  const b = await page(true), box = await b.start(), one = a.enter(ADA, { ...h, id: o.id }, 0), two = b.enter(ADA, box, 0);
  const first = go(a, one, S, async () => { Object.assign(one, { key: 'next', parts: { refs: ['P'] } }); a.save(one); return 'failed'; });
  await go(b, two, S, async () => { assert.deepEqual([two.key, two.parts], ['next', { refs: ['P'] }]); return null; });
  assert.equal(await first, 'failed');
});

test('a message on its way in another open tab is that tab\'s, till that tab is gone', async () => {
  fresh();
  const a = await page(); await a.start();
  await a.send(await a.type(held('mine')));
  assert.equal(what(await (await page(true)).start()), '||');
  assert.equal(what(await (await page()).start()), 'mine||');
});

test('a picture lost with its page: the words are back, the line names it and never says again is safe', async () => {
  fresh();
  const a = await page(); await a.start();
  const o = await a.send(await a.type(held('look', [pic('p')], [NOTE])));
  store.all.set(`out:${o.id}`, { pictures: [], files: [NOTE] });
  const box = await (await page()).start();
  assert.deepEqual([what(box), box.line], ['look||note', `${LOOK} Not kept, so add again: image.png.`]);
  assert.notEqual(box.id, o.id, 'without it, it is another message');
});

test('a day later, or in another conversation, its key does not hold, and the line says to look first', async (t) => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('perhaps')), o = await a.send(h);
  const other = await (await page()).start('another'); // read as in another conversation
  assert.deepEqual([other.text, other.line], ['perhaps', LOOK]);
  fresh();
  const b = await page(); await b.start();
  const h2 = await b.type(held('perhaps')), o2 = await b.send(h2);
  o2.sends[0].how = 'safe'; await b.back(o2, h2, SAFE);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 23.5 * 3600 * 1000 });
  const key = o2.key, late = b.enter(ADA, { ...h2, id: o2.id }, 0);
  assert.equal(await go(b, late, S, assert.fail), LOOK, 'the page was left open: it does not go before the person has looked');
  b.box(late, LOOK);
  const now = b.enter(ADA, { ...h2, id: o2.id }, 0);
  await go(b, now, S, async () => { assert.notEqual(now.key, key); return null; });
});

test('storage full at Enter: the kept draft stays till the answer; taken, it goes', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('no room', [pic('p')]));
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = () => { throw new Error('full'); }; store.fails = true;
  const o = await a.send(h);
  assert.equal(what(await (await page(true)).start()), 'no room|p|', 'another page, or a reload, has it');
  Storage.prototype.setItem = set; store.fails = false;
  a.took(o.id); a.drop(o); a.draft.again(ADA, LINES); await tick();
  assert.equal(what(await (await page()).start()), '||');
});

test('words typed before the kept draft is read write over nothing', async () => {
  fresh();
  const a = await page(); await a.start(); await a.type(held('kept'));
  const b = await page();
  const reading = b.draft.load(ADA, S, undefined, LINES, () => true);
  void b.draft.hold(ADA, { ...held('typed'), id: 'x' }, LINES);
  assert.equal(what(await reading), 'kept||');
  assert.equal(localStorage.getItem('barkbot.draft.ada'), 'kept');
});

test('what an earlier BarkBot kept, words and all, is gone; the same words in the box say to look first', async () => {
  fresh();
  localStorage.setItem('barkbot.draft.ada', 'from before');
  localStorage.setItem('barkbot.key.k1', JSON.stringify({ sessionId: S, content: 'from before', key: 'k1', at: Date.now() - 1000 }));
  const a = await page(); a.prune();
  assert.equal(Object.keys(localStorage).some((k) => k.startsWith('barkbot.key.')), false);
  assert.equal(Object.entries({ ...localStorage }).some(([k, v]) => k !== 'barkbot.draft.ada' && v.includes('from before')), false);
  assert.equal((await a.start()).line, LOOK);
});

test('one that failed on Barkpark\'s own 5xx, tried again, and the page gone: the line says to look first', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('did it run')), o = await a.send(h);
  o.sends[0].how = 'look'; await a.back(o, h, LOOK);
  await a.send({ ...h, id: o.id });
  assert.equal((await (await page()).start()).line, LOOK);
});

test('what a bot\'s box had kept is shown as soon as it is read, also when the store is slow to write', async () => {
  for (const joined of [false, true]) {
    fresh();
    const a = await page(); await a.start();
    if (joined) await a.send(await a.type(held('sent')));
    await a.type(held('', [pic('p')]));
    store.stuck = true;
    const shown = await Promise.race([(await page()).start(), tick().then(tick).then(() => null)]);
    assert.equal(shown && what(shown), joined ? 'sent|p|' : '|p|');
  }
});

test('a store stuck in one tab keeps the next one waiting two seconds at most', async (t) => {
  fresh();
  const a = await page(); await a.start(); await a.send(await a.type(held('sent')));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  store.stuck = true;
  assert.equal(what(await (await page()).start()), 'sent||');
  store.stuck = false;
  const next = (await page(true)).start();
  await tick();
  t.mock.timers.tick(2000);
  assert.equal(what(await next), 'sent||');
});

test('a message two tabs held, and the tab it failed in closed: taken out of the box in the other, it does not come back', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('no more')), o = await a.send(h, false);
  await a.back(o, h, 'not sent');
  const b = await page(true); await b.start();
  locks.delete([...locks][0]); // the first tab is closed
  await b.type({ ...held(''), id: '' });
  assert.equal(what(await (await page()).start()), '||');
});

test('and while that tab is open, what stands in its box is kept', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('still mine')), o = await a.send(h, false);
  await a.back(o, h, 'not sent');
  const b = await page(true); await b.start();
  await b.type({ ...held(''), id: '' });
  assert.equal(what(await (await page()).start()), 'still mine||');
});

test('a message that came back beside words in the box: once the box is empty, the tile says Draft no more', async () => {
  fresh();
  const a = await page(); await a.start();
  const o = await a.send(await a.type(held('sent')));
  const typed = await a.type(held('typed since'));
  a.outboxBack(o, 'not sent');
  a.draft.returned(ADA);
  assert.equal(globalThis.__marks.get(ADA), true);
  await a.start(S, typed);
  await a.type({ ...held(''), id: '' });
  assert.equal(globalThis.__marks.get(ADA), false);
});

test('a tile that says Draft for a message that is there no more says so till its bot is opened, not longer', async () => {
  fresh();
  globalThis.__marks.set(ADA, true);
  await (await page()).start(); await tick();
  assert.equal(globalThis.__marks.get(ADA), false);
});

test('the viewer closed over two messages that failed there: both stand once in the bot\'s box, with each picture once', async () => {
  fresh();
  const a = await page(); await a.start();
  const P = pic('p'), fail = async (text) => { const o = a.enter(ADA, { ...held(text, [P]), id: a.newId() }, 0, true); await tick(); a.box(o, 'not sent', true); return o; };
  await fail('one'); await fail('two');
  const now = a.viewerLeft(ADA, { ...held('one\ntwo'), id: a.newId(), line: 'not sent' }, P, LINES.beside);
  assert.equal(what(now.held), 'one\ntwo|p|');
  a.outboxBack(now.out, 'not sent'); await tick();
  assert.equal(what(await a.start()), 'one\ntwo|p|');
});

const no = () => new DOMException('The request was denied.', 'SecurityError');
/** The ways a browser can be without Web Locks: `locks` for its navigator. */
const REFUSING = {
  'has no locks': undefined,
  'throws for a lock': { request() { throw no(); }, query() { throw no(); } },
  'refuses a lock': { request: async () => { throw no(); }, query: async () => { throw no(); } },
  'refuses a lock late': { request: () => new Promise((_, bad) => setTimeout(() => bad(no()), 20)), query: async () => { throw no(); } },
  'refuses a lock, and names none held': { request: async () => { throw no(); }, query: async () => ({ held: [] }) },
};
const withLocks = async (value, f) => { const was = navigator.locks; navigator.locks = value; try { await f(); } finally { navigator.locks = was; } };
for (const [name, value] of Object.entries(REFUSING)) {
  test(`a browser that ${name}: a message goes, once, and what came of it is answered`, () => withLocks(value, async () => {
    fresh();
    const p = await page();
    const m = await p.send(held('hello'), false);
    let ran = 0;
    assert.equal(await go(p, m, S, async () => { ran++; return 'why not'; }), 'why not');
    assert.equal(ran, 1);
    await assert.rejects(go(p, m, S, async () => { ran++; throw Error('its own'); }), /its own/);
    assert.equal(ran, 2, 'and a failure of its own is not tried again');
  }));
  test(`a browser that ${name}: a kept draft is in its box when the page opens`, () => withLocks(value, async () => {
    fresh();
    const p = await page(); await p.start(); await p.type(held('hello'));
    assert.equal((await (await page()).start()).text, 'hello');
  }));
  test(`a browser that ${name}: a message on its way in another tab is not sent from here, and its line says to look first, once`, () => withLocks(value, async () => {
    fresh();
    const a = await page(); await a.start(); const h = await a.type(held('hello'));
    const b = await page(true); await b.start(); assert.equal(b.holds.id, h.id);
    const one = await a.send(h), two = await b.send(b.holds, false);
    let ran = 0;
    const sends = async () => { ran++; return null; };
    assert.equal(await go(b, two, S, sends), LOOK);
    assert.deepEqual([ran, two.key], [0, one.key]);
    await b.back(two, b.holds, LOOK);
    const again = await b.send(b.holds, false);
    assert.equal(await go(b, again, S, sends), null);
    assert.equal(ran, 1, 'its person was told, and pressed Enter again');
  }));
  test(`a browser that ${name}: a message on its way in another tab is not in the box of the next one`, () => withLocks(value, async () => {
    fresh();
    const a = await page(); await a.start(); await a.send(await a.type(held('hello')));
    const b = await page(true);
    assert.equal((await b.start()).text, '');
  }));
}
test('without locks, a page that goes says so: its message is in the box of the next one at once', () => withLocks(undefined, async () => {
  fresh();
  const heard = {}; window.addEventListener = (kind, f) => { (heard[kind] ??= []).push(f); };
  try {
    const a = await page(); await a.start(); await a.send(await a.type(held('hello')));
    assert.equal((await (await page()).start()).text, '', 'control: while it is open');
    heard.pagehide[0]();
    assert.equal((await (await page()).start()).text, 'hello');
  } finally { delete window.addEventListener; }
}));
for (const [name, value] of [['has no locks', undefined], ['refuses a lock, and names those held before', { request: async () => { throw no(); }, query: async () => ({ held: [] }) }]]) test(`a browser that ${name}: a message whose files take minutes is still on its way in its tab`, (c) => withLocks(value, async () => {
  c.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_800_000_000_000 });
  fresh();
  const a = await page(); await a.start();
  const m = await a.send(await a.type(held('hello')), false);
  let done; void a.turn(m, S, () => new Promise((ok) => (done = ok)), DOUBT);
  for (let i = 0; i < 10; i++) { await tick(); c.mock.timers.tick(20_000); }
  assert.equal((await (await page(true)).start()).text, '');
  done('Not sent.'); await tick();
  const kept = localStorage.getItem(`barkbot.out.ada.${m.id}`);
  c.mock.timers.tick(100_000);
  assert.equal(localStorage.getItem(`barkbot.out.ada.${m.id}`), kept, 'and then it says so no more');
  assert.equal((await (await page()).start()).text, 'hello', 'control: once it is over, and its page gone');
}));
test('without locks, and the clock set back since: a message of a page that is gone is in the box', () => withLocks(undefined, async () => {
  fresh();
  const a = await page(); await a.start(); await a.send(await a.type(held('hello')));
  const was = Date.now; Date.now = () => was() - 2 * 3600 * 1000;
  try { assert.equal((await (await page()).start()).text, 'hello'); } finally { Date.now = was; }
}));
test('a page whose lock is held is open, also where this one was refused its own', () => withLocks({ request: async () => { throw no(); }, query: async () => ({ held: [...locks].map((name) => ({ name })) }) }, async () => {
  fresh();
  const a = await page(); await a.start();
  const m = await a.send(await a.type(held('hello')));
  locks.add(`barkbot.page.${m.page}`);
  const was = Date.now; Date.now = () => was() + 120_000;
  try { assert.equal((await (await page(true)).start()).text, ''); } finally { Date.now = was; }
}));
test('a lock lost while a message is on its way: the message is not sent again, and what came of it is answered', () => withLocks({ request: (_, f) => { f(); return Promise.reject(no()); }, query: async () => ({ held: [] }) }, async () => {
  fresh();
  const p = await page(), m = await p.send(held('hello'), false);
  let ran = 0;
  assert.equal(await go(p, m, S, async () => { ran++; await tick(); return 'why not'; }), 'why not');
  assert.equal(ran, 1);
}));
test('the viewer\'s box has the id of one message and other words: what stands there goes on, as a message of its own, and nothing else', async () => {
  fresh();
  const a = await page(), P = pic('p');
  const [one] = ['one', 'two'].map((x) => { const m = a.enter(ADA, { ...held(x, [P]), id: a.newId() }, 0, true); a.box(m, LOOK, true); return m; });
  const now = a.viewerLeft(ADA, { ...held('one\nthree'), id: one.id, line: LOOK }, P, LINES.beside);
  assert.deepEqual([now.held.text, now.held.pictures], ['one\nthree', [P]]);
  assert.notEqual(now.out.id, one.id);
  assert.deepEqual(Object.keys(localStorage).filter((k) => k.startsWith('barkbot.out.')), [`barkbot.out.ada.${now.out.id}`]);
});
test('a kept draft with the id of one message and the words, or a file, of more: read back, it has them all', async () => {
  for (const more of [held('one\ntwo'), held('one', [], [NOTE])]) for (const session of [S, 'another']) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('one')), o = await a.send(h);
    await a.back(o, { ...h, ...more }, SAFE);
    const box = await (await page()).start(session);
    assert.deepEqual([box.text, box.files, box.line], [more.text, more.files, LOOK]);
    assert.notEqual(box.id, o.id);
  }
});
test('the viewer closed over one: untouched it is the same message; emptied, there is none; and a kept picture of the same name is left alone', async () => {
  fresh();
  const a = await page(); await a.start();
  const P = pic('p');
  await a.type(held('', [P]));
  const fail = async () => { const o = a.enter(ADA, { ...held('what is it', [P]), id: a.newId() }, 0, true); await tick(); a.box(o, 'not sent', true); return o; };
  const one = await fail();
  assert.equal(store.all.get(ADA)?.pictures.length, 1, 'the box keeps its own');
  assert.equal(a.viewerLeft(ADA, { ...held('what is it'), id: one.id }, P, LINES.beside).out, one);
  a.drop(one);
  await fail();
  assert.equal(a.viewerLeft(ADA, null, P, LINES.beside), null);
  assert.deepEqual(Object.keys(localStorage).filter((k) => k.startsWith('barkbot.out.')), []);
});

test('a page gone before the answer: the line says to look first, and so does any later try of it', async () => {
  fresh();
  const a = await page(); await a.start();
  await a.send(await a.type(held('did it go')));
  const b = await page(), box = await b.start();
  const again = b.enter(ADA, box, 0);
  await go(b, again, S, async () => { assert.equal(again.look, true); return null; });
});

test('a bot opened twice in one moment (React\'s trial run) reads the store once, and shows it when that one read is answered', async () => {
  fresh();
  const a = await page(); await a.start(); await a.type(held('', [pic('p')]));
  const b = await page();
  store.held = []; store.reads = 0;
  let first = true;
  const gone = b.draft.load(ADA, S, undefined, LINES, () => first), here = b.draft.load(ADA, S, undefined, LINES, () => true);
  first = false;
  await tick();
  assert.equal(store.reads, 1);
  store.held.forEach((answer) => answer());
  assert.equal(what(await Promise.race([here, tick().then(() => ({ ...held('still waiting') }))])), '|p|');
  await gone;
  store.held = null;
  assert.equal(what(await b.draft.load(ADA, S, undefined, LINES, () => true)), '|p|', 'opened again later, it is read again');
  assert.equal(store.reads, 2);
});

test('a message that comes back between two openings of its bot is in the later one', async () => {
  fresh();
  const a = await page(); await a.start();
  const o = await a.send(await a.type(held('came back')), false);
  store.held = [];
  let first = true;
  const gone = a.draft.load(ADA, S, undefined, LINES, () => first);
  await tick(); first = false;
  a.outboxBack(o, 'not sent');
  const here = a.draft.load(ADA, S, undefined, LINES, () => true);
  for (let i = 0; i < 4; i++) { store.held.splice(0).forEach((answer) => answer()); await tick(); }
  await gone;
  assert.equal(what(await here), 'came back||');
});

test('the viewer closed over two that Barkpark refused with a reason of its own: the reason comes with them, and doubt about either wins', async () => {
  for (const [second, says] of [['Barkpark said no.', 'Barkpark said no.'], [SAFE, LOOK]]) {
    fresh();
    const a = await page(); await a.start();
    const P = pic('p'), fail = async (text, line) => { const o = a.enter(ADA, { ...held(text, [P]), id: a.newId() }, 0, true); await tick(); a.box(o, line, true); };
    await fail('one', 'Barkpark said no.'); await fail('two', second);
    // The reason stands in the conversation's line, so the viewer's own box has none.
    assert.equal(a.viewerLeft(ADA, { ...held('one\ntwo'), id: a.newId() }, P, LINES.beside).out.line, says);
  }
});

test('one the browser had no room for goes, while another of its bot has come back: the tile still says Draft', async () => {
  fresh();
  const a = await page(); await a.start();
  const o = await a.send(await a.type(held('came back')));
  store.fails = true;
  const full = await a.send(await a.type(held('', [pic('p')])));
  assert.equal(a.unkept(ADA).some((m) => m.out === full), true);
  store.fails = false;
  a.outboxBack(o, 'not sent'); a.draft.returned(ADA);
  a.took(full.id); a.drop(full); a.draft.again(ADA, LINES); await tick();
  assert.equal(globalThis.__marks.get(ADA), true);
  assert.equal(what(await a.start()), 'came back||');
  await a.type({ ...held(''), id: '' });
  assert.equal(globalThis.__marks.get(ADA), false, 'and no longer than that');
});

test('a message for a conversation this bot does not have any more: its key does not hold, so nothing says again is safe', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('first words')), o = await a.send(h);
  await a.back(o, h, SAFE);
  const b = await page(), box = await b.start(null);
  assert.deepEqual([box.text, box.line], ['first words', LOOK]);
  const again = b.enter(ADA, box, 0), key = o.key;
  assert.equal(await go(b, again, 'the new one', async () => { assert.notEqual(again.key, key); return null; }), null);
});

// A BarkBot from before the list of tries (tries.ts), open in another tab or gone back to.
/** What that one writes of a message. */
const asBefore = (p, o, more) => { const { sends, by, beat, how, ...was } = o; localStorage.setItem(`barkbot.out.ada.${o.id}`, JSON.stringify({ ...was, page: 'before', session: S, parts: { refs: [] }, ...more })); };
for (const [what, more, goes] of [['no answer, and again is safe', { went: Date.now(), key: 'k1' }, 'k1'], ['no answer, and to look first', { went: Date.now(), key: 'k1', look: true }, null], ['no answer, a day ago', { went: Date.now() - 23.5 * 3600 * 1000, key: 'k1' }, null], ['not sent', { key: 'k2' }, 'k2']]) test(`a message an earlier BarkBot tried: ${what}`, async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('hello')), o = a.enter(ADA, h, 0);
  asBefore(a, o, { state: 'box', ...more });
  const b = await page(true), m = b.enter(ADA, h, 0);
  let key = null;
  assert.equal(await go(b, m, S, async () => { key = m.key; return null; }), goes ? null : LOOK);
  assert.equal(key, goes ?? null);
});
test('an earlier BarkBot has gone on with a message from here: what it wrote counts, beside what was known', async () => {
  for (const how of ['safe', 'look']) {
    fresh();
    const a = await page(); await a.start();
    const line = how === 'safe' ? SAFE : LOOK, h = await a.type(held('hello')), o = await a.send(h, false);
    await go(a, o, S, async () => { o.parts = { refs: [] }; o.how = how; if (how === 'look') o.look = true; return line; }); await a.back(o, h, line);
    // Under the same key, and no more is known of it either.
    const was = JSON.parse(localStorage.getItem(`barkbot.out.ada.${o.id}`));
    localStorage.setItem(`barkbot.out.ada.${o.id}`, JSON.stringify({ ...was, page: 'before', look: true }));
    assert.equal(await go(a, a.enter(ADA, { ...h, id: o.id }, 0), S, assert.fail), LOOK, how);
  }
});
test('what is written for an earlier BarkBot is what that one would have written: when it may first have gone, and that it is to look first', async () => {
  for (const [how, look] of [['look', true], ['out', true], ['safe', undefined], ['no', undefined]]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('hello')), o = await a.send(h, false), from = Date.now();
    await go(a, o, S, async () => { o.parts = { refs: [] }; if (how !== 'no') o.how = how; if (how === 'out') o.how = undefined; return LOOK; });
    await a.back(o, h, LOOK);
    const was = JSON.parse(localStorage.getItem(`barkbot.out.ada.${o.id}`));
    assert.deepEqual([was.went === undefined, was.look], [how === 'no', look], how);
    if (how !== 'no') assert.ok(was.went >= from && was.went <= Date.now());
  }
});
test('a message an earlier BarkBot had on its way when its page went: it is not known to be safe to send again, whatever comes of the next try', async () => {
  for (const next of ['refused', 'no answer']) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('pay the bill')), o = await a.send(h);
    asBefore(a, o, { state: 'going', went: Date.now() }); o.sends = [];
    const b = await page(), box = await b.start();
    assert.equal(box.line, LOOK);
    const m = b.enter(ADA, box, 0);
    await go(b, m, S, async () => { m.parts = { refs: [] }; assert.equal(m.look, true); if (next === 'no answer') m.how = 'safe'; return 'Not sent.'; });
    assert.equal(b.doubted(m, 'Not sent.', 'An earlier try may have been sent.', LINES.beside), 'Not sent. An earlier try may have been sent: look in the conversation before sending it again.', next);
  }
});
test('a message that went, and this tab\'s storage has not heard: it does not come back when the page opens', async () => {
  fresh();
  const a = await page(); await a.start();
  const o = await a.send(await a.type(held('hello')), false), key = `barkbot.out.ada.${o.id}`, was = localStorage.getItem(key);
  await go(a, o, S, async () => null); localStorage.setItem(key, was);
  assert.equal((await (await page()).start()).text, '');
});
test('a draft read while its message leaves another tab, its files first: it is that message still', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('see file', [], [NOTE])), was = { ...localStorage };
  await a.send(h);
  for (const k of Object.keys(localStorage)) delete localStorage[k];
  Object.assign(localStorage, was);
  const box = await (await page(true)).start();
  assert.deepEqual([box.id, what(box)], [h.id, 'see file||note']);
});
test('a box emptied: its words leave the storage before their id, so no tab reads them as another message', async () => {
  fresh();
  const a = await page(); await a.start(); const h = await a.type(held('hello'));
  const gone = [], remove = Storage.prototype.removeItem;
  Storage.prototype.removeItem = function (k) { if (Object.hasOwn(this, k)) gone.push(k); remove.call(this, k); };
  try { await a.send(h); } finally { Storage.prototype.removeItem = remove; }
  assert.deepEqual(gone.filter((k) => k.startsWith('barkbot.draft')), ['barkbot.draft.ada', 'barkbot.draftid.ada']);
});
test('words that stand under another draft\'s id: they are a message of their own, and say to look first when one with the same words may have gone', async () => {
  for (const [how, text, says] of [['look', 'hello', LOOK], ['safe', 'hello', LOOK], ['no', 'hello', undefined], ['look', 'something else', undefined]]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('hello')), o = await a.send(h, false);
    await go(a, o, S, async () => { o.parts = { refs: [] }; if (how !== 'no') o.how = how; return how === 'no' ? 'Not sent.' : how === 'safe' ? SAFE : LOOK; });
    await a.back(o, h, how === 'no' ? 'Not sent.' : how === 'safe' ? SAFE : LOOK);
    // Another tab's write of the id came last, for a draft that had only a file.
    localStorage.setItem('barkbot.draft.ada', text);
    localStorage.setItem('barkbot.draftid.ada', JSON.stringify({ id: 'another', of: 'a file' }));
    const box = await (await page(true)).start();
    assert.deepEqual([box.text, box.line], [text, says], `${how}, ${text}`);
    assert.ok(![o.id, 'another'].includes(box.id));
  }
});
test('refused for sure, its files are stored anew for the next try; stopped early, they are as they were', async () => {
  for (const sure of [true, false]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('see file', [], [NOTE])), o = await a.send(h, false);
    await go(a, o, S, async () => { o.parts = { refs: ['F1'] }; a.save(o); o.how = 'no'; if (sure) o.key = 'next'; return 'Not sent.'; }); a.box(o, 'Not sent.');
    const m = a.enter(ADA, { ...h, id: o.id }, 0);
    await go(a, m, S, async () => { assert.deepEqual(m.parts, sure ? undefined : { refs: ['F1'] }); return null; });
  }
});
const { union, unsafe } = await import('../app/src/chat/tries.ts');
test('a draft whose line says that its words may have gone: that is said at every refusal and after a reload, also with its answer lost, till it is taken; and never that again is safe', async () => {
  const E = 'An earlier try may have been sent: look first.';
  for (const line of [LOOK, undefined]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type({ ...held('hello'), line });
    const once = async (p, box, how, why) => { const o = p.enter(ADA, box, 0, false, box.line); await go(p, o, S, async () => { o.parts = { refs: [] }; if (how) o.how = how; return why; }); const says = p.doubted(o, why, E, LINES.beside); if (says !== null) await p.back(o, box, says); return [o, says]; };
    const [, first] = await once(a, h, null, 'Not sent.');
    assert.equal(first, line ? `Not sent. ${E}` : 'Not sent.');
    const [o, second] = await once(a, { ...h, line: first }, 'no', 'Not sent.');
    assert.equal(second, first, 'and once more');
    const b = await page(), box = await b.start();
    assert.deepEqual([box.id, box.line], [h.id, first]);
    assert.equal((await once(b, box, 'safe', SAFE))[1], line ? LOOK : SAFE);
  }
});
test('such a draft sent, and its page gone before it went: the line says so still', async () => {
  for (const line of [LOOK, undefined]) {
    fresh();
    const a = await page(); await a.start();
    await a.send(await a.type({ ...held('hello'), line }), false);
    assert.equal((await (await page()).start()).line, line ?? 'This message was not sent: the page was closed before it went. Send it again.');
  }
});
test('such a draft, sent on by an earlier BarkBot that says again is safe: read back here, it says to look first', async () => {
  for (const line of [LOOK, undefined]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type({ ...held('hello'), line }), o = await a.send(h, false);
    await go(a, o, S, async () => { o.parts = { refs: [] }; o.how = 'safe'; return SAFE; }); await a.back(o, h, LOOK);
    const key = `barkbot.out.ada.${o.id}`;
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), line: SAFE }));
    assert.equal((await (await page()).start()).line, line ? LOOK : SAFE);
  }
});
test('its key was used for another request in this conversation: that says nothing of a try in another', async () => {
  fresh();
  const a = await page(); await a.start();
  const m = await a.send(await a.type(held('hello')), false);
  await go(a, m, S, async () => {
    const was = { key: m.key, at: Date.now() - 5, how: 'safe' };
    m.sends = [{ ...was, id: 'here', to: a.hashOf(S) }, { ...was, id: 'there', to: a.hashOf('another') }, ...m.sends];
    m.key = 'new'; a.save(m); return LOOK;
  });
  assert.deepEqual(['here', 'there'].map((id) => m.sends.find((t) => t.id === id).how), ['look', 'safe']);
  assert.equal(m.doubt, true);
});
test('two tries under one key: sent again finds both out only when they are the same request, with the same stored files', () => {
  const t = { key: 'k', to: 's', at: Date.now(), how: 'safe' }, f = (id, ref) => ({ ...t, id, files: true, ...(ref && { parts: { refs: [ref] } }) });
  const left = (...tries) => unsafe(tries, 's').map((x) => x.id).join();
  assert.equal(left({ ...t, id: '1' }, { ...t, id: '2' }), '');
  assert.equal(left(f('1', 'A'), f('2', 'A')), '');
  assert.equal(left(f('1', 'A'), f('2', 'B')), '1');
  assert.equal(left(f('1', 'A'), f('2')), '2', 'not known here');
});
test('its key was used for another request and it went on under a new one: the next try goes under that, and the earlier one still may have gone', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('hello')), o = await a.send(h, false);
  await go(a, o, S, async () => { o.parts = { refs: [] }; o.how = 'safe'; return SAFE; }); await a.back(o, h, SAFE);
  await new Promise((r) => setTimeout(r, 2)); // one try after the other
  const m = a.enter(ADA, h, 0);
  await go(a, m, S, async () => { m.key = 'new'; a.save(m); m.how = 'no'; return LOOK; }); await a.back(m, h, LOOK);
  const again = a.enter(ADA, h, 0); let key;
  assert.equal(await go(a, again, S, async () => { key = again.key; assert.equal(again.look, true); return null; }), null);
  assert.equal(key, 'new');
});
test('what the places know of a try is put together the same in any order: the surest outcome, and its files', () => {
  const t = { id: '1', key: 'k', to: 's', at: 1 }, parts = { refs: ['P'] };
  const all = [[{ ...t, how: 'out', parts, files: true }], [{ ...t, how: 'safe', files: true }], [{ ...t, how: 'out', files: true }]];
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) assert.deepEqual(union(...order.map((i) => all[i])), [{ ...t, how: 'safe', parts, files: true }]);
});
test('a message read back with its line, from another open tab\'s box or an earlier BarkBot\'s: its person has read that, and it goes at the next Enter', async () => {
  for (const before of [false, true]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('hello')), o = await a.send(h, false);
    await go(a, o, S, async () => { went({ look: true })(o); return LOOK; }); await a.back(o, h, LOOK);
    if (before) asBefore(a, o, { state: 'box', line: LOOK, went: Date.now(), look: true }), store.tries.clear(); // that one notes nothing there
    const b = await page(true), box = await b.start();
    assert.deepEqual([box.id, box.line], [o.id, LOOK]);
    assert.equal(await go(b, b.enter(ADA, box, 0), S, async () => null), null);
  }
});
test('a message read back whose line says only why it did not go, and another try of it may have: the line says both', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('hello')), o = await a.send(h);
  await a.back(o, h, 'Not sent.');
  assert.equal((await (await page()).start()).line, `Not sent. ${LOOK}`);
});
/** The browser's word to a tab of what stands in the storage now. */
const word = (o) => ({ key: `barkbot.out.ada.${o.id}`, newValue: localStorage.getItem(`barkbot.out.ada.${o.id}`) });
test('what a tab has heard of another\'s try is known to it, also when its own word stands in the storage since', async () => {
  const t = await twoTabs(), one = t.one(S, went({ look: true })), two = t.two(), own = asSeenBy(two.o);
  await one.over(); store.fails = true; // and what was noted cannot be read
  t.b.goingIn(word(two.o)); own();
  assert.equal(await two.over(S), LOOK);
  assert.deepEqual(t.seen, ['one']);
});
for (const [what, how] of [['whose outcome is unknown', 'look'], ['that may be made again, under another key', 'safe']]) test(`another tab's try ${what} is heard of while this one's files are stored: this one does not go`, async () => {
  const t = await twoTabs(), two = t.two();
  let sent = 0;
  const why = await t.b.turn(two.o, S, async (ask) => {
    t.b.goingIn({ key: `barkbot.out.ada.${two.o.id}`, newValue: JSON.stringify({ ...two.o, page: 'another', state: 'box', sends: undefined, by: undefined, key: 'another', session: S, went: Date.now(), look: how === 'look' || undefined }) });
    const not = await ask();
    if (not) return not;
    sent++;
    return null;
  }, DOUBT);
  assert.deepEqual([why, sent], [LOOK, 0]);
});
test('told that it cannot see what another tab sent, its person is asked once, also of what that tab did till the next Enter', async (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const t = await twoTabs(); store.fails = true;
  const two = t.two();
  assert.equal(await two.over(S), BLIND); t.b.box(two.o, BLIND);
  c.mock.timers.tick(1000);
  await t.one(S, went({ look: true })).over(); t.b.goingIn(word(two.o));
  c.mock.timers.tick(1000);
  assert.equal(await t.two().over(S), null);
});
test('what one tab writes of a message leaves what another wrote of its try', async () => {
  const t = await twoTabs(), one = t.one(S, went({ look: true })), two = t.two();
  await one.over();
  t.b.box(two.o, 'Not sent.'); store.tries.clear();
  assert.equal((await (await page()).start()).line, `Not sent. ${LOOK}`);
});
test('a message that went from the first tab does not go from the second, where only the storage tells it', async () => {
  const t = await twoTabs(); store.fails = true;
  const o = t.a.enter(ADA, { ...held('once'), id: t.two().o.id }, 0), two = t.two();
  t.a.took(o.id);
  assert.equal(await two.over(S), null);
  assert.deepEqual(t.seen, []);
});
test('told of another tab\'s try, its person is not asked again when what others do cannot be seen since', async () => {
  const t = await twoTabs(), one = t.one(S, went({ look: true })), two = t.two();
  await one.over();
  assert.equal(await two.over(S), LOOK); t.b.box(two.o, LOOK);
  store.fails = true;
  assert.equal(await t.two().over(S), null);
});
test('a try that was not made is no doubt, when its note is kept late', async () => {
  const t = await twoTabs(); let late;
  store.noKeep = (n) => { late ??= structuredClone(n); return true; };
  const two = t.two();
  assert.equal(await two.over(S), BLIND); t.b.box(two.o, BLIND);
  store.noKeep = null; store.tries.set(two.o.id, late);
  const now = t.two();
  assert.equal(await go(t.b, now.o, S, async () => 'Not sent.'), 'Not sent.');
  assert.equal(t.b.doubted(now.o, 'Not sent.', 'An earlier try.', LINES.beside), 'Not sent.');
});
test('a message of which only the note that it was sent is left: it says to look first, once', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('hello')); a.note(h.id, S, 'hello', []);
  const b = await page(), m = b.enter(ADA, h, 0);
  assert.equal(await go(b, m, S, assert.fail), LOOK); b.box(m, LOOK);
  assert.equal(await go(b, b.enter(ADA, h, 0), S, async () => null), null);
});
test('a draft whose line says to look first, and of which only the note that it was sent is left: it goes at the next Enter, unless another tab has tried it since', async (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  for (const since of [false, true]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('hello')); a.note(h.id, S, 'hello', []); await a.type({ ...h, line: LOOK });
    c.mock.timers.tick(23.5 * 3600 * 1000);
    const b = await page(true), box = await b.start();
    assert.deepEqual([box.id, box.line], [h.id, LOOK]);
    if (since) { store.tries.set(h.id, { sends: [{ id: 'another', key: h.id, to: b.hashOf(S), at: Date.now(), how: 'look' }] }); for (const k of Object.keys(localStorage)) if (k.startsWith('barkbot.out.')) delete localStorage[k]; }
    assert.equal(await go(b, b.enter(ADA, box, 0), S, async () => null), since ? LOOK : null);
  }
});
test('… or the note of a try that is not known here, beside older ones that are; the note of a known try says no more than it', async (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  for (const other of [true, false]) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('hello')), o = a.enter(ADA, h, 0);
    await go(a, o, S, async () => { if (!other) a.note(o.id, S, 'hello', []); return 'Not sent.'; }); a.box(o, 'Not sent.');
    c.mock.timers.tick(10_000);
    if (other) a.note(o.id, S, 'hello', []);
    assert.equal(await go(a, a.enter(ADA, h, 0), S, async () => null), other ? LOOK : null);
  }
});
test('no answer twice under one key, and again is safe; then refused under it: none of them went', async () => {
  fresh();
  const a = await page(); await a.start();
  const h = await a.type(held('hello')), keys = [];
  let over; // the box: what it says of its own tries is no other doubt
  const once = async (how, line) => { const m = a.enter(ADA, h, 0, false, over); over = line; assert.equal(m.doubt, undefined); const why = await go(a, m, S, async () => { keys.push(m.key); m.parts = { refs: [] }; if (how) m.how = how; else { m.how = 'no'; m.key = 'next'; } return line; }); if (why !== null) a.box(m, why); return [m, why]; };
  for (const _ of [1, 2]) assert.equal((await once('safe', SAFE))[1], SAFE);
  const [m, why] = await once(null, 'Not sent.');
  assert.equal(why, 'Not sent.', 'it went as pressed');
  assert.equal(new Set(keys).size, 1);
  assert.equal(a.doubted(m, 'Not sent.', 'An earlier try.', LINES.beside), 'Not sent.');
  await once('safe', SAFE);
  assert.equal(keys.at(-1), 'next');
});
test('only the last tries that did not go are kept, and every one that may have gone', async () => {
  const all = Array.from({ length: 60 }, (_, i) => ({ id: `${i}`, key: 'k', to: 's', at: i, how: i % 3 ? 'no' : 'look' }));
  const kept = union(all);
  assert.equal(kept.filter((t) => t.how === 'look').length, 20);
  assert.deepEqual(kept.filter((t) => t.how === 'no').map((t) => t.at), [52, 53, 55, 56, 58, 59]);
});

test('a picture only another conversation has does not go to this one: the line names it, from a message and from a draft', async () => {
  const P = { id: 'mine', name: 'cat.png', data: '', ref: 'P1', of: S };
  fresh();
  const a = await page(); await a.start();
  const o = a.enter(ADA, { ...held('what is it', [P]), id: a.newId() }, 0, true); o.session = S; a.save(o); await tick(); a.outboxBack(o, 'not sent');
  const box = await (await page()).start(null);
  assert.deepEqual([what(box), /^[^:]*Left in its own conversation: cat\.png\.$/.test(box.line)], ['what is it||', true]);
  fresh();
  const b = await page(); await b.start(); await b.type(held('and this', [P, pic('p')]));
  assert.deepEqual(what(await (await page()).start(S)), 'and this|mine,p|');
  const draft = await (await page()).start('another');
  assert.deepEqual([what(draft), /^[^:]*Left in its own conversation: cat\.png\.$/.test(draft.line)], ['and this|p|', true]);
});

/** One message in the boxes of two tabs. `first`: what its first try comes to. */
const twoTabs = async () => {
  fresh();
  const a = await page(); await a.start(null);
  const h = await a.type(held('once'));
  const b = await page(true), box = await b.start(null);
  assert.equal(box.id, h.id);
  const seen = [];
  const one = (session, end) => { const o = a.enter(ADA, h, 0); return { o, over: () => go(a, o, session, async () => { seen.push('one'); end(o); a.save(o); await tick(); return 'failed'; }).then((why) => a.box(o, why)) }; };
  const two = () => { const o = b.enter(ADA, box, 0); return { o, over: (session) => go(b, o, session, async () => { seen.push(o.parts?.refs.join() ?? 'two'); return null; }) }; };
  return { a, b, seen, one, two };
};
const went = ({ look, ...more }) => (o) => Object.assign(o, { parts: { refs: ['P1'] }, how: look ? 'look' : 'safe', ...more });

for (const [name, sessions, end] of [['an unknown outcome and no sure send key', [S, S], went({ look: true })], ['an unknown outcome in a conversation of its own', ['s1', 's2'], went({})]]) {
  for (const [when, run] of [
    ['both at once', async (t) => { const one = t.one(sessions[0], end), two = t.two(); const first = one.over(), second = two.over(sessions[1]); await first; return { two, why: await second }; }],
    ['the second when the first is over', async (t) => { const one = t.one(sessions[0], end), two = t.two(); await one.over(); return { two, why: await two.over(sessions[1]) }; }],
    ['Enter in the second when the first is over', async (t) => { await t.one(sessions[0], end).over(); const two = t.two(); return { two, why: await two.over(sessions[1]) }; }],
  ]) test(`two tabs, ${when}, the first with ${name}: the second gives its words back, and goes at the next Enter`, async () => {
    const t = await twoTabs(), { two, why } = await run(t);
    assert.deepEqual([t.seen, why], [['one'], LOOK]);
    t.b.box(two.o, why);
    assert.equal(await t.two().over(sessions[1]), null);
    assert.equal(t.seen.length, 2);
    if (sessions[0] !== sessions[1]) assert.equal(t.seen[1], 'two', 'without the files of the other conversation');
  });
}
test('two tabs, both at once, and what each is told of the other comes late: the words stand in both boxes, and leave one when the other sends them again', async () => {
  const t = await twoTabs(), set = Storage.prototype.setItem, told = [];
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (k.startsWith('barkbot.out.')) told.push({ key: k, newValue: String(v) }); };
  // The browser tells a tab only of what another one wrote.
  const hear = () => { const now = told.splice(0); return [t.a, t.b].map((p) => now.map((e) => p.goingIn(e)).filter(Boolean)); };
  try {
    const one = t.one(S, went({ look: true })), two = t.two();
    hear(); // both boxes are empty: there is nothing to leave them
    const first = one.over(), why = await two.over(S);
    await first;
    t.b.box(two.o, why);
    assert.deepEqual(hear(), [[], []], 'the end of a try is not a message that leaves a box');
    const again = t.two();
    assert.deepEqual(hear(), [[again.o.id], []]);
  } finally {
    Storage.prototype.setItem = set;
  }
});
// Each tab may read its own copy of localStorage: what it wrote last can stand there in place of what another one wrote.
const asSeenBy = (o) => { const key = `barkbot.out.ada.${o.id}`, was = localStorage.getItem(key); return () => localStorage.setItem(key, was); };
test('two tabs, both at once, and the second reads only its own note: the first try\'s unknown outcome is known to it all the same', async () => {
  for (const [sessions, end] of [[[S, S], went({ look: true })], [['s1', 's2'], went({})]]) {
    const t = await twoTabs(), one = t.one(sessions[0], end), two = t.two(), own = asSeenBy(two.o);
    await one.over();
    own();
    const at = two.o.at;
    assert.equal(await two.over(sessions[1]), LOOK);
    assert.equal(two.o.at, at, 'when its Enter was pressed stays');
    assert.deepEqual(t.seen, ['one']);
    t.b.box(two.o, LOOK);
    assert.equal(await t.two().over(sessions[1]), null, 'told, its person may send it');
  }
});
test('… and a first try that went is known to it as well', async () => {
  const t = await twoTabs(), one = t.a.enter(ADA, { ...held('once'), id: t.two().o.id }, 0), two = t.two(), own = asSeenBy(two.o);
  await go(t.a, one, S, async () => null);
  own();
  assert.equal(await two.over(S), null);
  assert.deepEqual(t.seen, []);
});
test('… a try whose tab is gone before it was over counts as one with an unknown outcome', async () => {
  const t = await twoTabs(), one = t.a.enter(ADA, { ...held('once'), id: t.two().o.id }, 0), two = t.two(), own = asSeenBy(two.o);
  void go(t.a, one, S, () => new Promise(() => {}));
  await tick(); own(); queues.clear();
  assert.equal(await two.over(S), LOOK);
  assert.deepEqual(t.seen, []);
});
for (const [name, off] of [['refused', () => { store.fails = true; }], ['stuck', () => { store.stuck = store.silent = true; }]]) test(`that store ${name}: with another tab open a message comes back once and says to look first; with none open it goes`, async (c) => {
  c.mock.timers.enable({ apis: ['setTimeout'] });
  const over = async (p) => { let done; void p.then((x) => (done = { x })); for (let i = 0; i < 4 && !done; i++) { await tick(); c.mock.timers.tick(2000); } await tick(); return done?.x; };
  const t = await twoTabs(); off();
  const two = t.two();
  assert.equal(await over(two.over(S)), BLIND);
  assert.deepEqual(t.seen, []);
  t.b.box(two.o, BLIND);
  assert.equal(await over(t.two().over(S)), null, 'its person has seen it');
  fresh(); off();
  const a = await page(), o = a.enter(ADA, { ...held('alone'), id: a.newId() }, 0);
  await tick();
  assert.equal(await over(go(a, o, S, async () => null)), null);
});
test('a browser with neither that store nor locks: a message goes, unless there is a sign of another tab', async () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    const bare = async () => { fresh(); const p = await page(); Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} }); store.fails = true; return p; };
    const send = (p, o) => go(p, o, S, async () => null);
    const a = await bare();
    for (const words of ['one', 'two']) assert.equal(await send(a, a.enter(ADA, { ...held(words), id: a.newId() }, 0)), null);
    // Another tab has written of the same message since.
    const o = a.enter(ADA, { ...held('three'), id: a.newId() }, 0), key = `barkbot.out.ada.${o.id}`;
    localStorage.setItem(key, JSON.stringify({ ...o, page: 'another' }));
    assert.equal(await send(a, o), BLIND);
    a.box(o, BLIND);
    assert.equal(await send(a, a.enter(ADA, { ...held('three'), id: o.id }, 0)), null);
    // Another tab has been heard to press Enter for it.
    const b = await bare(), id = b.newId();
    b.goingIn({ key: `barkbot.out.ada.${id}`, newValue: JSON.stringify({ ...o, id, page: 'another', state: 'going', at: Date.now() }) });
    assert.equal(await send(b, b.enter(ADA, { ...held('four'), id }, 0)), BLIND);
  } finally {
    Object.defineProperty(globalThis, 'navigator', was);
  }
});
test('a try that could not be noted before it goes, with another tab open, does not go unseen; one whose end could not be noted has an unknown outcome', async () => {
  const t = await twoTabs(); store.noKeep = (n) => n.sends.some((x) => x.how === 'out');
  assert.equal(await t.two().over(S), BLIND);
  const u = await twoTabs(); store.noKeep = (n) => !n.sends.some((x) => x.how === 'out');
  const one = u.one(S, went({})), two = u.two(), own = asSeenBy(two.o);
  await one.over(); own();
  assert.equal(await two.over(S), LOOK);
});
test('the note of a try has the send key and the outcome, and nothing the person wrote or named', async (t0) => {
  let n = 0; t0.mock.method(crypto, 'randomUUID', () => `adaeada0-0000-4000-8000-${String(n++).padStart(12, '0')}`); // as a random one can be
  const t = await twoTabs(), one = t.one('session-1', (o) => went({ parts: { refs: [{ id: 'F1', name: 'plan.txt' }], images: [], imageNames: ['cat.png'], files: [{ id: 'F1', name: 'plan.txt', size: '1B' }] } })(o));
  await one.over();
  const [note] = [...store.tries.values()];
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(note))).sort(), ['at', 'sends']);
  assert.deepEqual(note.sends.map((x) => Object.keys(JSON.parse(JSON.stringify(x))).sort()), [['at', 'files', 'how', 'id', 'key', 'to']]);
  // But for the ids made here, which can hold the letters of the bot's own.
  const said = JSON.stringify(note).replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'made');
  assert.doesNotMatch(said, /once|plan|cat|F1|session-1|ada/);
  const { notesHoldNoWords } = await import('./lib/keep-words-same.mjs'); // as the browser rule judges it
  assert.equal(notesHoldNoWords([...store.tries].map(([k, v]) => [k, structuredClone(v)]), 'once'), true);
  assert.equal(notesHoldNoWords([...store.tries].map(([k, v]) => [k, { ...v, text: 'once' }]), 'once'), false);
});
test('a try with files the second tab does not know of: the send key may not apply, so it gives its words back', async () => {
  const t = await twoTabs(), one = t.one(S, went({})), two = t.two(), own = asSeenBy(two.o);
  await one.over(); own();
  assert.equal(await two.over(S), LOOK);
});
test('an Enter in another tab that is told late takes nothing from a box where the words stood since', async (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const t = await twoTabs(), one = t.one(S, went({ look: true }));
  c.mock.timers.tick(5);
  const two = t.two(), entered = { key: `barkbot.out.ada.${two.o.id}`, newValue: JSON.stringify(two.o) };
  c.mock.timers.tick(5);
  await one.over();
  assert.equal(t.a.goingIn(entered), null);
  c.mock.timers.tick(5);
  const again = t.two();
  assert.equal(t.a.goingIn({ ...entered, newValue: JSON.stringify(again.o) }), again.o.id);
});
test('two tabs, and the first is closed while its message is on its way: the second gives its words back', async () => {
  const t = await twoTabs(), one = t.a.enter(ADA, { ...held('once'), id: t.two().o.id }, 0);
  let gone;
  void go(t.a, one, S, () => new Promise((ok) => { one.parts = { refs: ['P1'] }; t.a.save(one); gone = ok; }));
  await tick();
  queues.clear(); // the browser lets go of what a closed tab held
  assert.equal(await t.two().over(S), LOOK);
  assert.deepEqual(t.seen, []);
  gone(null);
});
test('two tabs, where the send key applies, or the first was refused for sure: the second goes as pressed', async () => {
  for (const [sessions, end, seen] of [[[S, S], went({}), ['one', 'P1']], [['s1', 's2'], () => {}, ['one', 'two']]]) {
    const t = await twoTabs(), one = t.one(sessions[0], end), two = t.two();
    await one.over();
    assert.equal(await two.over(sessions[1]), null);
    assert.deepEqual(t.seen, seen);
  }
});

test('a message in the box with a picture only another conversation has: after a reload its words are there once, and the line names the picture once', async () => {
  for (const session of [null, 'another']) {
    fresh();
    const a = await page(); await a.start();
    const h = await a.type(held('what is this', [{ id: 'mine', name: 'cat.png', data: '', ref: 'P1', of: S }])), o = await a.send(h);
    await a.back(o, h, 'not sent');
    for (const _ of ['once', 'twice']) {
      const box = await (await page()).start(session);
      assert.deepEqual([what(box), box.line.match(/cat\.png/g)?.length], ['what is this||', 1]);
    }
  }
});

test('a message that comes back to the box while its bot is still being read is kept until the box is', async () => {
  fresh();
  const a = await page(); await a.start();
  const o = await a.send(await a.type(held('came back', [pic('p')])), false);
  await a.send({ ...held('older'), id: a.newId() }, false).then((x) => a.outboxBack(x, 'not sent'));
  await a.type(held('a draft'));
  store.held = [];
  const reading = a.draft.load(ADA, S, undefined, LINES, () => true);
  await tick();
  a.box(o, 'not sent');
  for (let i = 0; i < 4; i++) { store.held.splice(0).forEach((answer) => answer()); await tick(); }
  await reading; await tick(); store.held = null;
  const after = what(await (await page()).start()).split('|');
  assert.deepEqual([after[0].split('\n').sort(), after[1]], [['a draft', 'came back', 'older'], 'p']);
});

test('the picture in the viewer asked about twice: each message has a picture of its own, the same message again is still itself, and closed over both it is there once', async () => {
  fresh();
  const a = await page(); await a.start();
  const about = () => ({ id: a.newId(), name: 'cat.png', data: '', ref: 'P1', of: S });
  const one = a.enter(ADA, { ...held('what is it', [about()]), id: a.newId() }, 0, true); await tick(); a.box(one, SAFE, true);
  const again = a.enter(ADA, { ...held('what is it', [about()]), id: one.id }, 0, true);
  assert.equal(again.id, one.id, 'asked again as it is: under its key');
  await tick(); a.box(again, 'no', true);
  const two = a.enter(ADA, { ...held('and more', [about()]), id: a.newId() }, 0, true); await tick(); a.box(two, 'no', true);
  assert.equal(a.viewerLeft(ADA, { ...held('what is it\nand more'), id: a.newId() }, about(), LINES.beside).held.pictures.length, 1);
});

test('why it did not go this time is not all, when an earlier try of it may have gone', async () => {
  const { doubted } = await page();
  const E = 'An earlier try may have been sent: look first.';
  const may = { sends: [{ id: 'x', how: 'safe' }] };
  assert.equal(doubted(may, 'Not sent: it stopped listening.', E, LINES.beside), `Not sent: it stopped listening. ${E}`);
  assert.equal(doubted(may, '', E, LINES.beside), E, 'also when why is said elsewhere');
  assert.equal(doubted({ sends: [{ id: 'x', how: 'no' }] }, 'Not sent.', E, LINES.beside), 'Not sent.');
  assert.equal(doubted(may, LOOK, E, LINES.beside), LOOK);
  assert.equal(doubted(may, null, E, LINES.beside), null);
});

test('what a box holds is stripped once, however many messages it is held against', async () => {
  const { holds } = await page();
  let read = 0; const now = { get text() { read++; return 'some  long words, and more'; }, marks: [] };
  assert.deepEqual(['long words', 'other words', 'words,\nand more'].map((text) => holds(now, { text, marks: [] })), [true, false, true]);
  assert.equal(read, 1);
});

test('a browser with no randomUUID (a page on plain http, not localhost): ids are still made, each its own and of the same kind', async () => {
  const { newId } = await page(), own = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const ids = Array.from({ length: 200 }, newId);
    assert.equal(new Set(ids).size, 200);
    for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  } finally {
    if (own) Object.defineProperty(crypto, 'randomUUID', own); else delete crypto.randomUUID;
  }
});
