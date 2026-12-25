// A tab that only shows a draft another open tab has, and what it says once that was sent there (app/src/chat/outbox.ts `sentToo`): just
// it, a later version, or nothing where nothing is known to be sent. Its words stay. On lib/tabs.mjs's `writer`: the real modules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const IT = 'This was sent from another tab. Look in the conversation before sending it again.', LATER = 'A later version of this was sent. Look in the conversation before sending it.', PART = 'Some of this was sent already. Look in the conversation before sending it.';
const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' });
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const write = async (t, words, files) => { t.write(words, files); await sleep(3); };
const send = async (t, end = 'ok') => { await t.send(end); await sleep(20); };
const shut = async (...tabs) => { for (const t of tabs) close(t); await tick(); };
/** A tab as its person sees it: the words, the line over them, and how many files. */
const sees = (t, words, line, files = 0) => assert.deepEqual([t.m.box.text, t.says(), t.m.box.files.length], [words, line, files]);
/** A writes, B is opened and shows it. */
const shown = async (words = 'can you', files) => { reset(); const A = await open(); await write(A, words, files); if (files) await sleep(20); const B = await open(); sees(B, words, undefined, files?.length); return { A, B }; };

for (const [what, then, line] of [['corrected back', ['can you please', 'can you'], IT], ['written on', ['can you please'], LATER], ['all replaced', ['hello'], LATER]]) {
  test(`${what} in the tab it was written in, and sent: the tab that only showed it says so, keeps the words, and the line goes as its person writes`, async () => {
    const { A, B } = await shown(); for (const w of then) { await write(A, w); sees(B, 'can you'); }
    await send(A); sees(B, 'can you', line);
    await write(B, 'can you c'); sees(B, 'can you c'); await write(B, 'can you'); sees(B, 'can you'); // its own now
    await shut(A, B); sees(await open(), 'can you');
  });
  test(`${what}: the same whatever the tab that showed it did meanwhile`, async () => {
    const all = async (A) => { for (const w of then) await write(A, w); await send(A); };
    { const { A, B } = await shown(); await B.show('bo'); await all(A); sees(B, ''); await B.show('ada'); await sleep(5); sees(B, 'can you', line); await B.show('bo'); await B.show('ada'); await sleep(5); sees(B, 'can you', line); }
    { const { A, B } = await shown(), C = await open(); await all(A); for (const t of [B, C]) sees(t, 'can you', line); await write(C, 'mine'); sees(B, 'can you', line); }
    { const { A, B } = await shown(); W.lag.add(B); await all(A); W.lag.delete(B); W.deliver(B); sees(B, 'can you', line); } // nothing was heard till all was done
    { const { A, B } = await shown(); await all(A); await shut(A); sees(B, 'can you', line); await shut(B); sees(await open(), ''); }
    { const { A, B } = await shown(); await all(A); await write(A, 'something else'); await send(A); sees(B, 'can you', line); }
  });
}
test('just what stands there, unchanged, is sent: it goes from the tab that showed it, as before', async () => {
  const { A, B } = await shown(); await send(A); sees(B, '');
});
test('sent, and the tab opened after: its box is empty; opened between the correction and the sending: it goes with it', async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); const C = await open(); sees(C, 'can you please'); await send(A);
  sees(B, 'can you', LATER); sees(C, ''); sees(await open(), '');
});
for (const end of ['refuse', 'lost', '500', 'kept']) test(`${end}: it may not have been sent, so nothing is said; written on and then taken, it is`, async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); await send(A, end); assert.equal(A.m.box.text, 'can you please'); sees(B, 'can you');
  await write(A, 'can you call'); sees(B, 'can you'); await send(A); sees(B, 'can you', LATER);
});
test('on its way, nothing is said yet', async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); server.ms = 40; const p = A.send('ok'); await sleep(15); sees(B, 'can you'); await p; await sleep(5); sees(B, 'can you', LATER);
});
test('emptied, and other words sent after: they are no version of it, and nothing is said', async () => {
  const { A, B } = await shown(); await write(A, '', []); sees(B, 'can you'); await write(A, 'hello'); await send(A); sees(B, 'can you');
  await write(A, 'can you'); await send(A); sees(B, 'can you'); // written anew
  const two = await shown(); await write(two.A, 'can you please'); await send(two.A); await write(two.A, 'can you'); const C = await open(); await write(two.A, 'other'); sees(C, 'can you');
});
test('the same words of its own in a third tab, sent: nothing is said of the draft shown', async () => {
  reset(); const C = await open(); const A = await open(); await write(A, 'thanks'); const B = await open(); sees(B, 'thanks'); await write(C, 'thanks'); await send(C); sees(B, 'thanks'); sees(A, 'thanks');
});
test('sent from the tab that showed it, unchanged or written on: it says nothing itself, and another that showed the same does', async () => {
  const { B } = await shown(), C = await open(); await write(B, 'can you please'); await send(B); sees(B, ''); sees(C, 'can you', LATER);
  const two = await shown(), D = await open(); await write(two.B, 'can you please'); await write(two.B, 'can you'); await send(two.B); sees(D, 'can you', IT);
  const three = await shown(), E = await open(); await send(three.B); for (const t of [three.A, three.B, E]) sees(t, '');
});
test('one tab shows an earlier draft of the box than another: what goes from the later one is later than the earlier, and never the other way', async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); const C = await open(); sees(C, 'can you please'); await send(C); sees(B, 'can you', LATER);
  const two = await shown(); await write(two.A, 'can you please'); const D = await open(); sees(D, 'can you please'); await send(two.B); sees(D, 'can you please', PART); // the earlier one went: no version of it, but some of it
  const three = await shown(); await write(three.A, 'can you please'); const E = await open(); await write(three.B, 'can you call'); await send(three.B); sees(E, 'can you please'); // two that part ways
  await write(three.A, 'can you please do'); await send(three.A); sees(E, 'can you please', LATER);
});
test('the tab it was written in is loaded again, corrects it and sends; or another takes it over', async () => {
  for (const at of [undefined, 'can you do']) {
    const { A, B } = await shown(); if (at) await write(A, at); await shut(A); const next = await open(); sees(next, at ?? 'can you');
    await write(next, 'can you please'); await shut(next); const last = await open(); await write(last, 'can you'); await send(last); sees(B, 'can you', IT);
  }
});
test('changed ten times, and by ten tabs one after the other, before it is sent: it is still a later version', async () => {
  const { A, B } = await shown(); for (let i = 0; i < 10; i++) await write(A, `can you ${i}`); await send(A); sees(B, 'can you', LATER);
  const two = await shown(); let at = two.A; for (let i = 0; i < 10; i++) { await shut(at); at = await open('ada'); await write(at, `can you ${i}`); } await send(at); sees(two.B, 'can you', LATER);
});
test('a tab opened with a closed tab\'s words, while another draft of the bot is open elsewhere: what it sends is no version of that', async () => {
  reset(); const A = await open(), K = await open(); await write(K, 'of the closed'); await write(A, 'can you'); const D = await open(); sees(D, 'can you'); await shut(K);
  const C = await open(); sees(C, 'of the closed'); await send(C); sees(D, 'can you'); await write(A, 'can you please'); await send(A); sees(D, 'can you', LATER);
});
test('the tab that showed it is loaded again before it is sent: it shows what stands there then', async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); await shut(B); const C = await open(); sees(C, 'can you please'); await write(A, 'can you'); await send(A); sees(C, 'can you please', LATER);
});
test('a message that was refused stands in its box, and another tab shows it: written on there and sent, it says so', async () => {
  reset(); const A = await open(); await write(A, 'can you'); await send(A, 'refuse'); const B = await open(); assert.equal(B.m.box.text, 'can you'); const was = B.says();
  await write(A, 'can you please'); assert.equal(B.says(), was); await send(A); assert.equal(B.m.box.text, 'can you'); assert.ok(B.says().endsWith(LATER), B.says());
});
test('corrected back in one tab and only shown in a third, and the first tab sends the same: the third says so; sent before that was written, nothing', async () => {
  const { A, B } = await shown(); await write(B, 'can you please'); await write(B, 'can you'); await sleep(5); await A.show('bo'); await A.show('ada');
  const C = await writer('bo'); W.lag.add(C); const own = B.o.thisPage(); // C reads B's, not A's, as the last that wrote it
  await C.show('ada'); const its = JSON.parse(W.disk[`barkbot.own.ada.${own}`]).id; assert.equal(C.m.box.id, its); W.lag.delete(C); W.deliver(C); sees(C, 'can you');
  await send(A); sees(B, 'can you', IT); sees(C, 'can you', IT);
  await write(B, 'can you do'); await write(B, 'can you'); sees(B, 'can you'); const D = await open(); sees(D, 'can you');
});
test('with a file: just the words and the file is just it, the words without it is a later version', async () => {
  for (const [files, line] of [[true, IT], [false, LATER]]) {
    const { A, B } = await shown('see this', [FILE('one.txt')]); await write(A, 'see this one'); await write(A, 'see this', files ? A.m.box.files : []); await send(A); sees(B, 'see this', line, 1);
  }
});
test('a tab whose own words came from a closed tab says nothing of what an open one sent, nor is what it sends a version of that', async () => {
  reset(); const Z = await open('bo'), D = await open(); await write(D, 'of the closed'); const A = await open('bo'); await shut(D);
  await A.show('ada'); await sleep(5); await write(A, 'of the closed, more'); const B = await open(); sees(B, 'of the closed, more');
  await write(Z, 'elsewhere'); await send(Z); sees(B, 'of the closed, more');
});
test('the line stands for as long as the draft does, also when the browser has let go of its notes of that day', async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); await send(A); sees(B, 'can you', LATER);
  const real = Date.now; Date.now = () => real() + 25 * 3600_000; try { B.notes.prune(); sees(B, 'can you', LATER); } finally { Date.now = real; }
});
test('full storage: no room for the note, and nothing is said; the words stay', async () => {
  const { A, B } = await shown(); await write(A, 'can you please'); W.quota = (k, v) => k.startsWith('barkbot.went.') && v.includes('"of"'); await send(A); sees(B, 'can you');
  assert.ok(Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && JSON.parse(v).ok), 'the note itself has room');
  const two = await shown(); W.quota = (k, v) => k.startsWith('barkbot.own.') && v.includes('"h":""'); await write(two.A, 'can you please'); W.quota = () => false;
  assert.equal(JSON.parse(W.disk[`barkbot.own.ada.${two.A.o.thisPage()}`]).text, 'can you please');
  const three = await shown(); await write(three.A, 'can you please'); W.quota = (k, v) => k.startsWith('barkbot.out.') && v.includes('"h":""'); void three.A.send('refuse'); W.quota = () => false;
  assert.equal(Object.entries(W.disk).filter(([k, v]) => k.startsWith('barkbot.out.') && JSON.parse(v).text === 'can you please').length, 1, 'nor the message');
  // What another bot's words say for other tabs gives way as well.
  reset(); const D = await open(); await write(D, 'can you'); await D.show('bo'); W.quota = (k) => k.startsWith('barkbot.own.bo.') && Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.own.ada.') && v.includes('"h":""')); await write(D, 'hello'); W.quota = () => false;
  assert.deepEqual(Object.entries(W.disk).filter(([k]) => k.startsWith('barkbot.own.')).map(([, v]) => JSON.parse(v).text).sort(), ['can you', 'hello']);
});
test('full storage: what was noted for other tabs gives way to words, in a box and in a message', async () => {
  const noted = () => Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && JSON.parse(v).just), kept = (kind) => Object.entries(W.disk).filter(([k]) => k.startsWith(`barkbot.${kind}.`)).map(([, v]) => JSON.parse(v).text);
  for (const kind of ['own', 'out']) {
    const { A } = await shown(); await write(A, 'can you please'); await send(A); assert.ok(noted()); if (kind === 'out') await write(A, 'hello');
    W.quota = (k) => k.startsWith(`barkbot.${kind}.`) && noted(); if (kind === 'own') await write(A, 'hello'); else void A.send('refuse'); W.quota = () => false;
    assert.ok(kept(kind).includes('hello'), kind); assert.ok(!noted()); assert.ok(Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && JSON.parse(v).ok), 'that it was taken stays');
  }
  const { A } = await shown(); await write(A, 'can you please'); await send(A); W.quota = (k, v) => k.startsWith('barkbot.own.') && v.includes('"h":""'); await write(A, 'hello'); W.quota = () => false; assert.ok(kept('own').includes('hello')); assert.ok(noted(), 'what a row says of its own box goes first');
});
test('with one tab open, nothing is noted for others', async () => {
  reset(); const A = await open(); await write(A, 'can you'); await send(A); assert.ok(!Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && JSON.parse(v).of));
});
test('no locks: a tab quiet for a minute may be open still, and its draft goes on in two: what one sends is no version of what the other wrote later', async () => {
  const real = Date.now; let off = 0; Date.now = () => real() + off;
  try {
    reset(); W.nolocks = true; const A = await open(); await write(A, 'can you'); off += 70_000; const B = await open(); sees(B, 'can you');
    await write(A, 'can you please'); const C = await open(); const at = C.m.box.text; await write(B, 'can you call'); await send(B); assert.equal(C.m.box.text, at); assert.notEqual(C.says(), IT);
    if (at === 'can you please') assert.doesNotMatch(C.says() ?? '', /later version/);
  } finally { Date.now = real; reset(); }
});

// Never a line that is not true: better none.
/** A's message is refused and stands in its box, B shows it. */
const refused = async (words = 'can you', files) => { reset(); const A = await open(); await write(A, words, files); if (files) await sleep(20); await send(A, 'refuse'); const B = await open(); assert.equal(B.m.box.text, words); return { A, B }; };
const quiet = (t, words) => { assert.equal(t.m.box.text, words); assert.doesNotMatch(t.says() ?? '', /later version|sent from another tab/); };
for (const files of [undefined, [FILE('one.txt')]]) for (const end of ['refuse', 'lost']) test(`${end === 'lost' ? 'a message with no answer' : 'a refused message'}${files ? ' with a file' : ''} goes on in two tabs: a third that shows what the one wrote is told nothing of what the other sent`, async () => {
  for (const sent of [['can you call'], ['can you call', 'can you'], []]) {
    reset(); const A = await open(); await write(A, 'can you', files); await sleep(20); await send(A, end); const B = await open(); assert.equal(B.m.box.text, 'can you');
    await write(A, 'can you please'); await sleep(20); const C = await open(); quiet(C, 'can you please');
    for (const w of sent) { await write(B, w); await sleep(20); }
    await send(B); assert.ok(server.ran.length); quiet(C, 'can you please');
    await write(A, 'can you please do'); await sleep(20); await send(A); assert.equal(C.m.box.text, 'can you please'); assert.match(C.says(), /ook in the conversation/, 'and is told of that one');
  }
});
test('a refused message goes on in two tabs: what one sent is not told there as another\'s, when it shows what the other wrote since', async () => {
  const { A, B } = await refused(); await write(B, 'can you call'); await write(B, 'can you'); await send(B); await write(A, 'can you x'); await write(A, 'can you');
  await B.show('bo'); await B.show('ada'); await sleep(5); quiet(B, 'can you');
});
test('a refused message, and its tab is loaded again: the next goes on with it, and what it sends is a later version; not what a tab sends that showed it before', async () => {
  const { A, B } = await refused(); await shut(A); const N = await open(); await write(N, 'can you please'); const C = await open(); quiet(C, 'can you please');
  await write(B, 'can you call'); await send(B); quiet(C, 'can you please'); await write(N, 'can you please do'); await send(N); assert.equal(C.m.box.text, 'can you please'); assert.ok(C.says().endsWith(LATER), C.says());
});
test('a refused message whose tab is loaded again stands there as it was: a tab that shows it from there is told of what is written on', async () => {
  const { A } = await refused(); await shut(A); const N = await open(); assert.equal(N.m.box.text, 'can you'); const C = await open(); assert.equal(C.m.box.text, 'can you'); await write(N, 'can you please'); await send(N); assert.equal(C.m.box.text, 'can you'); assert.ok(C.says()?.endsWith(LATER), C.says());
});
test('a refused message that waits for its bot in one open tab is opened in another, and both go on: the same', async () => {
  reset(); const A = await open(); await write(A, 'can you'); server.ms = 30; const p = A.send('refuse'); await sleep(5); await A.show('bo'); await p; server.ms = 0; await sleep(10);
  const B = await open(); assert.equal(B.m.box.text, 'can you'); await A.show('ada'); await sleep(5); assert.equal(A.m.box.text, 'can you'); await write(A, 'can you please'); const C = await open(); quiet(C, 'can you please');
  await write(B, 'can you call'); await send(B); quiet(C, 'can you please');
});
test('a message had no answer, and its person wrote on: known to be taken then, it is no later version of what was written since', async () => {
  reset(); const A = await open(), Z = await open('bo'); await write(A, 'can you'); await send(A, 'lost'); const { id } = A.m.box; await write(A, 'can you please'); const C = await open(); quiet(C, 'can you please');
  Z.notes.took(id); await sleep(5); quiet(C, 'can you please');
});
/** K writes, B shows it, N writes at another time; K is closed and N opens the bot: both stand in its box. */
const both = async (theirs = 'yyy', mine = 'mine') => {
  reset(); const K = await open(), N = await open(); await write(K, theirs); const B = await open(); sees(B, theirs); await write(N, mine); const D = await open(); sees(D, mine);
  await shut(K); await N.show('bo'); await N.show('ada'); await sleep(5); assert.equal(N.m.box.text, `${theirs}\n${mine}`); return { B, D, N };
};
test('words of two tabs stand in one box: those of one are taken out and the rest is sent, and a tab that shows the first is told nothing', async () => {
  { const { B, D, N } = await both(); await write(N, 'mine'); await send(N); quiet(B, 'yyy'); quiet(D, 'mine'); }
  { const { B, D, N } = await both(); await write(N, 'yyy'); await send(N); quiet(B, 'yyy'); quiet(D, 'mine'); }
  { const { B, D, N } = await both(); await send(N); quiet(B, 'yyy'); quiet(D, 'mine'); } // all of it: it could be told, and is not
  { const { B, D, N } = await both('one two', 'three four'); await write(N, 'one two\nfour'); await write(N, 'four'); await send(N); quiet(B, 'one two'); quiet(D, 'three four'); }
  { const { B, N } = await both(); const E = await open(); assert.equal(E.m.box.text, 'yyy\nmine'); await write(N, 'mine'); await send(N); assert.equal(E.m.box.text, 'yyy\nmine'); assert.match(E.says(), /later version/); quiet(B, 'yyy'); } // of the box from there it is one
});
test('two closed tabs\' words in one box: the same, also in a tab loaded again after', async () => {
  for (const again of [false, true]) {
    reset(); const K = await open(); await write(K, 'xxx'); const B = await open(); const L = await open('bo'); await L.show('ada'); await write(L, 'yyy'); const D = await open(); sees(D, 'yyy'); await shut(K, L);
    let N = await open(); assert.equal(N.m.box.text, 'xxx\nyyy'); if (again) { await shut(N); N = await open(); } await write(N, 'yyy'); await send(N); quiet(B, 'xxx');
  }
});
test('a message comes back to a box that has other words by then: one of the two is sent, and a tab that shows the other is told nothing', async () => {
  for (const [keeps, told] of [['hello', 'can'], ['can you', 'hello']]) {
    reset(); const A = await open(); await write(A, 'can'); const B = await open(); await write(A, 'can you'); server.ms = 60; const p = A.send('refuse'); await sleep(5); await write(A, 'hello'); const D = told === 'hello' ? await open() : B; await p; server.ms = 0; await sleep(5);
    assert.equal(A.m.box.text, 'can you\nhello'); assert.equal(D.m.box.text, told); await write(A, keeps); await send(A); quiet(D, told);
  }
});
test('found and not drawn, and a letter is written before it is: one of the two is sent, and a tab that shows the other is told nothing', async () => {
  reset(); const K = await open(); await write(K, 'yyy'); const B = await open(); const N = await open('bo'); await shut(K); await N.show('ada', false); await write(N, 'new'); N.d.drawn('ada'); await write(N, 'yyy\nnew'); await write(N, 'new'); await send(N); quiet(B, 'yyy');
});
test('a BarkBot from before is open in another tab, and copies the box\'s id as it is: nothing is told by it, nor when that tab is closed', async () => {
  for (const closed of [false, true]) {
    const { A, B } = await shown(), mine = `barkbot.own.ada.${A.o.thisPage()}`, before = `barkbot.own.ada.${B.o.thisPage()}`, { bases } = JSON.parse(W.disk[mine]);
    await write(B, 'can you call'); B.ls.setItem(before, JSON.stringify({ ...JSON.parse(B.ls[before]), bases })); await sleep(3);
    const C = await open(); sees(C, 'can you call'); await write(A, 'can you please'); const D = await open(); sees(D, 'can you please');
    if (closed) { await shut(B); const N = await open(); assert.match(N.m.box.text, /call/); await write(N, 'call'); await send(N); quiet(D, 'can you please'); }
    await send(A); quiet(C, 'can you call');
  }
  const { A, B } = await shown(), at = `barkbot.own.ada.${B.o.thisPage()}`, { bases } = JSON.parse(W.disk[`barkbot.own.ada.${A.o.thisPage()}`]); await write(A, 'can you please'); await send(A); // sent before the other was written
  await write(B, 'call'); B.ls.setItem(at, JSON.stringify({ ...JSON.parse(B.ls[at]), bases })); await sleep(3); await A.show('bo'); await A.show('ada'); await sleep(5); quiet(A, 'call'); quiet(await open(), 'call');
});
test('the browser never says which tabs are open: a message goes all the same', async () => {
  reset(); const A = await open(); await write(A, 'can you'); const was = A.nav.locks.query; A.nav.locks.query = () => new Promise(() => {}); void A.send('ok'); await sleep(2300); A.nav.locks.query = was;
  assert.deepEqual(server.ran.map((x) => x.content), ['can you']); sees(A, '');
});
test('written while the bot is read, where nothing was found: it is the same box after', async () => {
  reset(); const Z = await open('bo'), A = await open('bo'); const p = A.show('ada'); A.write('can you'); await p; await sleep(5); const C = await open(); sees(C, 'can you'); await write(A, 'can you please'); await send(A); sees(C, 'can you', LATER); void Z;
});
test('sent and left at once, refused, and another tab has it by then: what the first tab finds next has nothing of that box', async () => {
  reset(); const K = await open(), B = await open(); await write(K, 'of the closed'); await write(B, 'can'); const C = await open(); sees(C, 'can'); await write(B, 'can you');
  server.ms = 20; const p = B.send('refuse'); await B.show('bo'); await p; server.ms = 0; await sleep(5); const N = await open(); assert.match(N.m.box.text, /can you/); await write(N, 'can you please'); await shut(K);
  await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, 'of the closed'); await send(B); assert.equal(server.ran.length, 1); quiet(C, 'can');
});
test('sent and left at once, refused, and another tab has it and empties it: what is written here next is no version of it', async () => {
  reset(); const B = await open(); await write(B, 'can'); const C = await open(); sees(C, 'can'); await write(B, 'can you');
  server.ms = 20; const p = B.send('refuse'); await B.show('bo'); await p; server.ms = 0; await sleep(5); const N = await open(); assert.match(N.m.box.text, /can you/); await write(N, '', []);
  const q = B.show('ada'); B.write('new'); await q; await sleep(5); assert.equal(B.m.box.text, 'new'); await send(B); assert.equal(server.ran.length, 1); quiet(C, 'can'); // written while it is read
});
test('shown without a file the browser did not keep: it is not just that, and nothing is said when it is sent as it was', async () => {
  reset(); W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); const A = await open(); await write(A, 'see', [FILE('one.txt')]); await sleep(20); const B = await open(); assert.deepEqual([B.m.box.text, B.m.box.files.length], ['see', 0]);
  await send(A); assert.equal(server.ran.length, 1); quiet(B, 'see');
});
test('typed while a closed tab\'s words are read: only the typed is sent, and a tab that shows the other is told nothing', async () => {
  reset(); const K = await open(); await write(K, 'theirs'); const D = await open(), B = await open('bo'); sees(D, 'theirs'); await shut(K);
  const p = B.show('ada'); B.write('typed'); await p; await sleep(5); assert.deepEqual(B.m.box.text.split('\n').sort(), ['theirs', 'typed']); await write(B, 'typed'); await send(B); quiet(D, 'theirs');
});
test('another open tab\'s refused message is found and not drawn, and other words are written and sent: they are no version of it', async () => {
  reset(); const A = await open(), B = await open('bo'); await write(A, 'can you'); await send(A, 'refuse'); await B.show('ada', false); await write(B, 'new'); await B.show('bo'); await B.show('ada'); await sleep(5); assert.equal(B.m.box.text, 'new');
  await send(B); quiet(A, 'can you');
});
test('found and not drawn, and found again: it is the same box, and a tab that shows it from before is told of what is written on', async () => {
  reset(); const K = await open(), B = await open('bo'); await write(K, 'can you'); const D = await open(); sees(D, 'can you'); await shut(K); await B.show('ada', false); await B.show('bo'); await B.show('ada'); await sleep(5); sees(B, 'can you');
  const E = await open(); sees(E, 'can you'); await write(B, 'can you please'); await send(B); sees(D, 'can you', LATER); sees(E, 'can you', LATER);
});
test('a closed tab\'s words come beside what was written on from an open tab: all of it is sent, and that tab is told', async () => {
  reset(); const K = await open(), A = await open(); await write(K, 'of the closed'); await write(A, 'can you'); const B = await open(); sees(B, 'can you'); await write(B, 'can you please'); await shut(K);
  await B.show('bo'); await B.show('ada'); await sleep(5); assert.match(B.m.box.text, /of the closed/); assert.match(B.m.box.text, /can you please/); await send(B); assert.equal(server.ran.length, 1); assert.equal(A.m.box.text, 'can you'); assert.match(A.says(), /later version/);
});
test('its bot is left and opened again, and nothing was found: the box is what it was, and those that show an earlier draft of it are told', async () => {
  const { A, B } = await shown(); await write(B, 'can you call'); const C = await open(); sees(C, 'can you call'); await B.show('bo'); await B.show('ada'); await sleep(5); sees(B, 'can you call'); await write(B, 'can you call me'); await send(B);
  assert.equal(A.m.box.text, 'can you'); assert.match(A.says(), /later version/); sees(C, 'can you call', LATER);
});
