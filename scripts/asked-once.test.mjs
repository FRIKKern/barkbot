// A lost file is asked for once, and by each that is missing: a draft that was written on from another took its line with it, so what both ask for is one file
// (app/src/chat/draft-kept.ts `askedOnce`). Two files of one name are still asked for twice. On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (name, id = name) => ({ id, name, size: '3B', data: 'bm8=' }), A = FILE('a.txt'), B = FILE('b.txt'), C = FILE('c.txt'), IMAGE = (id) => FILE('image.png', id);
const SHORT = 'w1.', LONG = 'a longer letter to Ada about the summer house.', LOCKS = { 'with locks': false, 'without locks': true, 'locks refused': 'refused' };
const STORES = { works: () => 'ok', 'is slow': (what) => (what === 'readwrite' ? { late: 40 } : 'ok'), refuses: (what) => (what === 'readwrite' ? 'fail' : 'ok') };
const open = async (ses) => { const t = await writer('ada', false, ses); await quiet(); return t; };
const quiet = async () => { for (let calm = 0; calm < 3;) { const was = Object.values(W.dbs).map((d) => d.tail); await Promise.all(was); await tick(); await sleep(1); calm = W.tabs.every((t) => !t.open || !t.inbox.length) && Object.values(W.dbs).every((d, i) => d.tail === was[i]) ? calm + 1 : 0; } };
const write = async (t, words, files) => { t.write(words, files); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
const kill = async (...tabs) => { for (const t of tabs) { close(t, true); await tick(); } };
const away = async (t) => { await t.show('bo'); await t.show('ada'); await quiet(); };
/** Written, and the store has not taken the files: they are lost as this page goes. */
const lose = async (t, words, files) => { const was = W.idbMode; W.idbMode = STORES.refuses; await write(t, words, files); W.idbMode = was; };
/** The files that the line over the box asks for, by name. */
const asks = (t) => (/Not kept, so add again: (.*?)\.(?= Some of this| Look in| A later|$)/.exec(t.says() ?? '')?.[1].split(', ') ?? []).sort();
const later = async (want, why, times = 3) => { for (let i = 0; i < times; i++) { const t = await open(); assert.deepEqual(asks(t), want, `${why}: opened ${i + 1}, ${t.says()}`); await shut(t); } };
/** Tab 1 lost `files` in a crash, tab 3 asks for them, and tab 5 shows tab 3's draft, with its line. */
const begin = async (words = SHORT, files = [A], copy) => {
  const one = await open(); await lose(one, words, files); await kill(one); const three = await open(); assert.deepEqual(asks(three), files.map((f) => f.name).sort(), 'control: tab 3 asks');
  const five = await open(copy ? new Map(three.ses) : undefined); assert.deepEqual(asks(five), asks(three), 'control: tab 5 asks'); return { three, five };
};
/** What a closed tab left: the next box to be shown is told of it. */
const found = (o) => { const k = `barkbot.own.ada.page of ${o.id}`; W.disk[k] = JSON.stringify({ botId: 'ada', page: `page of ${o.id}`, text: '', at: 1, ...o }); for (const t of W.tabs) if (t.open) t.ls[k] = W.disk[k]; };

for (const store of Object.keys(STORES)) for (const words of [SHORT, LONG]) for (const how of ['two tabs', 'tab 5 a copy of tab 3', 'four tabs', 'tab 5 shown again'])
  test(`written on, and another file lost: each is asked for once; ${how}, ${words === SHORT ? 'short' : 'long'} words, the store ${store}`, async () => {
    reset(); const { three, five } = await begin(words, [A], how === 'tab 5 a copy of tab 3'); W.idbMode = STORES[store]; let on = `${words} w2.`, want = ['a.txt', 'b.txt'], last = five;
    if (how === 'four tabs') { await write(five, on, []); last = await open(); assert.equal(last.m.box.text, on, 'control: tab 7 shows what tab 5 has'); await lose(last, on += ' w3.', [B]); } else await lose(five, on, [B]);
    if (how === 'tab 5 shown again') { await write(five, on, []); found({ id: 'row b', items: [{ id: 'b', name: 'b.txt' }] }); await away(five); assert.deepEqual(asks(five), want, 'control: told of b.txt'); await shut(three); await away(last); assert.deepEqual(asks(last), want, last.says()); await away(last); assert.deepEqual(asks(last), want, last.says()); }
    if (three.open) await shut(three); if (five !== last) await kill(five); await kill(last); await later(want, how);
    const t = await open(); assert.equal(t.m.box.text, on); W.idbMode = STORES.works; await write(t, on, want.map((name) => FILE(name, `${name} again`))); assert.equal(t.says(), undefined, 'all are added'); await shut(t);
    const u = await open(); assert.deepEqual([u.m.box.text, u.m.box.files.map((f) => f.name), u.says()], [on, want, undefined]);
  });
test('two names lost with tab 1, one of them added again in tab 5: the other is asked for once', async () => {
  reset(); const { three, five } = await begin(SHORT, [A, C]); await write(five, 'w1. w2.', [FILE('a.txt', 'a2')]); await sleep(5); await lose(five, 'w1. w2. w3.', [...five.m.box.files, B]); await shut(three); await kill(five); await later(['b.txt', 'c.txt'], 'a.txt is there');
});
test('names with a comma, a full stop and what the line itself says in them', async () => {
  for (const name of ['a, b.txt', 'a.', 'Not kept, so add again: x']) { reset(); const { three, five } = await (async () => { const one = await open(); await lose(one, 'w1.', [FILE(name)]); await kill(one); return { three: await open(), five: await open() }; })(); const was = five.says(); await lose(five, 'w1. w2.', [B]); await shut(three); await kill(five); const t = await open(); assert.equal(t.says(), was.replace(/\.$/, ', b.txt.'), name); await shut(t); }
});
test('the line that it may have been sent stays, and is said once, beside the files', async () => {
  reset(); const one = await open(); await write(one, 'w1.', [A]); W.idbMode = STORES.refuses; await one.send('500'); await quiet(); await shut(one); for (const d of Object.values(W.dbs)) d.all.clear(); W.idbMode = STORES.works;
  const three = await open(); assert.match(three.says(), /may have been sent/); assert.deepEqual(asks(three), ['a.txt']); const five = await open(); await lose(five, 'w1. w2.', [B]); await shut(three); await kill(five);
  for (let i = 0; i < 3; i++) { const t = await open(); assert.equal(t.says().match(/may have been sent/g).length, 1); assert.deepEqual(asks(t), ['a.txt', 'b.txt'], t.says()); await shut(t); }
});

// Without locks a page that was killed leaves its draft for a day, and each opening reads it again.
for (const [name, nolocks] of Object.entries(LOCKS)) for (const words of [SHORT, LONG]) for (const end of ['killed', 'closed']) test(`opened five times in a row, ${name}, each page ${end}, ${words === SHORT ? 'short' : 'long'} words: the list does not grow`, async () => {
  const real = Date.now; let j = 0; const step = () => { j++; Date.now = () => real() + j * 120_000; };
  try {
    reset(); W.nolocks = nolocks; const one = await open(); await lose(one, words, [A]); await kill(one); step(); const three = await open(), five = await open(); await lose(five, `${words} w2.`, [B]); await (end === 'killed' ? kill : shut)(three, five);
    const got = []; for (let i = 0; i < 5; i++) { step(); const t = await open(); got.push(asks(t).join()); await (end === 'killed' ? kill : shut)(t); }
    // NOT MENDED: tab 3 and tab 5 each have a.txt from tab 1's draft, which is let go of once it is read, and stand side by side then: nothing says it is one file.
    const side = nolocks && words === LONG && end === 'killed'; assert.deepEqual(got, ['a.txt,b.txt', ...Array(4).fill(side ? 'a.txt,a.txt,b.txt' : 'a.txt,b.txt')]);
  } finally { Date.now = real; }
});

// Two files of one name.
for (const [name, nolocks] of Object.entries(LOCKS)) test(`two drafts side by side that each lost an image.png, and one of them b.txt: image.png is asked for twice, ${name}`, async () => {
  const real = Date.now;
  try {
    for (const first of [0, 1]) {
      reset(); W.nolocks = nolocks; const one = await open(), two = await open(); await lose(one, 'w1.', first ? [IMAGE('i1'), B] : [IMAGE('i1')]); await lose(two, 'x1.', first ? [IMAGE('i2')] : [IMAGE('i2'), B]); await kill(one, two);
      for (let i = 1; i < 4; i++) { Date.now = () => real() + i * 120_000; const t = await open(); const n = asks(t).filter((x) => x === 'image.png').length; assert.ok(nolocks ? n >= 2 : n === 2, `opened ${i}: ${t.says()}`); await shut(t); }
    }
  } finally { Date.now = real; }
});
for (const [name, nolocks] of Object.entries(LOCKS)) test(`two drafts side by side that lost files of the same two names: all four are asked for, each time, and the list does not grow, ${name}`, async () => {
  const real = Date.now;
  try {
    reset(); W.nolocks = nolocks; const one = await open(), two = await open(); await lose(one, '', [IMAGE('i1'), B]); await lose(two, LONG, [IMAGE('i2'), FILE('b.txt', 'b2')]); await shut(one); await kill(two); const got = [];
    for (let i = 1; i < 5; i++) { Date.now = () => real() + i * 120_000; const t = await open(); got.push(asks(t).join()); await kill(t); }
assert.deepEqual(got, Array(4).fill('b.txt,b.txt,image.png,image.png'));
  } finally { Date.now = real; }
});
test('tab 3 and tab 5 ask for the same two, and tab 3 is told of two more of those names after: all four are asked for', async () => {
  for (const same of [true, false]) {
    reset(); const { three, five } = await begin(SHORT, [C, IMAGE('i1')]); await write(five, 'w1. w2.', []); for (const f of [FILE('c.txt', 'c2'), IMAGE('i2')]) found({ id: `row ${f.id}`, items: [{ id: f.id, name: f.name }] }), await away(three);
    const all = ['c.txt', 'c.txt', 'image.png', 'image.png']; assert.deepEqual(asks(three), all, `control: ${three.says()}`); await shut(three); let t = five; if (same) await away(five); else await shut(five), t = await open(); for (const name of all) assert.ok(asks(t).filter((x) => x === name).length >= 2, t.says());
  }
});
/** Tab 3 has w1., tab 5 is made by `then` from it, and after that tab 3 is told of a lost file of a tab that had nothing else. */
const told = async (file, then, nolocks = false) => { reset(); W.nolocks = nolocks; const other = await writer('bo'); await quiet(); const three = await open(); await write(three, 'w1.', []); let five = await open(); five = (await then(five)) ?? five; found({ id: `row ${file.id}`, items: [{ id: file.id, name: file.name }] }); await away(three); assert.ok(three.says()?.includes(file.name.replaceAll(', ', ',\u00a0')), 'control: tab 3 is told'); await shut(other); return { three, five }; };
test('tab 3 is told of a lost file after tab 5 began: it is handed on', async () => {
  const { three, five } = await told(A, (t) => lose(t, 'w1. w2.', [B])); await shut(three); await kill(five); await later(['a.txt', 'b.txt'], 'handed on');
});
for (const [name, nolocks] of Object.entries(LOCKS)) test(`tab 5 lost its own image.png, was loaded again and asks for it, and tab 3 is told of another one: both are asked for, ${name}`, async () => {
  const real = Date.now; try {
    const { three, five } = await told(IMAGE('i9'), async (t) => { await lose(t, 'w1. w2.', [IMAGE('i5')]); await kill(t); Date.now = () => real() + 120_000; const again = await open(); assert.ok(asks(again).includes('image.png')); await lose(again, `${again.m.box.text} w3.`, [B]); return again; }, nolocks); await shut(three); await kill(five);
    Date.now = () => real() + 240_000; const t = await open(); assert.equal(asks(t).filter((x) => x === 'image.png').length, 2, t.says());
  } finally { Date.now = real; }
});
test('tab 5 lost a file of its own, with b.txt, and tab 3 is told of another one of that name: both are asked for', async () => {
  for (const name of ['image.png', 'x, y.png']) { const { three, five } = await told(FILE(name, 'i9'), (t) => lose(t, 'w1. w2.', [FILE(name, 'i5'), B])); await shut(three); await kill(five); const t = await open(); assert.equal(t.says().split(name.replaceAll(', ', ',\u00a0')).length, 3, t.says()); }
});

// Not mended: nothing in what is kept tells these from the ones above. This is what happens, not what should.
test('NOT MENDED: a.txt is added again in tab 5 and taken out by hand: the next tab asks for it once more, and only once', async () => {
  for (const store of Object.values(STORES)) { reset(); const { three, five } = await begin(); W.idbMode = store; await write(five, 'w1. w2.', [FILE('a.txt', 'a2')]); await write(five, 'w1. w2.', []); assert.equal(five.says(), undefined); await shut(three, five); await quiet(); await later(['a.txt'], 'asked for once more'); }
});
test('NOT MENDED: tab 5 lost b.txt, and was opened anew while tab 3 stood open, or was written on from in tab 7; c.txt is lost there too: a.txt is asked for twice, not more', async () => {
  reset(); const all = await begin(); await lose(all.five, 'w1. w2.', [B]); const seven = await open(); await lose(seven, 'w1. w2. w3.', [C]); await shut(all.three); await kill(all.five, seven); await later(['a.txt', 'a.txt', 'b.txt', 'c.txt'], 'written on in tab 7');
  reset(); const { three, five } = await begin(); await lose(five, 'w1. w2.', [B]); await kill(five); const again = await open(); assert.deepEqual(asks(again), ['a.txt', 'b.txt']); await lose(again, 'w1. w2. w3.', [C]); await shut(three); await kill(again); await later(['a.txt', 'a.txt', 'b.txt', 'c.txt'], 'it may be a file tab 5 lost itself');
});
test('NOT MENDED: two open tabs are each told of another lost image.png: with b.txt lost as well, image.png is asked for once', async () => {
  const more = async (t) => { found({ id: 'row i5', items: [{ id: 'i5', name: 'image.png' }] }); await write(t, 'w1. w2.', []); await away(t); assert.deepEqual(asks(t), ['image.png'], 'control: tab 5 is told'); await lose(t, 'w1. w2. w3.', [B]); };
  const { three, five } = await told(IMAGE('i9'), more); await shut(three); await kill(five); await later(['b.txt', 'image.png'], 'one of the two is not asked for');
});

// The stand-in page says a line that is found as Composer.tsx `sayBeside` does.
test('only a line is found for a box in use: the box\'s own comes first, and "a later version was sent" is not said there', async () => {
  const { three } = await told(A, async () => {}); await write(three, 'w1.', []); found({ id: 'row x', items: [{ id: 'x', name: 'x.txt' }], line: three.o.LATER });
  await away(three); assert.equal(three.says(), 'Not kept, so add again: a.txt, x.txt.');
});
