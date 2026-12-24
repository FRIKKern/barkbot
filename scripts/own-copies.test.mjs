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
/** Waits till the store of files has this one for the bot, or has let go of it: a tab closed before that leaves it as it was. */
const stored = async (name, has = true) => { const is = () => !!W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.name === name); for (let i = 0; i < 1000 && is() !== has; i++) await sleep(5); assert.equal(is(), has, `${name} in the store`); };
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
    const same = await two('see this', 'see this one', [FILE('one.txt')]); await write(same.B, 'see this'); await done(same.B); await stored('one.txt', false); await shut(same.A, same.B);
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
const SENT = 'This was sent from another tab. Look in the conversation before sending it again.';
/** A holds a draft; B reads it, adds a word, takes it out again and sends. */
const sentToo = async (files) => { const { A, B } = await two('can you', 'can you please', files); await write(B, 'can you'); assert.equal(A.says(), undefined, 'not sent yet'); await HOW.sent(B); return { A, B }; };
test('sent from another tab, and still on the screen here: the line says so before Enter, also after going to another bot and back, and till its person writes', async () => {
  for (const files of [undefined, [FILE('one.txt')]]) {
    const { A } = await sentToo(files);
    assert.deepEqual([A.m.box.text, A.m.box.files.length, A.says()], ['can you', files ? 1 : 0, SENT]);
    await A.show('bo'); assert.equal(A.says(), undefined); await A.show('ada'); await sleep(5);
    assert.deepEqual([A.m.box.text, A.says()], ['can you', SENT]);
    await write(A, 'can you c'); assert.equal(A.says(), undefined); await write(A, 'can you'); assert.equal(A.says(), undefined, 'written again');
  }
});
test('the same while the other bot is open here', async () => {
  const { A, B } = await two('can you', 'can you please'); await A.show('bo'); await write(B, 'can you'); await HOW.sent(B);
  await A.show('ada'); await sleep(5); assert.deepEqual([A.m.box.text, A.says()], ['can you', SENT]);
});
test('a later version sent from another tab: the open tab says so too, as it does loaded again', async () => {
  const { A, B } = await two('can you', 'can you call Ada'); await HOW.sent(B);
  assert.deepEqual([A.m.box.text, A.says()], ['can you', LATER]); assert.deepEqual(await after(A, B), ['can you', LATER]);
});
test('emptied, refused, or the same words written in both tabs and sent from one: nothing is said of sending', async () => {
  const { A, B } = await two('can you', 'can you please'); await write(B, 'can you'); await B.send('refuse'); await sleep(20); assert.equal(A.says(), undefined, 'refused');
  await HOW.emptied(B); assert.equal(A.says(), undefined, 'emptied');
  reset(); const a = await open(), b = await open(); await write(a, 'thanks'); await write(b, 'thanks'); await HOW.sent(b); assert.equal(a.says(), undefined);
});
test('a message that was refused stands in its box, and just that is sent from another tab: the line says so, once', async () => {
  for (const [end, left] of [['refuse', 'This message was not sent (runtime unavailable). '], ['lost', 'This message had no answer from Barkpark, so it may have been sent. ']]) {
    const { A, B } = await two('can you'); await A.send(end); await sleep(20); await shut(B); const C = await open(); assert.equal(C.m.box.text, 'can you');
    await write(C, 'can you please'); await write(C, 'can you'); await HOW.sent(C);
    assert.deepEqual([A.m.box.text, A.says()], ['can you', `${left}${SENT}`], end);
    await A.show('bo'); await A.show('ada'); await sleep(5); assert.equal(A.says(), `${left}${SENT}`);
    await write(A, 'can you c'); await sleep(5); assert.equal(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.old.')).length, 0, 'nothing is left of it');
  }
});
const NOT = 'This message was not sent (runtime unavailable). ', AGAIN = 'Send it again when the computer is reachable.';
test('a message that was refused stands in its box, and a later version of it is sent from another tab: the line says later, not just this', async () => {
  const { A, B } = await two('can you'); await A.send('refuse'); await sleep(20); await shut(B); const C = await open(); await write(C, 'can you please'); await HOW.sent(C);
  assert.deepEqual([A.m.box.text, A.says()], ['can you', `${NOT}${LATER}`]);
});
test('a message that was refused was written from what another tab has: that tab sends the same, and the line says so; sent as something else, it says nothing', async () => {
  for (const [b, line] of [['can you', `${NOT}${SENT}`], ['can you call', `${NOT}${AGAIN}`]]) {
    const { A, B } = await two('can you', 'can you please'); await write(B, b); await B.send('refuse'); await sleep(20); assert.equal(B.says(), `${NOT}${AGAIN}`); await HOW.sent(A);
    assert.deepEqual([B.m.box.text, B.says()], [b, line]); await B.show('bo'); await B.show('ada'); await sleep(5); assert.deepEqual([B.m.box.text, B.says()], [b, line]);
    await shut(A, B); const last = await open(); assert.equal(last.m.box.text, b, 'it stays, also when all are closed'); assert.equal(last.says()?.includes(SENT) ?? false, line.includes(SENT));
  }
  const { A, B } = await two('can you', 'can you please'); await write(B, 'can you'); await B.send('refuse'); await sleep(20); await shut(B); await HOW.emptied(A); await sleep(5); assert.equal((await open()).m.box.text, 'can you', 'one that was not sent stays');
});
test('no more than one line sends its person to the conversation', async () => {
  const { A } = await sentToo(), { sentToo: say } = A.o, id = A.m.box.id; assert.equal(say('ada', id, LATER), SENT, 'just it, no later version'); const times = (l) => l.match(/ook in the conversation/g).length;
  for (const line of [LATER, 'It had no answer, so it may have been sent: look in the conversation before sending it again.', `Refused. ${LATER} ${OTHER}`]) assert.equal(times(say('ada', id, line)), 1, line);
});
test('a file that a third tab holds, with words of its own, stays there when an exact copy of what was sent goes', async () => {
  const { A, B } = await two('see this', 'see this one', [FILE('one.txt')]); const C = await open(); await write(C, 'and this from me'); await write(B, 'see this'); await sleep(20);
  await HOW.sent(B); await sleep(20); await shut(A, B, C);
  const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), /Not kept/.test(c.m.box.line ?? '')], ['and this from me', ['one.txt'], false]);
});
test('a message that stands in the box of an open tab, and its copy is emptied in another: it is kept, and is there when that tab is loaded again', async () => {
  const { A, B } = await two('can you'); await A.send('refuse'); await sleep(20); await shut(B); const C = await open();
  await write(C, 'can you please'); await write(C, 'can you'); await HOW.emptied(C); await sleep(5); await shut(A);
  assert.equal((await open()).m.box.text, 'can you');
});
/** What stands in the box of the open bot, words and files. */
const holds = (t) => [t.m.box.text, t.m.box.files.map((f) => f.name)];
for (const [what, words, files] of [['words', 'theirs', []], ['words that stand in the other by chance', 'in', []], ['a file', '', [FILE('one.txt')]]]) for (const times of [1, 2]) test(`a closed tab's draft (${what}) found for a box in use, and the bot left before it was drawn, ${times} time(s): it comes the next time, once, and a key takes nothing away`, async () => {
  reset(); const A = await open(), B = await open(); await write(A, 'mine'); await write(B, words, files); for (const f of files) await stored(f.name); await shut(B);
  for (let i = 0; i < times; i++) { await A.show('bo'); await A.show('ada', false); }
  await A.show('bo'); await A.show('ada'); await sleep(5);
  const text = ['mine', words].filter(Boolean).join('\n'), names = files.map((f) => f.name);
  assert.deepEqual(holds(A), [text, names]); await write(A, `${text}, more`); await sleep(20); await shut(A);
  const c = await open(); assert.deepEqual(holds(c), [`${text}, more`, names]); assert.doesNotMatch(c.m.box.line ?? '', /Not kept/);
});
test('the same with a key pressed before it was drawn: it is kept; and what is deleted once it was drawn stays out', async () => {
  reset(); const A = await open(), B = await open(); await write(A, 'mine'); await write(B, 'theirs'); await shut(B);
  await A.show('bo'); await A.show('ada', false); await write(A, 'mine!'); await A.show('bo'); await A.show('ada'); await sleep(5);
  assert.deepEqual(A.m.box.text.split('\n').sort(), ['mine!', 'theirs']);
  await write(A, 'mine!'); await A.show('bo'); await A.show('ada'); await sleep(5); assert.equal(A.m.box.text, 'mine!'); await shut(A);
  assert.equal((await open()).m.box.text, 'mine!');
});
test('the same with a key pressed just before it is drawn, and no other bot between: what the box then got is its own, and deleted there it stays out', async () => {
  reset(); const A = await open(), B = await open(); await write(A, 'mine'); await write(B, 'theirs'); const id = B.m.box.id; await shut(B);
  await A.show('bo'); await A.show('ada', false); await write(A, 'mine!'); assert.ok(!A.o.bases.get('ada')?.some((b) => b.id === id)); A.d.drawn('ada'); await write(A, 'mine!\ntheirs');
  assert.ok(A.o.bases.get('ada').some((b) => b.id === id), 'it began from both');
  await write(A, 'mine!'); await A.show('bo'); await A.show('ada'); await sleep(5); assert.equal(A.m.box.text, 'mine!'); await shut(A);
  assert.equal((await open()).m.box.text, 'mine!');
});
test('the same, and what stands there is sent without having got it: nothing is said of the closed tab\'s own words', async () => {
  reset(); const A = await open(), B = await open(); await write(A, 'mine'); await write(B, 'theirs'); await shut(B);
  await A.show('bo'); await A.show('ada', false); await HOW.sent(A); await shut(A);
  assert.deepEqual(box(await open()), ['theirs', undefined]);
});
test('the same for a message of a closed tab that was not sent: it comes the next time', async () => {
  reset(); const A = await open(), B = await open(); await write(A, 'mine'); await write(B, 'a message'); await B.send('refuse'); await sleep(20); await shut(B);
  await A.show('bo'); await A.show('ada', false); await A.show('bo'); await A.show('ada'); await sleep(5);
  assert.deepEqual(A.m.box.text.split('\n').sort(), ['a message', 'mine']); await write(A, `${A.m.box.text}, more`); await sleep(20); await shut(A);
  assert.match((await open()).m.box.text, /a message/);
});
test('what an open tab\'s draft began from is written in another box too, and its tab is closed: it stands there once', async () => {
  reset(); const D = await open(), Z = await open(); await write(Z, 'first'); const A = await open(); await write(A, 'first more'); await write(D, 'of the closed'); await A.show('bo'); await A.show('ada'); await write(A, 'first more!'); await shut(D);
  const N = await open(); assert.equal(N.m.box.text, 'of the closed'); await write(N, 'of the closed first'); await shut(Z); await N.show('bo'); await N.show('ada'); await sleep(5); assert.equal(N.m.box.text, 'of the closed first');
});
