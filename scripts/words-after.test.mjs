// The line over the box is about what stands in the box. Words typed after a message with a file, while a store of files that refuses keeps that file in the same row, are not
// said to have been sent once the message stands in another tab (app/src/chat/draft-kept.ts `rest`); and of what was not kept each file is asked for by its own name (outbox.ts).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/;
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); return t; };
const ids = (t) => t.m.box.files.map((f) => f.id);
const is = (t, words, files, line, why) => { assert.deepEqual([t.m.box.text, ids(t)], [words, files], why); if (line instanceof RegExp) assert.match(t.says() ?? '', line, why); else assert.equal(t.says(), line, why); };
const until = async (so, what) => { for (let i = 0; i < 2000 && !so(); i++) await sleep(2); assert.ok(so(), what); };
const refuses = () => { W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok'); };
const works = () => { W.idbMode = () => 'ok'; W.quota = () => false; };
const row = (t) => JSON.parse(W.disk[`barkbot.own.ada.${t.o.thisPage()}`] ?? 'null');
const LOCKS = { 'with locks': false, 'without locks': true, 'with locks refused': 'refused' };
/** Sent from tab A with files, words typed after it there; then A goes to another bot, and the answer comes: the message waits for its bot to be opened. */
const sentAway = async (how, { locks = false, files = [FILE()], sent = 'sent', typed = 'after', room = () => {} } = {}) => {
  reset(); W.nolocks = locks; const A = await open(); A.write(sent, files); await until(() => files.every((f) => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((x) => x.id === f.id)), 'in the store'); await sleep(10); refuses(); room(A);
  let answer; const asked = new Promise((ok) => { answer = ok; }); server.next = [() => asked];
  const p = A.send(); await until(() => server.asked.length, 'asked'); await sleep(5); if (typed) A.write(typed); await sleep(20);
  await A.show('bo'); answer(how); await p; await sleep(40); return A;
};
/** What a message says of itself once it had this answer. */
const SAYS = { 500: DOUBT, silent: DOUBT, lost: DOUBT, refuse: /^This message was not sent \(runtime/ };
const once = (text, all) => assert.deepEqual(text.split('\n').sort(), [...all].sort());

for (const how of Object.keys(SAYS)) for (const heals of [true, false]) {
  test(`${how}, the store ${heals ? 'works again' : 'refuses still'}: the message is in tab C; a tab opened after A was closed has the words typed after it, with nothing said, and C has the file and its line`, async () => {
    for (const again of [false, true]) {
      const A = await sentAway(how); if (heals) works(); const C = await open(); is(C, 'sent', ['f'], SAYS[how]);
      close(A); await tick(); const E = await open(again ? A.ses : undefined); is(E, 'after', [], undefined, `loaded again: ${again}`); is(await open(E.ses), 'after', [], undefined, 'a copy of it');
      is(C, 'sent', ['f'], SAYS[how]); E.write('after, more'); await sleep(40); is(C, 'sent', ['f'], SAYS[how]);
      for (const t of W.tabs) if (t.open) close(t); works(); await tick(); const F = await open(); assert.deepEqual(ids(F), ['f'], 'it is lost in none'); once(F.m.box.text, ['sent', 'after, more']); assert.match(F.says(), SAYS[how]); if (how === 'refuse') assert.doesNotMatch(F.says(), DOUBT);
    }
  });
  test(`${how}, the store ${heals ? 'works again' : 'refuses still'}: C has changed the words: the file is in C's own draft, and not beside those typed after it`, async () => {
    const A = await sentAway(how); if (heals) works(); const C = await open(); C.write('sent, more'); await sleep(30); close(A); await tick();
    const E = await open(); is(E, 'after', [], undefined); assert.deepEqual(ids(C), ['f']); close(E); close(C); works(); await tick(); const F = await open(); assert.deepEqual(ids(F), ['f']); once(F.m.box.text, ['sent, more', 'after']);
  });
}
test('C is closed too, before anything is opened: the message, its file and the words after it, once, with the line of the message', async () => {
  for (const how of Object.keys(SAYS)) { const A = await sentAway(how), C = await open(); close(C); close(A); await tick(); for (const t of [await open(), await open()]) { assert.deepEqual(ids(t), ['f'], how); once(t.m.box.text, ['sent', 'after']); assert.match(t.says(), SAYS[how]); if (how === 'refuse') assert.doesNotMatch(t.says(), DOUBT); } }
});
test('sent once more from C, and taken: neither tab has the file, and the words typed after it stay', async () => {
  for (const how of ['500', 'refuse']) { const A = await sentAway(how), C = await open(); close(A); await tick(); const E = await open(); await C.send('ok'); await sleep(50); is(C, '', []); is(E, 'after', []); close(E); close(C); works(); await tick(); is(await open(), 'after', []); }
});
test('on its way once more from C, which is closed before the answer: the message comes with its line, and nothing is lost', async () => {
  const A = await sentAway('refuse'), C = await open(); close(A); await tick(); const E = await open(); let end; server.next = [() => new Promise((ok) => { end = ok; })]; const n = server.asked.length; void C.send(); await until(() => server.asked.length > n, 'asked'); await sleep(10); close(C); end('500'); close(E); works(); await tick();
  const F = await open(); assert.deepEqual(ids(F), ['f']); once(F.m.box.text, ['sent', 'after']); assert.match(F.says(), DOUBT);
});
test('nothing typed after it: a new tab shows the message as C has it, and it is lost in none', async () => {
  for (const sent of ['sent', '']) { const A = await sentAway('500', { typed: '', sent }), C = await open(); is(C, sent, ['f'], DOUBT); close(A); await tick(); is(await open(), sent, ['f'], DOUBT); is(C, sent, ['f'], DOUBT); for (const t of W.tabs) if (t.open) close(t); works(); await tick(); is(await open(), sent, ['f'], DOUBT); }
});
test('two files, one of them taken out in C: that one stays with its line, as nothing else has it', async () => {
  const A = await sentAway('500', { files: [FILE(), FILE('g', 'other.txt')] }), C = await open(); C.write('sent', C.m.box.files.filter((f) => f.id === 'f')); await sleep(30); close(A); await tick(); is(await open(), 'after', ['g'], DOUBT); assert.deepEqual(ids(C), ['f']);
});
test('a file of its own that A added after the send stays beside those words, with nothing said', async () => {
  const A = await sentAway('500', { typed: '' }); await A.show('ada'); const C = await open(); void C; reset();
  const B = await open(); B.write('sent', [FILE()]); await sleep(20); refuses(); let end; server.next = [() => new Promise((ok) => { end = ok; })]; const p = B.send(); await until(() => server.asked.length, 'asked'); await sleep(5); works(); B.write('after', [FILE('own', 'note.txt')]); await sleep(30); await B.show('bo'); end('500'); await p; await sleep(40);
  const D = await open(); assert.ok(ids(D).includes('f')); close(B); await tick(); is(await open(), 'after', ['own'], undefined);
});
for (const [name, locks] of Object.entries(LOCKS)) if (locks) test(`${name}, nobody can know whether C is open: the file stays beside the words, with the line if it may have gone, and with none if it was refused`, async () => {
  for (const how of Object.keys(SAYS)) { const A = await sentAway(how, { locks }), C = await open(); close(A); await tick(); const E = await open(); assert.ok(E.m.box.text.split('\n').includes('after')); assert.deepEqual(ids(E), ['f']); if (how === 'refuse') assert.doesNotMatch(E.says() ?? '', DOUBT); else assert.match(E.says(), DOUBT); assert.deepEqual(ids(C), ['f']); }
});
test('a row of a BarkBot from before this says nothing of who sent it: the file and the line stay, but for a message that was refused, where the line goes', async () => {
  for (const how of ['500', 'refuse']) { const A = await sentAway(how); await open(); const k = `barkbot.own.ada.${A.o.thisPage()}`, o = JSON.parse(W.disk[k]); assert.deepEqual(o.sent, [o.with[0][0]]); delete o.sent; close(A); W.disk[k] = JSON.stringify(o); await tick(); is(await open(), 'after', ['f'], how === 'refuse' ? undefined : DOUBT, how); }
});
test('a second tab that shows the file, and whose person wrote beside it: loaded again it has both still, with the line', async () => {
  reset(); const A = await open(); A.write('sent', [FILE()]); await sleep(20); refuses(); let end; server.next = [() => new Promise((ok) => { end = ok; })]; const p = A.send(); await until(() => server.asked.length, 'asked'); await sleep(5);
  const B = await open(); is(B, '', ['f'], DOUBT); B.write('beside it'); await sleep(20); end('500'); await p; await sleep(40); close(B); await tick(); is(await open(B.ses), 'beside it', ['f'], DOUBT); is(A, 'sent', ['f'], DOUBT);
});
test('words that were sent, and of which the browser has no row but this one, keep their line', async () => {
  const A = await sentAway('500', { room: () => { W.quota = (k) => k.startsWith('barkbot.out.'); } }); assert.equal(row(A).doubt, true); const C = await open(); close(A); await tick(); for (const t of [C, await open()]) { assert.ok(t.m.box.text.includes('sent')); assert.match(t.says(), DOUBT); }
  close(C); works(); await tick(); const F = await open(); assert.ok(F.m.box.text.includes('sent') && F.m.box.text.includes('after')); assert.deepEqual(ids(F), ['f']); assert.match(F.says(), DOUBT);
});
test('sent on with a line of doubt over those words too: it stays, though the message is C\'s', async () => {
  const A = await sentAway('500'), C = await open(), k = `barkbot.own.ada.${A.o.thisPage()}`; close(A); W.disk[k] = JSON.stringify({ ...JSON.parse(W.disk[k]), doubt: true }); await tick(); is(await open(), 'after', [], DOUBT); is(C, 'sent', ['f'], DOUBT);
});
test('refused as its row has it, and sent again with no room to say so: noted as sent, it lends its doubt still', async () => {
  const A = await sentAway('refuse', { locks: true }), C = await open(); close(A); const id = C.m.box.id; C.notes.note(id, 's-ada', 'sent', []); await tick(); const E = await open(); assert.deepEqual(ids(E), ['f']); assert.match(E.says(), DOUBT);
});
/** All that the browser keeps under this name, written anew. */
const redo = (k, f) => { W.disk[k] = JSON.stringify(f(JSON.parse(W.disk[k]))); }, mail = () => Object.keys(W.disk).find((k) => k.startsWith('barkbot.out.ada.'));
test('without locks, A was killed and C is only quiet, or closed: the file is not hidden, as nobody can know', async () => {
  for (const locks of [true, 'refused']) { const A = await sentAway('500', { locks }), C = await open(); is(C, 'sent', ['f'], DOUBT); close(A, true); redo(`barkbot.own.ada.${A.o.thisPage()}`, (o) => ({ ...o, beat: Date.now() - 120_000 })); if (locks === 'refused') delete W.disk[`barkbot.went.${C.m.box.id}`]; await tick(); is(await open(), 'after', ['f'], DOUBT, 'with the note that it was sent, and without'); is(C, 'sent', ['f'], DOUBT); }
});
test('C is closed and only expected back, and A is loaded again: the file is not hidden, as no open tab has it', async () => {
  const A = await sentAway('500'), C = await open(); close(C); close(A); await tick(); is(await open(A.ses), 'after', ['f'], DOUBT); is(await open(C.ses), 'sent', ['f'], DOUBT);
});
test('on its way once more from C, and the store has moved the file with it: it is not beside the words typed after', async () => {
  const A = await sentAway('500'); works(); const C = await open(); let end; server.next = [() => new Promise((ok) => { end = ok; })]; const n = server.asked.length, p = C.send(); await until(() => server.asked.length > n, 'asked'); await sleep(20); close(A); await tick(); is(await open(), 'after', []); end('500'); await p; await sleep(30); is(C, 'sent', ['f'], DOUBT);
});
test('only a message of the picture viewer in C has the file: that is in no box, so it stays here with its line', async () => {
  const A = await sentAway('500'); await open(); close(A); redo(mail(), (o) => ({ ...o, apart: true })); await tick(); is(await open(), 'after', ['f'], DOUBT);
});
test('the browser has no note that it was sent, or its message was closed on its way: the doubt stays', async () => {
  const A = await sentAway('500', { locks: true }), C = await open(); delete W.disk[`barkbot.went.${C.m.box.id}`]; close(A); await tick(); { const E = await open(); assert.deepEqual(ids(E), ['f']); assert.match(E.says(), DOUBT); }
  const B = await sentAway('500', { locks: true }); close(B); for (const k of Object.keys(W.disk)) if (k.startsWith('barkbot.went.')) delete W.disk[k]; redo(mail(), ({ sends, went, look, how, by, line, ...o }) => ({ ...o, state: 'going' })); W.dbs = { 'barkbot-waiting': W.dbs['barkbot-waiting'] }; await tick(); const F = await open(); assert.deepEqual(ids(F), ['f']); assert.match(F.says(), DOUBT);
});
test('two messages stand in the row, one refused and one with no answer: the line stays', async () => {
  const A = await sentAway('refuse', { locks: true }), k = `barkbot.own.ada.${A.o.thisPage()}`; await open(); close(A); const o = JSON.parse(W.disk[k]); W.disk[k] = JSON.stringify({ ...o, items: [...o.items, { id: 'g', name: 'g.txt' }], with: [...o.with, ['other', ['g']]] }); await tick(); const E = await open(); assert.match(E.says(), DOUBT);
});
test('no room in C to keep its changed words, or the file: it is lost in no tab', async () => {
  for (const does of [(C) => C.write('sent, and more words than there is room for'), (C) => C.write('', [])]) {
    const A = await sentAway('500'), C = await open(); close(A); await tick(); const E = await open(); is(E, 'after', []); E.write('after, too'); await sleep(20); W.quota = (k, _v, t) => t === C && k.startsWith('barkbot.own.'); const put = ids(C); does(C); await sleep(60); const kept = ids(C); close(C); close(E); works(); await tick();
    const F = await open(); assert.ok(F.m.box.text.split('\n').includes('after, too')); if (kept.length) assert.deepEqual(ids(F), put); assert.doesNotMatch(F.says() ?? '', /Not kept/);
  }
});
test('C lets go of the message with no word of its file: the tab that did not show it leaves it for the next one, with its line', async () => {
  const A = await sentAway('500'), C = await open(); close(A); await tick(); const E = await open(); is(E, 'after', []);
  C.ls.removeItem(`barkbot.out.ada.${C.m.box.id}`); await sleep(20); C.open = false; close(C); close(E); works(); await tick(); is(await open(), 'after', ['f'], DOUBT);
});
test('it was not shown here, then C is closed and it is: taken out, or the box emptied, it stays out, also at another bot and back', async () => {
  for (const how of ['500', 'refuse']) for (const does of ['taken out', 'emptied', 'sent']) for (const typed of [true, false]) {
    const why = `${how}, ${does}, ${typed}`, A = await sentAway(how); works(); const C = await open(); close(A); await tick(); const E = await open(); is(E, 'after', [], undefined, why); if (typed) E.write('after, more'); await sleep(30);
    close(C); await tick(); await E.show('bo'); await sleep(10); await E.show('ada'); await sleep(40); assert.deepEqual(ids(E), ['f'], why);
    if (does === 'emptied') E.write('', []); else if (does === 'sent') await E.send('ok'); else E.write(E.m.box.text, []); await sleep(40); E.write('something new'); await sleep(40); assert.ok(!W.disk['barkbot.own.ada.gone'], why);
    await E.show('bo'); await sleep(10); await E.show('ada'); await sleep(40); assert.deepEqual([E.m.box.text, ids(E)], ['something new', []], why); close(E); await tick(); const F = await open(); assert.deepEqual([F.m.box.text, ids(F)], ['something new', []], why);
  }
});
/** E shows the draft before it is sent from A, or while it is on its way; the message goes to C, A is closed, and E is shown again. */
const shownBefore = async (early) => {
  reset(); const A = await open(); A.write('sent', [FILE()]); await sleep(20); let E = early && await open(); if (early) is(E, 'sent', ['f']); refuses(); let end; server.next = [() => new Promise((ok) => { end = ok; })]; const p = A.send(); await until(() => server.asked.length, 'asked'); await sleep(5); A.write('after'); await sleep(20);
  if (early) is(E, '', []); else E = await open(), is(E, 'after', ['f'], DOUBT); await E.show('bo'); await A.show('bo'); end('500'); await p; await sleep(40); works(); const C = await open(); is(C, 'sent', ['f'], DOUBT); close(A); await tick(); await E.show('ada'); await sleep(40); return { C, E };
};
const letsGo = async (C) => { C.ls.removeItem(`barkbot.out.ada.${C.m.box.id}`); await sleep(20); C.open = false; close(C); };
test('the new tab had shown the file before it was sent, and then not: C lets go of it with no word, and it is still in the next tab', async () => {
  const { C, E } = await shownBefore(true); is(E, 'after', []); await letsGo(C); E.write('after, more'); await sleep(40); close(E); await tick(); is(await open(), 'after, more', ['f'], DOUBT);
});
test('a tab that shows the file already has it still with its line; taken out there, it does not come back from there', async () => {
  for (const out of [false, true]) { const { C, E } = await shownBefore(false); assert.deepEqual(ids(E), ['f']); assert.match(E.says(), DOUBT); if (out) E.write(E.m.box.text, []); await sleep(40); await letsGo(C); E.write(`${E.m.box.text}, more`); await sleep(40); close(E); await tick(); assert.deepEqual(ids(await open()), out ? [] : ['f']); }
});
for (const left of [0, 40, 150, 400]) test(`the browser's storage has room for ${left} letters more as the tab is opened: the words, the file and the line are somewhere`, async () => {
  for (const how of ['500', 'refuse']) {
    const A = await sentAway(how), C = await open(); close(A); const size = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0), max = size() + left; W.quota = (k, v) => size() - (W.disk[k]?.length ?? -k.length) + v.length > max; await tick();
    const E = await open(); is(E, 'after', []); close(E); close(C); works(); await tick(); const F = await open(); assert.deepEqual(ids(F), ['f']); once(F.m.box.text, ['sent', 'after']); assert.match(F.says(), SAYS[how]);
  }
});

const NO = (names) => `Not kept, so add again: ${names}.`, OTHER = 'Some of this was written in another tab.';
/** Drafts of so many tabs, each with a file the store refused; then all are closed. */
const losts = async (locks, all) => { reset(); W.nolocks = locks; const tabs = []; for (let i = 0; i < all.length; i++) tabs.push(await open()); W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); for (const [i, [words, ...names]] of all.entries()) tabs[i].write(words, names.map((n, j) => FILE(`f${i}${j}`, n))); await sleep(20); for (const t of tabs) close(t); works(); await tick(); return tabs; };
for (const [name, locks] of Object.entries(LOCKS)) test(`${name}: two and three tabs that each lost a file of one name: each is asked for`, async () => {
  for (const [all, words, names] of [[[['', 'note.txt'], ['', 'note.txt']], '', 'note.txt, note.txt'], [[['one', 'note.txt'], ['', 'note.txt']], 'one', 'note.txt, note.txt'], [[['one', 'note.txt'], ['two', 'note.txt']], 'one\ntwo', 'note.txt, note.txt'], [[['one', 'note.txt'], ['two', 'note.txt'], ['three', 'note.txt']], 'one\ntwo\nthree', 'note.txt, note.txt, note.txt'], [[['one', 'a.txt'], ['two', 'note.txt']], 'one\ntwo', 'a.txt, note.txt']]) {
    await losts(locks, all); const B = await open(); is(B, words, [], words ? `${NO(names)} ${OTHER}` : NO(names)); if (!words) continue; close(B); await tick(); is(await open(), words, [], `${NO(names)} ${OTHER}`, 'and once more');
  }
});
test('the two were loaded again and say so already: each is asked for; and added once, one is left', async () => {
  reset(); const tabs = [await open(), await open()], again = [];
  for (const [i, t] of tabs.entries()) { W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); t.write(`words ${i}`, [FILE(`f${i}`)]); await sleep(10); close(t); await tick(); works(); again.push(await open(t.ses)); is(again[i], `words ${i}`, [], NO('note.txt')); }
  for (const t of again) close(t); await tick();
  const C = await open(); is(C, 'words 0\nwords 1', [], `${NO('note.txt, note.txt')} ${OTHER}`); C.write(C.m.box.text, [FILE('n')]); assert.match(C.says(), /again: note\.txt\./); C.write(C.m.box.text, [...C.m.box.files, FILE('n2')]); assert.doesNotMatch(C.says() ?? '', /Not kept/);
});
test('the store can not be read: a tab with nothing but a lost file takes no other tab\'s names with it, as its draft is left out', async () => {
  for (const locks of [false, true]) {
    reset(); W.nolocks = locks; W.idbMode = () => 'fail'; const X = await open(), Y = await open(); X.write('one', [FILE('x', 'a.txt'), FILE('z', 'image.png')]); await sleep(10); Y.write('', [FILE('y', 'image.png')]); await sleep(20);
    close(X); close(Y); await tick(); const E = await open(); assert.equal(E.m.box.text, 'one'); for (const name of [/a\.txt/, /image\.png/]) assert.match(E.says() ?? '', name, `without locks: ${locks}`);
  }
});
test('the box has the later of two such drafts already, and is shown again: the other one\'s names are asked for too', async () => {
  reset(); const tabs = [await open(), await open()];
  for (const [i, names] of [['a.txt', 'image.png'], ['image.png']].entries()) { W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); tabs[i].write(`words ${i}`, names.map((n, j) => FILE(`f${i}${j}`, n))); await sleep(10); close(tabs[i]); await tick(); works(); tabs[i] = await open(tabs[i].ses); }
  const E = await open(); tabs.forEach(close); await tick(); await E.show('bo'); await sleep(40); await E.show('ada'); await sleep(40);
  assert.match(E.m.box.text, /words 0/); assert.match(E.says() ?? '', /a\.txt/); assert.match(E.says(), /image\.png/);
});
test('one lost file, and a second tab wrote on from that draft: it is asked for once', async () => {
  for (const locks of [true, 'refused']) { reset(); W.nolocks = locks; const A = await open(); W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); A.write('one', [FILE()]); await sleep(10); close(A); await tick(); works(); const B = await open(); is(B, 'one', [], NO('note.txt')); const C = await open(); C.write('one, and quite another'); B.write('something else'); await sleep(20); close(B); close(C); await tick(); assert.equal((await open()).says().split('note.txt').length, 2); }
});
test('the lines, one by one: those of one draft are left as they are, and none goes with a draft that another began from', async () => {
  reset(); const { o } = await open(), of = (id, line, ...from) => ({ l: { line, out: { id } }, of: [id, ...from] }), lines = (...all) => { o.eachNamed(all); return all.map((x) => x.l.line); }, N = NO('n'), NN = NO('n, n');
  assert.deepEqual(lines(of('a', N), of('b', N)), ['', NN]); assert.deepEqual(lines(of('a', N, 'x'), of('b', N, 'x')), [N, N]); assert.deepEqual(lines(of('a', N), of('b', N), of('c', 'Why.', 'b')), [N, N, 'Why.']);
  assert.deepEqual(lines(of('a', `Why. ${N} ${OTHER}`), of('b', NO('m')), of('c', NO('m, n'))), [`Why. ${OTHER}`, '', NO('m, n, n, m')]); assert.deepEqual(lines(of('a', ''), of('b', 'Why.')), ['', 'Why.']);
});
test('a name with ", " in it is one name: another file does not cut it, and that very one takes it out', async () => {
  const ODD = 'a, b.txt', shown = (t) => t.says()?.replaceAll('\u00a0', ' ');
  await losts(false, [['x', ODD, 'c.txt']]); const B = await open(); assert.equal(shown(B), NO(`${ODD}, c.txt`)); B.write('x', [FILE('n', 'b.txt')]); assert.equal(shown(B), NO(`${ODD}, c.txt`)); B.write('x', [...B.m.box.files, FILE('m', 'a')]); assert.equal(shown(B), NO(`${ODD}, c.txt`)); B.write('x', [...B.m.box.files, FILE('o', ODD)]); assert.equal(shown(B), NO('c.txt'));
  reset(); const A = await open(); W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); A.write('m', [FILE('f', ODD)]); await A.send('refuse'); await sleep(20); close(A); await tick(); works(); const C = await open(); assert.ok(shown(C).endsWith(NO(ODD)), shown(C)); C.write('m', [FILE('n', 'b.txt')]); assert.ok(shown(C).endsWith(NO(ODD))); C.write('m', [...C.m.box.files, FILE('o', ODD)]); assert.doesNotMatch(C.says() ?? '', /Not kept/);
  assert.equal(A.o.addedAgain(NO(`c.txt, ${ODD}`), ODD), NO('c.txt'), 'as an earlier BarkBot wrote it'); assert.equal(A.o.notKept('', ['c.txt'], [ODD]).replaceAll('\u00a0', ' '), `Left in its own conversation: ${ODD}. ${NO('c.txt')}`); assert.equal(A.o.addedAgain(A.o.notKept('', ['c.txt'], [ODD]), 'b.txt'), A.o.notKept('', ['c.txt'], [ODD]));
});
