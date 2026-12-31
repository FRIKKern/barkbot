// The same draft in two tabs, sent or emptied in one of them (app/src/chat/own-draft.ts `settle`): the other tab's copy is let go of
// only if it is exactly what was sent. Emptied, it stays with a tab that is open (open-tab-emptied.test.mjs). One letter more, also one written in the same moment, and it stays. An older version of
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
  test(`${how}: a copy that is exactly it ${how === 'sent' ? 'goes' : 'stays with its tab, which is open'}, and its tab's screen is left as it is`, async () => {
    for (const b of [undefined, 'can you, no']) {
      const { A, B } = await two('can you', b);
      if (b) await write(B, 'can you');
      await done(B);
      if (how === 'emptied' || b) assert.equal(A.m.box.text, 'can you');
      assert.deepEqual(await after(A, B), [how === 'sent' ? '' : 'can you', undefined], b ? 'corrected and corrected back' : 'as it was read');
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
  test(`${how}: a file more in the other tab, and it stays; the same file in both goes with it, if it was sent`, async () => {
    const { A, B } = await two('see this', undefined, [FILE('one.txt')]);
    await stored('two.txt', false);
    A.write('see this', [...A.m.box.files, FILE('two.txt')]); await stored('two.txt');
    await done(B); await shut(A);
    const c = await open(); assert.deepEqual([c.m.box.text, c.m.box.files.map((f) => f.name), c.m.box.line || undefined], ['see this', ['one.txt', 'two.txt'], undefined]);
    const less = await two('see this', undefined, [FILE('one.txt')]); await write(less.B, 'see this', []); await done(less.B); await sleep(20); await shut(less.A, less.B);
    const l = await open(); assert.deepEqual([l.m.box.text, l.m.box.files.map((f) => f.name), l.m.box.line], ['see this', ['one.txt'], how === 'sent' ? LATER : OTHER], 'a file less in what was sent');
    const same = await two('see this', 'see this one', [FILE('one.txt')]); await write(same.B, 'see this'); await done(same.B); if (how === 'sent') await stored('one.txt', false); else await sleep(20); await shut(same.A, same.B);
    const d = await open(); assert.deepEqual([d.m.box.text, d.m.box.files.map((f) => f.name)], how === 'sent' ? ['', []] : ['see this', ['one.txt']]);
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
test('a message that was refused was written from what another tab has: that tab sends the same, and the line says so; sent as something else, it says that some of it was sent', async () => {
  for (const [b, line] of [['can you', `${NOT}${SENT}`], ['can you call', `${NOT}Some of this was sent already. Look in the conversation before sending it.`]]) {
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
/** B, whose box is empty, opens the bot and leaves it before what was found is drawn; Z writes for it meanwhile. */
const early = async (other, set = (A) => write(A, 'of the closed')) => { reset(); const B = await open('bo'), Z = await open(), A = await open(); await set(A); await sleep(20); await shut(A); await B.show('ada', false); await B.show('bo'); await other(Z, B); return { B, Z }; };
const lines = (t) => t.m.box.text.split('\n').sort();
test('an empty box, left before a closed tab\'s words were drawn in it, and another tab writes for the bot: they come the next time, once', async () => {
  for (const other of [async () => {}, (Z) => write(Z, 'of z'), async (Z) => { await write(Z, 'of z'); await write(Z, '', []); }, async (Z) => { await write(Z, 'of z'); await HOW.sent(Z); }]) {
    const { B, Z } = await early(other); await B.show('ada'); await sleep(5); assert.deepEqual(holds(B), ['of the closed', []]);
    await write(B, 'of the closed, more'); await shut(B, Z); const c = await open(), all = lines(c); assert.equal(all.filter((l) => l.startsWith('of the closed')).join(), 'of the closed, more');
  }
});
test('the same twice; with a file; and with what is typed before it is read again: nothing goes', async () => {
  { const { B } = await early((Z) => write(Z, 'of z')); for (const _ of [1, 2]) { await B.show('ada', false); await B.show('bo'); } await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, 'of the closed'); }
  { const { B } = await early((Z) => write(Z, 'of z', [FILE('z.txt')]), (A) => write(A, 'see', [FILE('one.txt')])); await B.show('ada'); await sleep(20); assert.deepEqual([holds(B), /Not kept/.test(B.m.box.line ?? '')], [['see', ['one.txt']], false]); }
  { const { B, Z } = await early((Z) => write(Z, 'of z')); const p = B.show('ada'); B.write('typed'); await p; await sleep(5); assert.deepEqual(lines(B), ['of the closed', 'typed']); await shut(B, Z); assert.deepEqual(lines(await open()).filter((l) => l !== 'of z'), ['of the closed', 'typed']); }
});
test('the same, and the tab is closed instead of the bot being opened again: they are there for the next one', async () => {
  const { B, Z } = await early((Z) => write(Z, 'of z')); await shut(B, Z); assert.deepEqual(lines(await open()), ['of the closed', 'of z']);
});
test('the same for a closed tab\'s message that was not sent: it comes with its line', async () => {
  const { B } = await early((Z) => write(Z, 'of z'), async (A) => { await write(A, 'a message'); await A.send('refuse'); }); await B.show('ada'); await sleep(5);
  assert.equal(B.m.box.text, 'a message'); assert.match(B.m.box.line, /not sent/);
});
test('the same with full storage: no room to say it again, and nothing goes', async () => {
  const { B, Z } = await early((Z) => write(Z, 'of z')); W.quota = (k) => k.startsWith('barkbot.own.ada.') && !k.endsWith(B.o.thisPage()); await B.show('ada'); W.quota = () => false; await shut(B, Z);
  assert.ok(lines(await open()).includes('of the closed'));
});
test('the same without locks: a tab says itself that the words are nobody\'s now', async () => {
  reset(); W.nolocks = true; try { const B = await open('bo'), Z = await open(), A = await open(); await write(A, 'of the closed'); await shut(A); await B.show('ada', false); await B.show('bo'); await write(Z, 'of z'); await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, 'of the closed'); } finally { reset(); }
});
test('drawn and then emptied, sent, or deleted in part: it stays so when the bot is opened again', async () => {
  for (const then of [HOW.emptied, HOW.sent]) { reset(); const A = await open(), B = await open('bo'); await write(A, 'of the closed'); await shut(A); await B.show('ada'); await sleep(5); await then(B); await B.show('bo'); await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, ''); }
});
test('an empty box, and a key pressed before what was found is drawn: words, a file and a message that was not sent all come the next time, also in another tab', async () => {
  for (const [what, set, text, files] of [['words and a file', (A) => write(A, 'theirs', [FILE('one.txt')]), 'theirs', ['one.txt']], ['a message', async (A) => { await write(A, 'theirs'); await A.send('refuse'); }, 'theirs', []]]) for (const closed of [false, true]) {
    const { B } = await early(async (_Z, B) => { await B.show('ada', false); await write(B, 'new'); await sleep(20); }, set);
    if (!closed) { await B.show('bo'); await B.show('ada'); await sleep(20); assert.deepEqual([lines(B), B.m.box.files.map((f) => f.name)], [['new', text], files], what); await write(B, `${B.m.box.text}, more`); await sleep(20); }
    await shut(B); const c = await open(); assert.deepEqual([c.m.box.text.replace(', more', '').split('\n').sort(), c.m.box.files.map((f) => f.name)], [['new', text], files], `${what}, ${closed ? 'closed' : 'and on'}`);
    assert.doesNotMatch(c.m.box.line ?? '', /Not kept/); await write(c, 'new'); await sleep(20); await shut(c); assert.equal((await open()).m.box.text, 'new', 'deleted, it stays out');
  }
});
test('the same key, and it is drawn after all: the box has both, once, and nothing is left of it elsewhere', async () => {
  for (const send of [false, true]) {
    const { B, Z } = await early(async () => {}, async (A) => { await write(A, 'theirs'); if (send) await A.send('refuse'); }); await B.show('ada', false); await write(B, 'new'); assert.ok(!B.o.bases.get('ada').some((b) => b.h)); B.d.drawn('ada'); assert.equal(B.o.bases.get('ada').filter((b) => b.h).length, 1, 'it began from what was found'); await write(B, 'theirs\nnew'); await sleep(20);
    const kept = Object.keys(W.disk).filter((k) => /^barkbot\.(own|out)\./.test(k)); assert.deepEqual(kept, [`barkbot.own.ada.${B.o.thisPage()}`]); await write(B, 'new'); await shut(B, Z); assert.equal((await open()).m.box.text, 'new');
  }
});
test('the same key, and that is sent: nothing is said of what was found and not drawn', async () => {
  const { B } = await early(async (_Z, B) => { await B.show('ada', false); await write(B, 'new'); await HOW.sent(B); }); await shut(B); assert.deepEqual(box(await open()), ['of the closed', undefined]);
  reset(); const A = await open(), C = await open('bo'); await write(A, 'can you'); await C.show('ada', false); await write(C, 'new'); await HOW.sent(C); assert.deepEqual([A.m.box.text, A.says()], ['can you', undefined], 'an open tab\'s, only shown');
});
test('a closed tab\'s message found for a box in use, and a key before it is drawn: it comes the next time, also when the tab is closed, or sends', async () => {
  for (const then of ['back', 'closed', 'sent']) {
    reset(); const A = await open(), B = await open(); await write(A, 'mine'); await write(B, 'a message'); await B.send('refuse'); await sleep(20); await shut(B);
    await A.show('bo'); await A.show('ada', false); if (then === 'sent') await HOW.sent(A); else await write(A, 'mine!'); await sleep(20);
    let t = A; if (then === 'closed') { await shut(A); t = await open(); } else { await A.show('bo'); await A.show('ada'); await sleep(5); }
    assert.deepEqual(lines(t), then === 'sent' ? ['a message'] : ['a message', 'mine!'], then); assert.match(t.m.box.line, /not sent/);
    await write(t, 'mine!'); await sleep(20); await shut(t); assert.equal((await open()).m.box.text, 'mine!', 'deleted, it stays out');
  }
});
test('found, not drawn, and gone when the bot is opened again, as another tab has it: what is written and sent here is no version of it', async () => {
  for (const closes of [false, true]) {
    reset(); const A = await open(), B = await open('bo'); await write(A, 'can you'); let C = closes ? null : await open(); if (closes) await shut(A);
    await B.show('ada', false); await write(B, 'new'); await B.show('bo'); C ??= await open(); sees2(C, 'can you'); await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, 'new');
    await HOW.sent(B); sees2(C, 'can you'); await write(C, 'can you do'); await shut(B, C, ...(closes ? [] : [A])); assert.match((await open()).m.box.text, /can you do/);
  }
});
const sees2 = (t, words) => assert.deepEqual([t.m.box.text, t.says()], [words, undefined]);
test('words typed while the closed tab\'s are read, and the bot left before they are drawn: both are there the next time', async () => {
  for (const message of [false, true]) for (const at of [0, 1, 3, 6]) for (const key of [false, true]) {
    reset(); const B = await open('bo'), A = await open(); await write(A, 'theirs'); if (message) { await A.send('refuse'); await sleep(5); } await shut(A);
    const p = B.show('ada', false); await tick(at); B.write('typed'); await p; await sleep(5); if (key) await write(B, 'typed!');
    await B.show('bo'); await B.show('ada'); await sleep(5); const all = ['theirs', key ? 'typed!' : 'typed']; assert.deepEqual(lines(B), all, `${message ? 'a message' : 'a draft'}, ${at}`);
    await write(B, all.join('\n')); await shut(B); assert.deepEqual(lines(await open()), all, 'loaded again');
  }
});
test('a message that stands in an open tab\'s box, found for an empty one, and a key before it is drawn: it is that tab\'s still, and in no other', async () => {
  reset(); const A = await open(), B = await open('bo'); await write(A, 'a message'); await A.send('refuse'); await sleep(20);
  await B.show('ada', false); await write(B, 'new'); await sleep(20); await B.show('bo'); await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, 'new'); assert.equal(A.m.box.text, 'a message');
  await shut(B); const C = await open(); await shut(A, C); assert.deepEqual(lines(await open()), ['a message', 'new']);
});

// Found for a bot, and the bot is left before it is drawn (draft-kept.ts `aside`).
/** A closed tab left `theirs` and a file; B is at another bot. */
const waiting = async (...more) => { reset(); const B = await open('bo'), Z = await open('bo'), A = await open(); await write(A, 'theirs', [FILE('t.txt')]); await sleep(20); for (const f of more) await f(A, B, Z); await shut(A); return { B, Z }; };
/** All tabs are closed, and one is opened: the words and files there. */
const last = async (...tabs) => { await shut(...tabs); const N = await open(); return [N.m.box.text, N.m.box.files.map((f) => f.name)]; };
test('left before it is drawn, and then the browser refuses every write: words and file stay where they are, and come when it is closed', async () => {
  const { B, Z } = await waiting(); await B.show('ada', false); await Z.show('ada'); await write(Z, 'z', []); W.quota = (k, v, t) => t === B;
  await B.show('bo'); await B.show('ada'); await sleep(5); assert.ok(Object.values(W.disk).some((v) => v.includes('theirs')), 'never out of the store'); W.quota = () => false;
  const [text, files] = await last(B, Z); assert.match(text, /theirs/); assert.deepEqual(files, ['t.txt']);
});
test('left before it is drawn: it is written where it waits before it is taken away; with room for only one, it still waits', async () => {
  const { B, Z } = await waiting(); await B.show('ada', false); let least = 9; const had = () => Object.entries(W.disk).filter(([k, v]) => k.startsWith('barkbot.own.ada.') && v.includes('theirs')).length;
  W.disk = new Proxy(W.disk, { deleteProperty: (d, k) => { delete d[k]; least = Math.min(least, had()); return true; } }); await B.show('bo'); await B.show('ada', false); assert.equal(least, 1);
  W.quota = (k, v) => k.startsWith('barkbot.own.ada.') && !Object.hasOwn(B.ls, k) && had() > 0; await write(B, 'new', []); W.quota = () => false; await B.show('bo'); await B.show('ada'); await sleep(5);
  assert.match(B.m.box.text, /theirs/); assert.match((await last(B, Z))[0], /theirs/);
});
test('left before it is drawn, with the box still empty as it is kept: that takes nothing away', async () => {
  const { B, Z } = await waiting(); await B.show('ada', false); await write(B, '', []); await B.show('bo'); await B.show('ada'); await sleep(5);
  assert.deepEqual([B.m.box.text, B.m.box.files.map((f) => f.name)], ['theirs', ['t.txt']]); assert.deepEqual(await last(B, Z), ['theirs', ['t.txt']]);
});
for (const at of [0, 1, 3, 8]) for (const end of ['ok', 'refuse', 'emptied']) test(`written while the bot is read (${at}), ${end}, and left before what was found is drawn: that comes the next time, whole, and is no older version of what was sent`, async () => {
  const { B, Z } = await waiting(); const p = B.show('ada', false); await tick(at); B.write('new', []); await p; if (end === 'emptied') await write(B, '', []); else await B.send(end); await sleep(20); assert.deepEqual(server.ran.map((x) => x.content), end === 'ok' ? ['new'] : []);
  await B.show('bo'); await B.show('ada'); await sleep(5); const words = end === 'refuse' ? 'theirs\nnew' : 'theirs';
  assert.deepEqual([B.m.box.text.split('\n').sort().reverse().join('\n'), B.m.box.files.length], [words, 1]); assert.doesNotMatch(B.says() ?? '', /later version/); const [text, files] = await last(B, Z); assert.deepEqual([text.split('\n').sort().reverse().join('\n'), files], [words, ['t.txt']]);
});
test('written while the bot is read, and left before two messages that wait are drawn: they come the next time', async () => {
  reset(); const B = await open('bo'), Z = await open(), A = await open(), K = await open(); await write(A, 'one'); await write(K, 'two'); await A.send('refuse'); await K.send('refuse'); await sleep(10); await shut(A, K);
  const p = B.show('ada', false); await tick(1); B.write('new', []); await p; await B.show('bo'); await B.show('ada'); await sleep(5); for (const w of ['one', 'two', 'new']) assert.ok(B.m.box.text.includes(w), `${w} in ${JSON.stringify(B.m.box.text)}`); void Z;
});
test('a message whose tab closed before its file was moved to it, words typed while it is read, and the bot left before it is drawn: the file comes with it', async () => {
  for (const at of [0, 1, 2, 4, 8]) for (const closed of [false, true]) {
    reset(); const B = await open('bo'), A = await open(); await write(A, 'see', [FILE('one.txt')]); await stored('one.txt'); void A.send('ok'); await shut(A);
    const p = B.show('ada', false); await tick(at); B.write('typed', []); await p; await sleep(30); await B.show('bo'); await sleep(30);
    let t = B; if (closed) { await shut(B); t = await open(); } else await B.show('ada'); await sleep(5);
    assert.deepEqual([lines(t), t.m.box.files.map((f) => f.name), /Not kept/.test(t.m.box.line ?? '')], [['see', 'typed'], ['one.txt'], false], `${at}, ${closed ? 'closed' : 'and on'}`);
  }
});
test('the same for an empty box, a key pressed before it is drawn, and a browser that refuses writes from there: the file is there for the next tab', async () => {
  reset(); const B = await open('bo'), A = await open(); await write(A, 'see', [FILE('one.txt')]); await stored('one.txt'); void A.send('ok'); await shut(A);
  await B.show('ada', false); await sleep(30); W.quota = (_k, _v, t) => t === B; await write(B, 'new', []); await sleep(30); W.quota = () => false; await shut(B);
  const c = await open(); assert.ok(lines(c).includes('see')); assert.deepEqual([c.m.box.files.map((f) => f.name), /Not kept/.test(c.m.box.line ?? '')], [['one.txt'], false]);
});
test('a closed tab\'s message is found while the browser refuses every write, and the bot left before it is drawn: it comes once', async () => {
  for (const files of [undefined, [FILE('one.txt')]]) {
    reset(); const B = await open('bo'), A = await open(); await write(A, 'theirs', files); await A.send('refuse'); await sleep(20); await shut(A);
    W.quota = (_k, _v, t) => t === B; await B.show('ada', false); await B.show('bo'); W.quota = () => false; await B.show('ada'); await sleep(5);
    assert.deepEqual([B.m.box.text, B.m.box.files.length], ['theirs', files ? 1 : 0]); assert.match(B.m.box.line, /not sent/); await write(B, 'theirs, more'); await sleep(20); await shut(B); assert.equal((await open()).m.box.text, 'theirs, more');
  }
});
for (const how of ['a key before it is drawn', 'typed while it is read', 'opened twice']) test(`a closed tab's message is found while the browser refuses every write, ${how}, and the bot left: once writes are taken again it comes once`, async () => {
  reset(); const B = await open('bo'), A = await open(); await write(A, 'theirs'); await A.send('refuse'); await sleep(20); await shut(A);
  W.quota = (_k, _v, t) => t === B;
  if (how === 'typed while it is read') { const p = B.show('ada', false); B.write('new'); await p; } else await B.show('ada', false);
  if (how === 'a key before it is drawn') await write(B, 'new');
  if (how === 'opened twice') { await B.show('bo'); await B.show('ada', false); }
  await sleep(5); await B.show('bo'); W.quota = () => false; await B.show('ada'); await sleep(5);
  assert.equal(lines(B).filter((l) => l === 'theirs').length, 1, B.m.box.text);
});
test('a message leaves an open tab with a file and its tab closes before the file is moved; a tab that showed it writes on: the file is there still', async () => {
  reset(); const A = await open(); await write(A, 'see', [FILE('one.txt')]); await stored('one.txt'); const B = await open(); assert.equal(B.m.box.files.length, 1);
  void A.send('ok'); await shut(A); await write(B, 'other', []); await sleep(30); await shut(B); const c = await open();
  assert.ok(lines(c).includes('see')); assert.deepEqual([c.m.box.files.map((f) => f.name), /Not kept/.test(c.m.box.line ?? '')], [['one.txt'], false]);
});
test('a message that stands in an open tab\'s box is found where something is typed meanwhile: it is that tab\'s still', async () => {
  reset(); const A = await open(), B = await open('bo'); await write(A, 'a message'); await A.send('refuse'); await sleep(20); const { id } = A.m.box;
  const p = B.show('ada', false); B.write('typed'); await p; await sleep(5); const row = JSON.parse(W.disk[`barkbot.out.ada.${id}`]); assert.deepEqual([row.page, row.state], [A.o.thisPage(), 'box']);
});

// A message that got no answer, and the browser refused the word that it came back: what it keeps of it says still that it is on its way (outbox.ts `left`).
/** `t` can keep no more than it has now, and `room` letters. */
const full = (t, room) => { const used = (x) => Object.keys(x.ls).reduce((n, k) => n + k.length + x.ls[k].length, 0), max = used(t) + room; W.quota = (k, v, x) => used(x) - (Object.hasOwn(x.ls, k) ? k.length + x.ls[k].length : 0) + k.length + v.length > max; };
/** A sends what stands in its box and goes to another bot; from there `store` says what the browser takes, and then its answer comes. */
const unanswered = async (A, end, store) => {
  let say; server.next = [() => new Promise((r) => { say = r; })]; const p = A.send(end); for (let i = 0; i < 1000 && !say; i++) await sleep(2);
  await A.show('bo'); await sleep(5); store(A); say(end); await p; await sleep(5);
};
const LINE = { refuse: /^This message was not sent/, lost: /may have been sent, but sending it again is safe/, 500: /may have been sent: look/, silent: /may have been sent/, drop: /may have been sent, but sending it again is safe/ };
const stands = (t, words, names, line, what) => { assert.deepEqual([t.m.box.text, t.m.box.files.map((f) => f.name)], [words, names], what); assert.match(t.m.box.line ?? '', line, what); };
for (const [what, store] of [['every write is refused', () => { W.quota = () => true; }], ['no room', (A) => full(A, 0)], ['room for 80 letters', (A) => full(A, 80)], ['room for 400 letters as it was sent', null], ['one write is refused', () => { let n = 0; W.quota = () => !n++; }]])
  for (const end of Object.keys(LINE)) test(`no answer (${end}) while another bot is open, and ${what}: the message comes back to its box once, with its file and its line, and goes once more at most`, async () => {
    for (const files of [undefined, [FILE('one.txt')]]) for (const then of ['sent', 'closed']) {
      reset(); const A = await open(); await write(A, 'can you call me', files); await sleep(20); if (!store) full(A, 400); await unanswered(A, end, store ?? (() => {})); const names = files ? ['one.txt'] : [];
      for (const _ of [1, 2]) { await A.show('ada'); await sleep(5); stands(A, 'can you call me', names, LINE[end], then); await A.show('bo'); }
      if (then === 'closed') { W.quota = () => false; await A.show('ada'); await sleep(5); stands(A, 'can you call me', names, LINE[end]); await shut(A); const N = await open(); assert.deepEqual([N.m.box.text, N.m.box.files.map((f) => f.name)], ['can you call me', names]); continue; }
      await A.show('ada'); await A.send('ok'); await sleep(20); assert.equal(A.m.box.text, ''); assert.equal(server.ran.length, end === '500' || end === 'silent' ? 2 : 1);
      W.quota = () => false; await A.show('bo'); await A.show('ada'); await sleep(5); assert.equal(A.m.box.text, '', 'it went'); await shut(A); assert.equal((await open()).m.box.text, '');
    }
  });
test('a message that was not sent stands in its box, every write is refused, and it is sent again with no answer: it comes back once, with the line of the last try', async () => {
  for (const from of ['its own tab', 'a closed tab']) {
    reset(); const A = await open(); await write(A, 'can you call me', [FILE('one.txt')]); await sleep(20); let B = A;
    if (from === 'its own tab') { await unanswered(A, 'refuse', () => {}); W.quota = () => true; await A.show('ada'); } else { await A.send('refuse'); await sleep(20); await shut(A); B = await open('bo'); W.quota = () => true; await B.show('ada'); }
    await sleep(5); stands(B, 'can you call me', ['one.txt'], LINE.refuse, from); await unanswered(B, 'lost', () => {}); await B.show('ada'); await sleep(5);
    stands(B, 'can you call me', ['one.txt'], LINE.lost, from); assert.doesNotMatch(B.m.box.line, /was not sent/, from); await B.send('ok'); await sleep(20); assert.equal(server.ran.length, 1);
  }
});
test('the same with two tabs: another that opens the bot has not got it, and what another has taken since is that tab\'s, and not here too', async () => {
  reset(); const A = await open(); await write(A, 'can you call me'); await unanswered(A, 'lost', () => { W.quota = (_k, _v, t) => t === A; }); const N = await open(); assert.equal(N.m.box.text, '', 'it is an open tab\'s');
  await A.show('ada'); await sleep(5); stands(A, 'can you call me', [], LINE.lost); W.quota = () => false; await A.send('ok'); await sleep(20); await shut(A, N); assert.equal((await open()).m.box.text, ''); assert.equal(server.ran.length, 1);
  for (const then of ['', 'sent again', 'closed']) {
    reset(); const B = await open(); await write(B, 'can you call me'); await unanswered(B, 'refuse', () => {}); W.quota = (_k, _v, t) => t === B; // it waits, and that is kept; what this tab says of it from here is not
    await B.show('ada', false); await write(B, 'new'); W.quota = () => false; const C = await open(); stands(C, 'can you call me', [], LINE.refuse, 'taken'); if (then === 'sent again') await C.send('refuse'); if (then === 'closed') await shut(C); await sleep(20);
    await B.show('bo'); await B.show('ada'); await sleep(5); assert.deepEqual(lines(B), then === 'closed' ? ['can you call me', 'new'] : ['new'], then); if (then !== 'closed') assert.equal(C.m.box.text, 'can you call me');
  }
});
test('a closed tab\'s message is found in an empty box, and then every write is refused; a key before it is drawn, and the bot left: both come the next time in this tab, once', async () => {
  for (const files of [undefined, [FILE('one.txt')]]) for (const again of [false, true]) {
    reset(); const B = await open('bo'), A = await open(); await write(A, 'theirs', files); await A.send('refuse'); await sleep(20); await shut(A); await B.show('ada', false); await sleep(5); W.quota = (_k, _v, t) => t === B; await write(B, 'new', []);
    await B.show('bo'); if (again) W.quota = () => false; await B.show('ada'); await sleep(5); assert.deepEqual([lines(B), B.m.box.files.length], [['new', 'theirs'], files ? 1 : 0]); assert.match(B.m.box.line, /not sent/);
  }
});
test('a closed tab\'s message is found while something is typed, and from there every write is refused: once writes are taken again it comes once', async () => {
  for (const files of [undefined, [FILE('one.txt')]]) {
    reset(); const B = await open('bo'), A = await open(); await write(A, 'theirs', files); await A.send('refuse'); await sleep(20); await shut(A);
    const p = B.show('ada', false); await tick(1); B.write('new', []); await p; await sleep(10); W.quota = (_k, _v, t) => t === B;
    for (const _ of [1, 2]) { await B.show('bo'); await B.show('ada'); await sleep(5); assert.deepEqual([lines(B), B.m.box.files.length], [['new', 'theirs'], files ? 1 : 0]); W.quota = () => false; }
    await shut(B); const N = await open(); assert.deepEqual([lines(N), N.m.box.files.length], [['new', 'theirs'], files ? 1 : 0]);
  }
});
