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
export const keepOut = async (id, pictures, files) => put('out:' + id, {pictures, files})
export const readTry = async (id) => { if (s.stuck) await new Promise(() => {}); return s.fails ? undefined : (s.tries.get(id) ?? null) }, pruneTries = async () => true, keepTry = async (id, t) => !s.fails && !s.noKeep?.(t) && !!s.tries.set(id, { ...structuredClone(t), at: 1 })
export const moveOut = async (bot, id, pictures, files) => put('out:' + id, {pictures, files}) && put(bot, not(s.all.get(bot) ?? none, new Set([...pictures, ...files].map((x) => x.id)), false))`;
registerHooks({ resolve(name, context, next) {
  if (name === './waiting-kept') return next('data:text/javascript,' + encodeURIComponent(KEPT), context);
  if (name === './drafts') return next('data:text/javascript,' + encodeURIComponent(`const k = (b) => 'barkbot.draft.' + b
export const markWaiting = (b, on) => void globalThis.__marks.set(b, on)
export const readWords = (b) => window.localStorage.getItem(k(b)), keepWords = (b, w) => { try { w ? window.localStorage.setItem(k(b), w) : window.localStorage.removeItem(k(b)); return true } catch { return false } }`), context);
  // Each page is its own set of modules: ?page= goes on to what they import.
  if (context.parentURL?.includes('/app/src/chat/') && name.startsWith('./')) return next(`${name}.ts${new URL(context.parentURL).search}`, context);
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
  p.start = async (session = S, box) => { const found = await draft.load(ADA, session, box, LINES, () => true); draft.placed(ADA, LINES); await tick(); return (p.holds = found ?? outbox.EMPTY); };
  p.type = async (d) => { const h = { ...held(''), id: outbox.newId(), ...d }; const kept = draft.hold(ADA, h, LINES); outbox.changed(ADA, h.id, kept); await kept; await tick(); return h; };
  /** Enter: the message goes and the box is empty. */
  p.send = async (h, went = true, session = S) => { const o = outbox.enter(ADA, h, 0); draft.moving(ADA); o.session = session; if (went) { o.parts ??= { refs: [], images: [], imageNames: [], files: [] }; o.went ??= Date.now(); notes.note(o.id, session, o.text, o.parts.refs); outbox.save(o); } const kept = draft.hold(ADA, outbox.EMPTY, LINES); outbox.changed(ADA, '', kept); await kept; await tick(); return o; };
  p.back = async (o, h, line) => { outbox.box(o, line); await draft.hold(ADA, { ...h, id: o.id, line }, LINES); await tick(); };
  return p;
};
/** A message's turn, as the page asks for it. */
const BLIND = 'Another tab is open, and it may have been sent there: look first.';
const go = (p, o, session, f) => p.turn(o, session, f, LOOK, BLIND);
const tick = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
const fresh = () => { store.all.clear(); store.tries.clear(); store.fails = false; store.stuck = false; store.held = null; store.noKeep = null; locks.clear(); queues.clear(); for (const k of Object.keys(localStorage)) delete localStorage[k]; };
const ADA = 'ada', S = 'session', SAFE = 'It may have been sent, but again is safe.', LOOK = 'It may have been sent: look first.', MAYBE = LOOK;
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
  Object.assign(p, { session: S, went: Date.now(), parts: { refs: ['B'] } });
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
  assert.deepEqual([other.text, other.line, other.id === o.id], ['perhaps', LOOK, false]);
  fresh();
  const b = await page(); await b.start();
  const h2 = await b.type(held('perhaps')), o2 = await b.send(h2);
  await b.back(o2, h2, SAFE);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 23.5 * 3600 * 1000 });
  assert.equal(b.enter(ADA, { ...h2, id: o2.id }, 0), 'old', 'the page was left open: it does not go before the person has looked');
  const now = b.enter(ADA, { ...h2, id: o2.id }, 0);
  assert.notEqual(now.key, o2.key);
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
  o.look = true; await a.back(o, h, LOOK);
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
  assert.equal(b.enter(ADA, box, 0).look, true);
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
  const box = await (await page()).start(null);
  assert.deepEqual([box.text, box.line, box.id === o.id], ['first words', LOOK, false]);
});

test('a picture only another conversation has does not go to this one: the line names it, from a message and from a draft', async () => {
  const P = { id: 'mine', name: 'cat.png', data: '', ref: 'P1', of: S };
  fresh();
  const a = await page(); await a.start();
  const o = a.enter(ADA, { ...held('what is it', [P]), id: a.newId() }, 0, true); o.session = S; a.save(o); await tick(); a.outboxBack(o, 'not sent');
  const box = await (await page()).start(null);
  assert.deepEqual([what(box), /add again: cat\.png/.test(box.line)], ['what is it||', true]);
  fresh();
  const b = await page(); await b.start(); await b.type(held('and this', [P, pic('p')]));
  assert.deepEqual(what(await (await page()).start(S)), 'and this|mine,p|');
  const draft = await (await page()).start('another');
  assert.deepEqual([what(draft), /add again: cat\.png/.test(draft.line)], ['and this|p|', true]);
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
const went = (more) => (o) => Object.assign(o, { parts: { refs: ['P1'] }, went: Date.now(), ...more });

for (const [name, sessions, end] of [['an unknown outcome and no sure send key', [S, S], went({ look: true })], ['an unknown outcome in a conversation of its own', ['s1', 's2'], went({})]]) {
  for (const [when, run] of [
    ['both at once', async (t) => { const one = t.one(sessions[0], end), two = t.two(); const first = one.over(), second = two.over(sessions[1]); await first; return { two, why: await second }; }],
    ['the second when the first is over', async (t) => { const one = t.one(sessions[0], end), two = t.two(); await one.over(); return { two, why: await two.over(sessions[1]) }; }],
    ['Enter in the second when the first is over', async (t) => { await t.one(sessions[0], end).over(); const two = t.two(); return { two, why: await two.over(sessions[1]) }; }],
  ]) test(`two tabs, ${when}, the first with ${name}: the second gives its words back, and goes at the next Enter`, async () => {
    const t = await twoTabs(), { two, why } = await run(t);
    assert.deepEqual([t.seen, why, two.o.look], [['one'], LOOK, true]);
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
for (const [name, off] of [['refused', () => { store.fails = true; }], ['stuck', () => { store.stuck = true; }]]) test(`that store ${name}: with another tab open a message comes back once and says to look first; with none open it goes`, async (c) => {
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
  const t = await twoTabs(); store.noKeep = (n) => !!n.trying;
  assert.equal(await t.two().over(S), BLIND);
  const u = await twoTabs(); store.noKeep = (n) => !n.trying;
  const one = u.one(S, went({})), two = u.two(), own = asSeenBy(two.o);
  await one.over(); own();
  assert.equal(await two.over(S), LOOK);
});
test('the note of a try has the send key and the outcome, and nothing the person wrote or named', async () => {
  const t = await twoTabs(), one = t.one('session-1', (o) => went({ parts: { refs: [{ id: 'F1', name: 'plan.txt' }], images: [], imageNames: ['cat.png'], files: [{ id: 'F1', name: 'plan.txt', size: '1B' }] } })(o));
  await one.over();
  const [note] = [...store.tries.values()];
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(note))).sort(), ['at', 'files', 'key', 'to', 'tries', 'went']);
  assert.doesNotMatch(JSON.stringify(note), /once|plan|cat|F1|session-1|ada/);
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
  void go(t.a, one, S, () => new Promise((ok) => { went({})(one); t.a.save(one); gone = ok; }));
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
  assert.equal(doubted({ went: 1 }, 'Not sent: it stopped listening.', E), `Not sent: it stopped listening. ${E}`);
  assert.equal(doubted({ look: true }, 'Not sent.', E), `Not sent. ${E}`);
  assert.equal(doubted({}, 'Not sent.', E), 'Not sent.');
  assert.equal(doubted({ went: 1 }, LOOK, E), LOOK);
  assert.equal(doubted({ went: 1 }, null, E), null);
});
