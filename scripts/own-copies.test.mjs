// The same draft in two tabs, sent or emptied in one of them (app/src/chat/own-draft.ts `settle`): the other tab's copy is let go of
// only if it is exactly what was sent or emptied. One letter more, also one written in the same moment, and it stays. An older version of
// it stays too, and its line says so. On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const OTHER = 'Some of this was written in another tab.', LATER = 'A later version of this was sent. Look in the conversation before sending it.';
const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' });
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const write = async (t, words, files) => { t.write(words, files); await sleep(3); };
const shut = async (...tabs) => { for (const t of tabs) close(t); await tick(); };
const box = (t) => [t.m.box.text, t.m.box.line || undefined];
const HOW = { sent: async (t) => { await t.send('ok'); await sleep(20); }, emptied: async (t) => { t.write('', []); await sleep(5); } };
/** A holds `a`, B reads it and makes it `b`. */
const two = async (a, b, files) => { reset(); const A = await open(); await write(A, a, files); const B = await open(); if (b !== undefined) await write(B, b); return { A, B }; };
/** What stands there when A is loaded again, and when all were closed. */
const after = async (A, B) => { await shut(A); const again = await open(), its = box(again); await shut(again, B); const last = await open(); assert.deepEqual(box(last), its, 'closed and opened once more'); return its; };

for (const [how, done] of Object.entries(HOW)) {
  test(`${how}: a copy that is exactly it goes, and its tab's screen is left as it is`, async () => {
    for (const b of [undefined, 'can you, no']) {
      const { A, B } = await two('can you', b);
      if (b) await write(B, 'can you');
      await done(B);
      if (how === 'emptied' || b) assert.equal(A.m.box.text, 'can you');
      assert.deepEqual(await after(A, B), ['', undefined], b ? 'corrected and corrected back' : 'as it was read');
    }
  });
  test(`${how}: one letter more in the other tab, and it stays whole`, async () => {
    const { A, B } = await two('can you'); await write(A, 'can you c'); await done(B);
    assert.deepEqual(await after(A, B), ['can you c', undefined]);
  });
  for (const first of ['before', 'after']) test(`${how}: one letter more in the other tab in the same moment, just ${first}: it stays whole`, async () => {
    for (const late of [0, 5, 40]) {
      const { A, B } = await two('can you'); W.late = () => late;
      if (first === 'before') A.write('can you c');
      const p = done(B);
      if (first === 'after') A.write('can you c');
      await p; await sleep(100); W.late = null;
      assert.deepEqual(await after(A, B), ['can you c', undefined], `news ${late} ms late`);
    }
  });
  test(`${how}: an older version of it stays, and its line says so till its person writes`, async () => {
    for (const [a, b] of [['can you', 'can you call Ada'], ['see you tomorow', 'see you tomorrow'], ['AAA', 'BBB']]) {
      const { A, B } = await two(a, b); await done(B);
      const line = how === 'sent' ? LATER : OTHER;
      assert.deepEqual(await after(A, B), [a, line]);
      const c = await open(); await write(c, `${a}, more`);
      assert.deepEqual(box(c), [`${a}, more`, undefined]);
    }
  });
  test(`${how}: a file more in the other tab, and it stays; the same file in both goes with it`, async () => {
    const { A, B } = await two('see this', undefined, [FILE('one.txt')]);
    await write(A, 'see this', [...A.m.box.files, FILE('two.txt')]); await done(B); await shut(A);
    const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), c.m.box.line || undefined], ['see this', ['one.txt', 'two.txt'], undefined]);
    const less = await two('see this', undefined, [FILE('one.txt')]); await write(less.B, 'see this', []); await done(less.B); await sleep(20); await shut(less.A, less.B);
    const l = await open(); assert.deepEqual([l.m.box.text, l.m.box.files.map((f) => f.name), l.m.box.line], ['see this', ['one.txt'], how === 'sent' ? LATER : OTHER], 'a file less in what was sent');
    const same = await two('see this', 'see this one', [FILE('one.txt')]); await write(same.B, 'see this'); await done(same.B); await shut(same.A, same.B);
    const d = await open(); assert.deepEqual([d.m.box.text, d.m.box.files], ['', []]);
  });
}
test('the tab that sent the later version, the other one closed: the line is true there too, and names no other tab as the one that sent', async () => {
  const { A, B } = await two('can you', 'can you call Ada'); await HOW.sent(B); await shut(A);
  await B.show('bo'); await B.show('ada'); await sleep(5);
  assert.deepEqual(box(B), ['can you', LATER]); assert.equal(B.o.LATER, LATER); assert.doesNotMatch(LATER, /tab/);
});
test('refused, not sent: nothing is let go of', async () => {
  const { A, B } = await two('can you', 'can you call Ada'); await B.send('refuse'); await sleep(20);
  await shut(A); assert.deepEqual(box(await open()), ['can you', undefined]);
});
test('the same words written in two tabs, not one read from the other: emptied in one, they stay in the other', async () => {
  reset(); const A = await open(), B = await open(); await write(A, 'thanks'); await write(B, 'thanks'); await HOW.emptied(B);
  assert.deepEqual(await after(A, B), ['thanks', undefined]);
});
test('a copy that went, and its tab, still open, is written on in: words and file are kept again', async () => {
  for (const [how, done] of Object.entries(HOW)) {
    const { A, B } = await two('see this', 'see this one', [FILE('one.txt')]); await write(B, 'see this'); await done(B);
    await write(A, 'see this, too'); await sleep(20); await shut(A, B);
    const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), c.m.box.line || undefined], ['see this, too', ['one.txt'], undefined], how);
  }
});
test('no locks: a tab that was quiet for a minute may be open still: what it holds is shown in the next one, and not let go of there', async () => {
  const real = Date.now; let off = 0; Date.now = () => real() + off;
  try {
    reset(); W.nolocks = true;
    const A = await open(); await write(A, 'can you'); off += 70_000;
    W.late = () => 5;
    const B = await writer(); A.write('can you c'); await sleep(50); W.late = null;
    assert.equal(B.m.box.text, 'can you');
    B.write('', []); await sleep(20); await shut(A, B);
    assert.deepEqual(box(await open()), ['can you c', undefined]);
    reset(); W.nolocks = true;
    const a = await open(); await write(a, 'can you'); off += 70_000;
    const b = await open(); await write(b, 'can you call Ada'); b.write('', []); await sleep(20); await shut(a, b);
    assert.deepEqual(box(await open()), ['can you', OTHER], 'an older version of what was emptied there');
  } finally { Date.now = real; reset(); }
});
test('a message with a file came back to its box; another tab, which had shown it, writes something else; the first writes on: the file is there after', async () => {
  const { A, B } = await two('see this', undefined, [FILE('one.txt')]); await A.send('refuse'); await sleep(20);
  await write(B, 'other words'); await sleep(20); await write(A, 'see this, please'); await sleep(20); await shut(A);
  const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), /Not kept/.test(c.m.box.line ?? '')], ['see this, please', ['one.txt'], false]);
});
// Not sent and not emptied: an older version in a closed tab goes only if the later one still holds all of it.
const LONG = 'a longer letter to Ada about the summer';
for (const [what, a, b] of [['changed in the middle', 'see you tomorow at six', 'see you tomorrow at six'], ['taken away', 'call Ada and Bea', 'call Ada'], ['a letter more in its last word', 'I can', "I can't"], ['all replaced', 'AAA', 'BBB'], ['long, changed in the middle', `${LONG} house`, `${LONG.replace('Ada', 'Bea')} house`]]) {
  test(`not sent, ${what}: the older version stays whole beside the later one, and the line says so`, async () => {
    for (const first of ['A', 'B']) {
      const { A, B } = await two(a, b);
      if (first === 'A') { await shut(A); await write(B, `${b} and`); await write(B, b); await shut(B); } else await shut(B, A);
      const c = await open(); assert.deepEqual(box(c), [`${a}\n${b}`, OTHER], `${first} closed first`);
      await shut(c); assert.deepEqual(box(await open()), [`${a}\n${b}`, OTHER], 'closed and opened once more');
    }
  });
}
test('not sent, for a while more and then all replaced, the first tab closed meanwhile: what it held stays', async () => {
  const { A, B } = await two('AAA', 'AAA and more'); await shut(A); await write(B, 'AAA and more yet'); await sleep(9); await write(B, 'BBB');
  await B.show('bo'); await B.show('ada'); await sleep(5);
  assert.deepEqual(box(B), ['AAA\nBBB', OTHER]); await shut(B);
  assert.deepEqual(box(await open()), ['AAA\nBBB', OTHER]);
});
test('not sent, a file taken out: the older version stays with it, and the line says so', async () => {
  const { A, B } = await two('see this', undefined, [FILE('one.txt')]); await write(B, 'see this', []); await sleep(20); await shut(A, B);
  for (const again of ['opened', 'once more']) {
    const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), c.m.box.line], ['see this\nsee this', ['one.txt'], OTHER], again); await shut(c);
  }
});
test('not sent, only added to, before or after: the older version is in the later one, and stands once', async () => {
  for (const a of ['ok', LONG]) for (const b of [`${a} now`, `now ${a}`, `so ${a} now`, `${a}, please`, `${a}!`]) {
    const { A, B } = await two(a, b); await shut(A, B);
    const c = await open(); assert.deepEqual(box(c), [b, undefined]); await shut(c);
    assert.deepEqual(box(await open()), [b, undefined], 'closed and opened once more');
  }
  const { A, B } = await two('see this', undefined, [FILE('one.txt')]); await write(B, 'see this too', [...B.m.box.files, FILE('two.txt')]); await sleep(20); await shut(A, B);
  const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), c.m.box.line || undefined], ['see this too', ['one.txt', 'two.txt'], undefined]);
});
test('no locks: an older version of a page that had no moment to say that it went comes beside the later one once; taken out there, it stays out', async () => {
  const real = Date.now; let off = 0; Date.now = () => real() + off;
  try {
    reset(); W.nolocks = true;
    const A = await open(); await write(A, 'AAA'); const B = await open(); await write(B, 'BBB'); close(A, true); await shut(B); off += 70_000;
    const c = await open(); assert.deepEqual(box(c), ['AAA\nBBB', OTHER]);
    await write(c, 'BBB'); await shut(c); assert.deepEqual(box(await open()), ['BBB', undefined]);
  } finally { Date.now = real; reset(); }
});
