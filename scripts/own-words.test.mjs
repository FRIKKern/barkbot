// What a person writes in one tab stays theirs whatever is written in another (app/src/chat/own-draft.ts, draft-kept.ts), on
// lib/tabs.mjs's `writer`: the real modules, a box for each tab. How often over many orders of events: many-tabs.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const { baseOf, once } = await import('../app/src/chat/own-draft.ts');
const LINE = 'Some of this was written in another tab.';
const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' });
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const write = async (t, words, files) => { t.write(words, files); await sleep(3); };
const own = () => Object.keys(W.disk).filter((k) => k.startsWith('barkbot.own.'));
const shut = async (...tabs) => { for (const t of tabs) close(t); await tick(); };
const box = (t) => [t.m.box.text, t.m.box.line];
const start = async () => { reset(); const a = await open(), b = await open(); return { a, b }; };

test('words in two tabs, both closed: the next tab has both, in the order they were written, and says so till its person writes', async () => {
  const { a, b } = await start();
  await write(a, 'from the first'); await write(b, 'from the second'); await shut(a, b);
  const c = await open();
  assert.deepEqual(box(c), ['from the first\nfrom the second', LINE]);
  await write(c, `${c.m.box.text} and more`);
  assert.equal(c.m.box.line || undefined, undefined);
  await shut(c);
  assert.deepEqual(box(await open()), ['from the first\nfrom the second and more', undefined]);
});
test('a tab loaded again has its own words, not what an open one wrote last', async () => {
  const { a, b } = await start();
  await write(a, 'from the first'); await write(b, 'from the second'); await shut(a);
  assert.deepEqual(box(await open()), ['from the first', undefined]);
  assert.equal(b.m.box.text, 'from the second');
});
test('a tab with nothing of its own shows the last draft, and the same draft in two tabs comes back once', async () => {
  const { a, b } = await start();
  await write(a, 'one draft'); await shut(b);
  const c = await open();
  assert.equal(c.m.box.text, 'one draft');
  await shut(a, c);
  assert.deepEqual(box(await open()), ['one draft', undefined]);
});
test('words of a closed tab come when the bot is opened, into no box that is in use', async () => {
  const { a, b } = await start();
  await write(a, 'from the first'); await write(b, 'from the second'); await shut(a); await sleep(30);
  assert.equal(b.m.box.text, 'from the second');
  await b.show('bo'); await b.show('ada'); await sleep(5);
  assert.deepEqual(box(b), ['from the first\nfrom the second', LINE]);
});
for (const [what, how] of [['sent and taken in the other tab', async (b) => { await b.send('ok'); }], ['emptied in the other tab', async (b) => { b.write('', []); }]]) {
  test(`one draft in two tabs, the first closed, ${what}, and that tab closed at once: it is in no box`, async () => {
    reset(); const a = await open(); await write(a, 'one draft'); const b = await open(); await shut(a);
    await how(b); if (!/sent/.test(what)) await tick(); await shut(b);
    assert.equal((await open()).m.box.text, '');
    assert.deepEqual(own(), []);
  });
}
test('a draft emptied in its own tab, and the tab closed in the same moment: it is in no box', async () => {
  const { a, b } = await start();
  await write(a, 'not this'); await write(b, 'but this'); a.write('', []); await shut(a, b);
  assert.deepEqual(box(await open()), ['but this', undefined]);
});
test('a message that came back unsent and was written on in its tab, beside another tab\'s words: each stands once', async () => {
  const { a, b } = await start();
  await write(a, 'a message'); await write(b, 'other words'); await a.send('refuse'); await write(a, `${a.m.box.text}, longer`); await shut(a, b);
  assert.equal((await open()).m.box.text, 'other words\na message, longer');
});
test('a draft read in a second tab and written on in both: what they began from stands once', async () => {
  reset(); const a = await open(); await write(a, 'the start'); const b = await open();
  await write(b, 'the start of b'); await write(a, 'the start of a'); await shut(a, b);
  assert.deepEqual(box(await open()), ['the start of b\nof a', LINE]);
});
test('what several began from: once if words were added before or after, both whole if it was changed, and a draft that a later one began from is that one', () => {
  const x = { id: 'x', text: 'call Ada today', items: [], draft: true }, bases = [baseOf('x', x.text)];
  const of = (id, text, more) => ({ id, text, items: [], draft: true, bases, ...more });
  const stand = (...all) => once(all).map((y) => y.text);
  assert.deepEqual(stand(x, of('y', 'call Ada today at six')), ['call Ada today at six']);
  assert.deepEqual(stand(of('y', 'call Ada today at six'), of('z', 'first call Ada today please')), ['call Ada today at six', 'first\nplease']);
  assert.deepEqual(stand(of('y', 'call Ada today at six'), of('z', 'call Bea today')), ['call Ada today at six', 'call Bea today']);
  assert.deepEqual(stand(of('y', 'call Ada today at six'), of('z', 'call Ada todayish')), ['call Ada today at six', 'call Ada todayish'], 'no word is cut in two');
  assert.deepEqual(stand({ ...x, draft: false }, of('y', 'call Ada today at six')), ['call Ada today', 'at six'], 'a message keeps its line');
  assert.deepEqual(once([of('y', '', { items: ['f', 'g'] }), of('z', 'words', { items: ['g', 'h'] })]).map((y) => y.items), [['f', 'g'], ['h']]);
});
test('a file in two tabs, taken out in one or sent from it: the other tab has it still when it is closed', async () => {
  for (const how of ['out', 'sent']) {
    reset(); const a = await open(); await write(a, 'see this', [FILE('one.txt')]); const b = await open();
    await write(a, 'see this one', a.m.box.files); await write(b, 'or this', b.m.box.files);
    if (how === 'out') await write(b, 'or this', []); else await b.send('ok');
    await sleep(20); await shut(a, b);
    const c = await open();
    assert.deepEqual([c.m.box.files.map((f) => f.name), /Not kept/.test(c.m.box.line ?? '')], [['one.txt'], false], how);
  }
});
test('a file that came with a closed tab\'s draft, taken out with it: it is in no box after', async () => {
  reset(); const a = await open(); await write(a, 'see this', [FILE('one.txt')]); await sleep(20); await shut(a);
  const b = await open(); assert.equal(b.m.box.files.length, 1);
  b.write('', []); await sleep(20); await shut(b);
  assert.deepEqual((await open()).m.box.files, []);
});
test('a store that is slow to answer: what is typed before the kept draft is read is kept beside it', async () => {
  reset(); const a = await open(); await write(a, 'kept', [FILE('one.txt')]); await shut(a);
  const b = await writer('bo'); W.idbMode = (m) => (m === 'readwrite' ? { late: 2500 } : 'ok');
  void b.write('for bo'); void b.show('ada'); b.write('typed at once'); await shut(b);
  W.idbMode = () => 'ok'; await sleep(2600);
  const c = await open();
  assert.deepEqual(c.m.box.text.split('\n').sort(), ['kept', 'typed at once']);
});
test('a hundred closed tabs: their words come once, and one row is left; emptied, none is', async () => {
  reset(); await shut(await open()); const all = [];
  for (let i = 0; i < 100; i++) { const t = await writer('bo'); all.push(t); }
  for (const t of all) await t.show('ada');
  for (const [i, t] of all.entries()) t.write(`words ${i}`);
  await sleep(50); assert.equal(own().length, 100); await shut(...all);
  const c = await open();
  assert.equal(new Set(c.m.box.text.split('\n')).size, 100);
  assert.equal(own().length, 1);
  c.write('', []); await tick();
  assert.deepEqual(own(), []);
});
