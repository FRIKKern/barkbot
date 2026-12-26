// A browser that can't keep what is written says so, by one line over the box, for as long as it is so. The real routes/index.tsx, Viewer.tsx and Composer.tsx
// over the real modules, with no browser (lib/viewer-page.mjs): a storage that is full, that refuses every write, and that can't be read at all.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {W, reset, server, sleep, writer} from './lib/tabs.mjs';
import {BIG, CANT, LINE, LONG, full, order, roomy, seen, times} from './lib/kept-orders.mjs';
import {person} from './lib/viewer-page.mjs';

/** The next tab's storage throws at all that is asked of it, till `see` is called. */
function unreadable() {
  let blind = true;
  const push = W.tabs.push, guard = (f) => (...x) => { if (blind) throw new Error('SecurityError'); return f(...x); };
  W.tabs.push = function (t) {
    let its;
    Object.defineProperty(t, 'ls', {configurable: true, get: () => its, set: (v) => { its = new Proxy(v, {get: guard((o, k) => (typeof o[k] === 'function' ? o[k].bind(o) : o[k])), ownKeys: guard(Reflect.ownKeys), has: guard(Reflect.has), getOwnPropertyDescriptor: guard(Reflect.getOwnPropertyDescriptor), deleteProperty: guard(Reflect.deleteProperty)}); }});
    W.tabs.push = push;
    return push.call(this, t);
  };
  W.noSes = true; W.idbMode = () => 'fail';
  return () => { blind = false; };
}
const it = (name, f) => test(name, async () => { reset(); try { await f(); } finally { roomy(); W.noSes = false; W.idbMode = () => 'ok'; } });

for (const [how, set] of [['full', () => full()], ['blocked: it refuses every write', () => { W.quota = () => true; }], ['blocked: it can\'t be read at all', () => unreadable()]]) {
  it(`the storage is ${how}: the line stands from the first word, and stays the same at each letter`, async () => {
    set(); const me = await person(), all = seen(me);
    assert.equal(me.box.line, null, 'not over an empty box');
    await me.type('s'); assert.equal(me.box.line, LINE);
    all.length = 0;
    await me.type('se'); await me.type('see'); await me.type('see you');
    assert.equal(me.box.line, LINE);
    assert.deepEqual([...new Set(all.filter(Boolean))], [LINE]);
    assert.ok(all.filter((x, i) => !(i % 2)).every((x) => x === LINE), 'it does not go and come');
  });
  it(`the storage is ${how}: emptied, or sent and taken, nothing is said`, async () => {
    set(); const me = await person();
    await me.type('see you'); await me.type(''); assert.equal(me.box.line, null);
    await me.type(LONG); assert.equal(me.box.line, LINE);
    const all = seen(me);
    await me.enter(); assert.equal(server.ran.length, 1); assert.equal(me.box.text, ''); assert.equal(times(me.box.line), 0);
    assert.equal(times(all.at(-2)), 0);
  });
  it(`the storage is ${how}: another bot and back: each box says it of its own words`, async () => {
    set(); const me = await person();
    await me.type(LONG); await me.open('bo'); assert.equal(me.box.text, ''); assert.equal(me.box.line, null);
    await me.type('and you'); assert.equal(me.box.line, LINE);
    await me.open('ada'); assert.equal(me.box.text, LONG); assert.equal(times(me.box.line), 1);
  });
  it(`the storage is ${how}: words under an open picture`, async () => {
    set(); const me = await person();
    await me.look(['north', 'south']); assert.equal(me.viewer.line, null);
    await me.ask('what is this'); assert.equal(me.viewer.line, LINE); assert.equal(me.box.line, null);
    await me.ask(''); assert.equal(me.viewer.line, null);
    await me.ask('what is this'); await me.send(); assert.equal(server.ran.length, 1); assert.equal(times(me.viewer?.line), 0);
    await me.look(['north']); await me.ask('and this'); assert.equal(me.viewer.line, LINE);
    await me.shut(); assert.equal(me.box.text, 'and this'); assert.equal(times(me.box.line), 1);
  });
}
it('full, and then room again: the line goes with the next letter, and the words are there after a load', async () => {
  let me = await person(); await me.type('see'); assert.equal(me.box.line, null);
  full(); await me.type(BIG); assert.equal(me.box.line, LINE);
  roomy(); await me.type(`${BIG} Bye`); assert.equal(me.box.line, null);
  me = await me.again(true); assert.equal(me.box.text, `${BIG} Bye`); assert.equal(me.box.line, null);
});
it('under a picture, and then room again: the line goes with the next letter', async () => {
  const me = await person(); full(); await me.look(['north']); await me.ask(LONG); assert.equal(me.viewer.line, LINE);
  roomy(); await me.ask(`${LONG} Bye`); assert.equal(me.viewer.line, null);
});
it('a second tab fills it: what the first has kept is kept, and what it writes from there is not', async () => {
  const a = await person(), b = await person();
  await a.type('see you'); await b.type(LONG); full(); await sleep(5); await a.rest();
  assert.equal(a.box.line, null); assert.equal(b.box.line, null);
  await a.type(`see you. ${BIG}`); assert.equal(a.box.line, LINE); assert.equal(b.box.line, null);
});
it('a second tab that has a row of its own does not write over the only place that has the words: nothing is said in either', async () => {
  const a = await person(), b = await person();
  W.quota = (k, _, t) => k.startsWith('barkbot.own.') && t === a.t; // no room for its own row, but for the draft all tabs share
  await a.type(LONG); await b.type('something else'); await sleep(5); await a.rest();
  assert.equal(W.disk['barkbot.draft.ada'], LONG); assert.equal(a.box.line, null); assert.equal(b.box.line, null);
});
it('a second tab, with no row either, writes over the only place that has the words: the first says so with no letter more', async () => {
  const a = await person(), b = await person();
  W.quota = (k) => k.startsWith('barkbot.own.');
  await a.type(LONG); assert.equal(a.box.line, null, 'kept in the one place');
  await b.type('something else'); await sleep(5); await a.rest();
  assert.equal(a.box.text, LONG); assert.equal(a.box.line, LINE); assert.equal(b.box.line, null);
});
it('a refusal that the page mends in the same write says nothing', async () => {
  const me = await person(); let no = 0;
  W.quota = (k) => k.startsWith('barkbot.own.') && no++ % 2 === 0; // each first try
  const all = seen(me);
  for (const w of ['s', 'se', 'see', LONG]) await me.type(w);
  W.quota = (k) => k.startsWith('barkbot.own.') && ++no; // its own row never, the shared draft does
  await me.type(`${LONG} Bye`);
  assert.ok(no > 4); assert.equal(all.reduce((n, x) => n + times(x), 0), 0);
});
const MAY = /may have been sent.*ook in the conversation before sending it again\./;
it('beside the line of a message that had no answer: that first, and this once, after it, with no word of sending', async () => {
  W.quota = () => true; const me = await person(); server.next = ['lost'];
  await me.type(LONG); await me.enter(); assert.equal(me.box.text, LONG);
  for (const words of [LONG, `${LONG} Bye`]) {
    if (words !== LONG) await me.type(words);
    assert.match(me.box.line, MAY); assert.ok(me.box.line.endsWith(` ${CANT}`), me.box.line); assert.equal(times(me.box.line), 1);
    assert.doesNotMatch(me.box.line, /Send it/);
  }
  await me.type(''); assert.equal(times(me.box.line), 0);
});
it('the same under a picture', async () => {
  W.quota = () => true; const me = await person(); server.next = ['lost'];
  await me.look(['north']); await me.ask(LONG); await me.send();
  assert.equal(me.viewer.text, LONG); assert.match(me.viewer.line, MAY); assert.ok(me.viewer.line.endsWith(` ${CANT}`), me.viewer.line); assert.equal(times(me.viewer.line), 1);
});
it('a message that was refused, and is not kept: the conversation says why, and this stands over the box', async () => {
  W.quota = () => true; const me = await person(); server.next = ['refuse'];
  await me.type(LONG); await me.enter(); assert.equal(me.box.text, LONG); assert.equal(me.box.line, LINE);
  server.next = ['refuse']; await me.look(['north']); await me.ask(LONG); await me.send(); assert.equal(me.viewer.line, LINE);
});
it('beside the line of a refused message, after a load: that first', async () => {
  let me = await person(); server.next = ['refuse']; await me.type(LONG); await me.enter();
  me = await me.again(); assert.match(me.box.line, /was not sent/); assert.equal(times(me.box.line), 0, 'it is kept');
  W.quota = () => true; await me.type(BIG);
  assert.match(me.box.line, /was not sent/); assert.ok(me.box.line.endsWith(` ${LINE}`), me.box.line); assert.equal(times(me.box.line), 1);
});
it('where some of it was written in another tab: nothing while both are kept, and then this alone', async () => {
  const a = await person(), b = await person();
  await a.type('one thing'); await b.type('another thing'); a.gone(true); b.gone(true);
  full(); const me = await person();
  assert.match(me.box.line ?? '', /written in another tab/); assert.equal(times(me.box.line), 0, 'both are where they were');
  await me.type(`${me.box.text} ${BIG}`); assert.equal(me.box.line, LINE);
});
it('beside why a file was not taken, which has no full stop: that first', async () => {
  W.quota = () => true; const me = await person(); await me.look(['north']); await me.ask(LONG);
  const drop = () => me.t.root.out.find((x) => x.in.includes('Viewer') && x.props?.onDrop).props.onDrop({dataTransfer: {files: [{name: 'plan.txt'}]}, preventDefault() {}});
  drop(); await me.rest(); assert.match(me.viewer.line, /^[^.]+\. This browser can't/); assert.ok(me.viewer.line.endsWith(` ${LINE}`), me.viewer.line);
});
it('two tabs\' words come into one box, and there is no room for both in one place: both are where they were, so nothing is said till more is written', async () => {
  const a = await person(), b = await person();
  await a.type('one thing'); await b.type('another thing'); a.gone(true); b.gone(true);
  W.quota = (k, v) => String(v).includes('one thing') && String(v).includes('another thing');
  const both = (me) => assert.deepEqual(me.box.text.split('\n').sort(), ['another thing', 'one thing']);
  let me = await person(); both(me); assert.equal(times(me.box.line), 0, me.box.line);
  me.gone(true); me = await person(); both(me); assert.equal(times(me.box.line), 0, 'it was so'); // in this tab, loaded again, the other's words would wait 30 s for that tab (this-tab.ts)
  await me.type(`${me.box.text}\nand more`); assert.equal(times(me.box.line), 1);
});
it('two refused messages come into one box, and only their own places have them: nothing is said', async () => {
  const me = await person(); await me.type('one thing'); let go; server.next = [() => new Promise((r) => { go = () => r('refuse'); })];
  await me.enter(false); await me.rest(); await me.type('another thing');
  W.quota = (k) => k.startsWith('barkbot.own.') || k.startsWith('barkbot.draft.'); go(); await me.rest(20);
  assert.deepEqual(me.box.text.split('\n'), ['one thing', 'another thing']);
  const text = me.box.text, line = me.box.line; roomy(); const next = await me.again(true);
  assert.equal(times(line), text.split('\n').every((x) => next.box.text.includes(x)) ? 0 : 1, line);
});
it('refused under a picture, with room: it is kept, so nothing is said', async () => {
  const me = await person(); server.next = ['refuse']; await me.look(['north']); await me.ask(LONG); await me.send();
  assert.equal(me.viewer.text, LONG); assert.equal(times(me.viewer.line), 0);
});
it('another open tab writes on in the draft that is shown here too: that is its own, and nothing is said here', async () => {
  const b = await person(); await b.type(LONG); const a = await person({bot: 'bo'});
  await a.type('and you'); await a.open('ada'); assert.equal(a.box.text, LONG); // it has written, so it hears of other tabs
  await b.type('something else'); await sleep(5); await a.rest(); assert.equal(a.box.text, LONG); assert.equal(a.box.line, null);
});
it('another tab writes, but not over the one place that has the words: nothing is said', async () => {
  const a = await person(), b = await person();
  W.quota = (k, _, t) => (t === a.t ? k.startsWith('barkbot.own.') : k.startsWith('barkbot.draft.'));
  await a.type(LONG); await b.type('something else'); await sleep(5); await a.rest(); assert.equal(W.disk['barkbot.draft.ada'], LONG); assert.equal(a.box.line, null);
});
const ownOf = (t) => import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href);
it('not over a box with no words, whatever the page was told last', async () => {
  const me = await person(), {sayKept} = await ownOf(me.t);
  sayKept('ada', false); await me.rest(); assert.equal(me.box.line, null);
  await me.type('see'); assert.equal(me.box.line, null);
});
it('the words of a bot that is not open went from another tab: nothing is said of what comes there next', async () => {
  const t = await writer(), {notKept} = await ownOf(t);
  W.quota = () => true; t.write(LONG, []); await sleep(20); const {id} = t.m.box;
  await t.show('bo'); assert.equal(notKept('ada'), true); t.o.letGo(id); t.d.letGo(id); assert.equal(notKept('ada'), false);
});
it('room again while a file finds its place: the same write keeps the words, and the line goes', async () => {
  const file = {id: 'f1', name: 'plan.txt', size: '3 B', data: 'YWJj'}, t = await writer(), {notKept} = await ownOf(t); let go;
  t.write('see this', [file]); await sleep(20);
  W.quota = () => true; W.idbMode = (mode) => (mode === 'readwrite' ? {late: 60} : 'ok');
  const sent = t.send(() => new Promise((r) => { go = () => r('ok'); })); await sleep(5);
  t.write(LONG, []); await sleep(5); assert.equal(notKept('ada'), true); roomy();
  await sleep(150); assert.equal(notKept('ada'), false); go?.(); await sent;
});
it('with a file: only the words are meant, and only when they are not kept', async () => {
  const file = {id: 'f1', name: 'plan.txt', size: '3 B', data: 'YWJj'}, t = await writer();
  const {notKept} = await ownOf(t);
  W.idbMode = (mode) => (mode === 'readwrite' ? 'fail' : 'ok');
  t.write('see this', [file]); await sleep(20); assert.equal(notKept('ada'), false, 'the words are kept, the file is not: a load asks for it');
  W.quota = () => true;
  t.write(LONG, [file]); await sleep(20); assert.equal(notKept('ada'), true);
  t.write('', [file]); await sleep(20); assert.equal(notKept('ada'), false, 'no words');
  roomy(); t.write(LONG, [file]); await sleep(20); assert.equal(notKept('ada'), false);
});
it('no write more than before, and none only to see if there is room', async () => {
  const counts = [];
  for (const no of [true, false]) for (const what of ['type', 'ask']) {
    reset(); const me = await person(); if (what === 'ask') await me.look(['north']);
    let keys = []; W.quota = (k) => (keys.push(k), no);
    await me[what]('see'); keys = []; await me[what]('see you'); counts.push(keys.length);
    if (what === 'type') assert.deepEqual(keys.filter((k) => !/^barkbot\.(own|draft|draftid|old)\./.test(k)), []);
  }
  assert.deepEqual(counts, [5, 1, 3, 2]); // as many as before this line was there: refused in the box and under a picture, and the same with room
});

for (let seed = 0; seed < 24; seed++) test(`nearly full, order ${seed}, ${seed * 45} letters of room: said if a load would lose a word, and only then`, async () => {
  reset(); let {me} = await order(seed + 100, seed * 45);
  const {text, line} = me.box, flat = (t) => t.split('\n').filter(Boolean).sort();
  roomy(); me = await me.again(true);
  const lost = flat(text).filter((x) => !flat(me.box.text).includes(x));
  assert.equal(times(line), lost.length ? 1 : 0, JSON.stringify({text, after: me.box.text, line}));
});
