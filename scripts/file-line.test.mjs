// What the box says of a file is true (app/src/chat/draft-kept.ts `wentWith`, outbox.ts `leftThere`). A file that another tab's message has on its way
// stands here too, "may have been sent", while the store has not moved it; once that very message is taken the file and the line leave this box, and
// nothing else does. In doubt, both stay. And a picture that is in another conversation is not said to be "not kept". The same in the real box:
// own-words-box.test.mjs.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/;
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const ids = (t) => t.m.box.files.map((f) => f.id);
const sees = (t, words, files, why) => { assert.deepEqual([t.m.box.text, ids(t), t.says()], [words, files, undefined], why); };
const doubts = (t, words, files, why) => { assert.deepEqual([t.m.box.text, ids(t)], [words, files], why); assert.match(t.says() ?? '', DOUBT, why); };
const until = async (is, what) => { for (let i = 0; i < 2000 && !is(); i++) await sleep(2); assert.ok(is(), what); };
const inStore = (id) => until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.id === id), `${id} in the store`);
const refuses = () => { W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok'); };
/** On its way from tab A with a file the store does not move, till `answer(how)` is called. */
const onItsWay = async (words = 'see this', slow) => {
  reset(); const A = await open(); A.write(words, [FILE()]); await inStore('f'); await sleep(10); refuses();
  if (slow) W.idbMode = (what, _t, name) => (name !== 'barkbot-waiting' ? 'ok' : what === 'readwrite' ? 'fail' : { late: slow });
  let answer; const asked = new Promise((ok) => { answer = ok; }); server.next = [() => asked];
  const sent = A.send(); await until(() => server.asked.length, 'asked'); return { A, answer: async (how) => { answer(how); await sent; await sleep(5); await tick(); } };
};

test('a file on its way from another tab is shown with its doubt; taken, it leaves this box, and so does the line; a tab opened after it shows nothing', async () => {
  const { A, answer } = await onItsWay(), B = await open(); doubts(B, '', ['f']);
  await answer('ok'); sees(B, '', []); sees(A, '', []); assert.equal(server.ran.length, 1);
  sees(await open(), '', []); W.idbMode = () => 'ok'; close(A); close(B); await tick(); const C = await open(); assert.ok(!DOUBT.test(C.says() ?? ''));
});
test('a file alone, the same; and a tab opened in the moment Enter was pressed', async () => {
  const { answer } = await onItsWay(''), B = await open(); doubts(B, '', ['f']); await answer('ok'); sees(B, '', []);
  reset(); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); refuses(); server.ms = 80; void A.send('ok'); const C = await open(); doubts(C, '', ['f']); await until(() => !C.says(), 'the line goes'); sees(C, '', []);
});
test('words typed beside it stay, are kept as this tab\'s own, and carry no doubt, also when the page is loaded again', async () => {
  const { A, answer } = await onItsWay(), B = await open(); B.write('typed here'); await tick(); doubts(B, 'typed here', ['f']);
  await answer('ok'); sees(B, 'typed here', []); B.write('typed here!'); await sleep(5); W.idbMode = () => 'ok'; close(B); close(A); await tick(); sees(await open(), 'typed here!', []);
});
test('its person took the file out here and typed words: they stay, and the line goes as the message is taken', async () => {
  const { answer } = await onItsWay(), B = await open(); B.write('typed here'); B.write('typed here', []); await tick(); doubts(B, 'typed here', []); const { id } = B.m.box;
  await answer('ok'); sees(B, 'typed here', []); assert.equal(B.m.box.id, id, 'the same message');
});
test('the same file added here by its person, before or after the message is taken, is theirs and stays, also when loaded again', async () => {
  for (const when of ['before', 'after']) {
    const { A, answer } = await onItsWay(), B = await open(), add = async () => { B.write('', [...B.m.box.files, FILE('own')]); await tick(); };
    if (when === 'before') { await add(); doubts(B, '', ['f', 'own']); } await answer('ok'); if (when === 'after') { sees(B, '', []); W.idbMode = () => 'ok'; await add(); }
    sees(B, '', ['own'], when); W.idbMode = () => 'ok'; B.write('with it'); await inStore('own'); close(B); close(A); await tick(); sees(await open(), 'with it', ['own'], `${when}, loaded again`);
  }
});
for (const how of ['refuse', '500', 'lost', 'silent']) test(`not known to be taken (${how}): the file and the line stay, untouched and with words`, async () => {
  for (const words of ['', 'typed here']) { const { answer } = await onItsWay(), B = await open(); if (words) { B.write(words); await tick(); } await answer(how); doubts(B, words, ['f']); }
});
test('its tab is closed with no answer: the file and the line stay', async () => {
  const { A } = await onItsWay(), B = await open(); B.write('typed here'); await tick(); close(A); await tick(); doubts(B, 'typed here', ['f']); await B.show('bo'); await B.show('ada'); assert.ok(ids(B).includes('f')); assert.match(B.says(), DOUBT);
});
test('another message is taken, not that one: the file and the line stay', async () => {
  const { answer } = await onItsWay(), B = await open(), C = await open('bo'); doubts(B, '', ['f']); C.write('to another bot'); await C.send('ok'); await sleep(5); assert.equal(server.asked.length, 2); doubts(B, '', ['f']); await answer('ok'); sees(B, '', []);
});
test('taken while the other tab still reads a slow store: it never stands there after', async () => {
  const { answer } = await onItsWay('see this', 60), opening = open(); await sleep(30); await answer('ok'); const B = await opening; sees(B, '', []);
});
test('the bot is not open in the other tab as it is taken: nothing stands there on return, its words do', async () => {
  for (const words of ['', 'typed here']) { const { answer } = await onItsWay(), B = await open(); if (words) { B.write(words); await tick(); } await B.show('bo'); await answer('ok'); assert.equal(B.drafts.ada?.text ?? '', words); assert.equal(B.drafts.ada?.line, undefined); await B.show('ada'); sees(B, words, []); }
});
test('the other tab is closed before the answer, and one opened after it: its words, no file, no doubt', async () => {
  for (const out of [false, true]) { const { answer } = await onItsWay(), B = await open(); B.write('typed here'); if (out) B.write('typed here', []); await sleep(5); close(B); await tick(); const C = await open(); doubts(C, 'typed here', out ? [] : ['f']); close(C); await tick(); await answer('ok'); sees(await open(), 'typed here', []); }
});
test('a third tab that took over a closed one\'s words and file: both leave it as the message is taken', async () => {
  const { answer } = await onItsWay(), B = await open(); B.write('typed here'); await sleep(5); close(B); await tick(); const C = await open(); doubts(C, 'typed here', ['f']); await answer('ok'); sees(C, 'typed here', []);
});
test('what the first tab types meanwhile and is shown here is still that tab\'s alone: once in the next box', async () => {
  const { A, answer } = await onItsWay(); A.write('and next', []); await sleep(5); const B = await open(); doubts(B, 'and next', ['f']);
  await answer('ok'); sees(B, 'and next', []); await sleep(5); W.idbMode = () => 'ok'; close(B); close(A); await tick(); sees(await open(), 'and next', []);
});
test('words that may have gone themselves stand in the row: the file leaves, their doubt stays', async () => {
  reset(); const A = await open(); A.write('may have gone'); await A.send('500'); assert.match(A.says(), DOUBT); await sleep(5); const { o } = A;
  A.write('may have gone', [FILE()]); await inStore('f'); await sleep(10); refuses(); A.m.box = { ...A.m.box, files: [] }; const X = o.enter('ada', { id: o.newId(), text: 'another', pictures: [], files: [FILE()] }, 0); await tick(); A.write('may have gone, and more'); await sleep(5);
  const B = await open(); assert.ok(ids(B).includes('f')); assert.match(B.says(), DOUBT); A.notes.took(X.id); await tick(); assert.deepEqual(ids(B), []); assert.equal(B.m.box.text, 'may have gone, and more'); assert.match(B.says() ?? '', DOUBT);
});
test('the same, and that tab is closed before the answer: the next one has the words, with their own doubt', async () => {
  reset(); const A = await open(); A.write('may have gone'); await A.send('500'); await sleep(5); const { o } = A;
  A.write('may have gone', [FILE()]); await inStore('f'); await sleep(10); refuses(); A.m.box = { ...A.m.box, files: [] }; const X = o.enter('ada', { id: o.newId(), text: 'another', pictures: [], files: [FILE()] }, 0); await tick(); A.write('may have gone, and more'); await sleep(5);
  const B = await open(); B.write('may have gone, and here'); await sleep(5); close(B); await tick(); A.notes.took(X.id); await tick(); const C = await open(); assert.equal(C.m.box.text, 'may have gone, and here'); assert.deepEqual(ids(C), []); assert.match(C.says() ?? '', DOUBT);
});
test('words of this tab that may have gone came into the box beside it: the file leaves, their doubt stays', async () => {
  const { answer } = await onItsWay(), B = await open(), { o } = B; doubts(B, '', ['f']); const line = B.m.box.line;
  const out = o.enter('ada', { id: o.newId(), text: 'about a picture', pictures: [], files: [] }, 0, true); out.doubt = true; o.box(out, line); B.write('about a picture'); await sleep(5); doubts(B, 'about a picture', ['f']);
  await answer('ok'); doubts(B, 'about a picture', []);
});
test('two on their way, and no room for the row of one: the other is taken, and the words of the first stay in doubt', async () => {
  reset(); const A = await open(), { o } = A; A.write('', [FILE()]); await inStore('f'); await sleep(10); refuses(); W.quota = (k, v) => k.startsWith('barkbot.out.') && v.includes('no room');
  A.m.box = { ...A.m.box, files: [] }; o.enter('ada', { id: o.newId(), text: 'no room for this', pictures: [], files: [] }, 0); const Y = o.enter('ada', { id: o.newId(), text: 'y', pictures: [], files: [FILE()] }, 0); A.write('next'); await sleep(5);
  A.notes.took(Y.id); W.quota = () => false; close(A); await tick(); const B = await open(); assert.deepEqual(ids(B), []); assert.match(B.m.box.text, /no room for this/); assert.match(B.says() ?? '', DOUBT);
});
test('taken between the box being read and drawn: asked again once it is drawn; and words typed in that moment do not hide whose it is', async () => {
  const L = { maybe: 'It may have been sent.', beside: (x) => x };
  for (const typed of [false, true]) {
    const { answer } = await onItsWay(), B = await open('bo'), { d, o } = B, found = await d.load('ada', 's-ada', undefined, L, () => true); assert.deepEqual(found.files.map((f) => f.id), ['f']); d.placed('ada', L);
    if (typed) { void d.hold('ada', { ...o.EMPTY, id: o.newId(), text: 'quick' }, L); d.drawn('ada'); void d.hold('ada', { ...found, id: o.newId(), text: 'quick' }, L); }
    await answer('ok'); if (typed) { assert.deepEqual([B.drafts.ada?.text, B.drafts.ada?.files, B.drafts.ada?.line], ['quick', [], undefined]); continue; }
    assert.equal(d.wentWith('ada'), null, 'not drawn yet'); d.drawn('ada');
    assert.deepEqual(d.wentWith('ada'), { files: ['f'], line: true }); assert.equal(d.wentWith('ada'), null, 'once');
  }
});
test('no room for the message\'s own row: its words stand here in doubt, and stay so', async () => {
  reset(); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); refuses(); W.quota = (k) => k.startsWith('barkbot.out.');
  let answer; const asked = new Promise((ok) => { answer = ok; }); server.next = [() => asked]; const sent = A.send(); await until(() => server.asked.length, 'asked'); const B = await open(); doubts(B, 'see this', ['f']); answer('ok'); await sent; await sleep(5); doubts(B, 'see this', ['f']);
});
test('sent on from the other tab, with an answer that never came: it is a message of that tab, and stays in its box', async () => {
  const { answer } = await onItsWay(), B = await open(); B.write('from here'); await tick(); await B.send('500'); doubts(B, 'from here', ['f']); await answer('ok'); doubts(B, 'from here', ['f']);
});

/** What every tab wrote and was told has come to all of them, however late; then all go, the store works again, and a new tab is opened. */
const nextTab = async (...all) => { await sleep(40); for (const t of all) close(t); W.late = null; W.idbMode = () => 'ok'; W.quota = () => false; await tick(); return open(); };
const LATE = () => 2; // tabs that hear of each other a little late, as those of a browser do
for (const last of ['sent', 'emptied']) test(`two tabs that let go of it a moment apart, and each still sees it in the other: with both boxes empty (${last}) it is not there in a new tab`, async () => {
  const { A, answer } = await onItsWay(), B = await open(); B.write('typed here'); await sleep(10); W.late = LATE; await answer('ok'); await sleep(20); sees(B, 'typed here', []);
  if (last === 'sent') await B.send('ok'); else B.write('', []); sees(await nextTab(A, B), '', []);
});
for (const how of ['refuses', 'is slow']) test(`the same with three tabs, of which one only showed it, and a store that ${how}`, async () => {
  const { A, answer } = await onItsWay(), D = await open(), B = await open(), C = await open(); B.write('in B'); C.write('in C'); await sleep(10); W.late = LATE;
  if (how === 'is slow') W.idbMode = (what) => (what === 'readwrite' ? { late: 20 } : 'ok');
  await answer('ok'); await sleep(60); for (const t of [B, C, D]) assert.deepEqual(ids(t), []);
  B.write('', []); await sleep(60); C.write('', []); sees(await nextTab(A, B, C, D), '', []);
});
test('three tabs: one is closed before the answer, one was only written in: the next tab has the closed one\'s words, and no file', async () => {
  const { A, answer } = await onItsWay(), B = await open(), C = await open(); B.write('in B'); C.write('in C'); await sleep(10); close(B); await answer('ok'); sees(C, 'in C', []);
  C.write('', []); const D = await nextTab(A, C); assert.deepEqual([D.m.box.text, ids(D)], ['in B', []]); assert.doesNotMatch(D.says() ?? '', DOUBT);
});
for (const words of ['', 'see this']) test(`kept by a BarkBot that wrote no id beside its draft, never sent${words && ', with words'}: it is there, and nothing is said of it`, async () => {
  reset(); const A = await open(); A.write(words, [FILE()]); await inStore('f'); close(A); for (const k of Object.keys(W.disk)) if (/^barkbot\.(own|draftid)\./.test(k)) delete W.disk[k]; sees(await open(), words, ['f']);
});
test('refused, so it is back in its own tab, and another tab is emptied: a new tab does not say of the file that it may have been sent', async () => {
  reset(); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); server.next = ['refuse']; await A.send(); await sleep(20); const B = await open(); B.write('in B', []); await sleep(20); B.write('', []); await sleep(20); const C = await open();
  assert.deepEqual([A.m.box.text, ids(A)], ['see this', ['f']]); assert.doesNotMatch(C.says() ?? '', DOUBT);
});
test('a file whose tab had no room to say that it stands there, never sent: a new tab shows it with no line', async () => {
  reset(); const A = await open(); W.quota = (k) => /^barkbot\.(own|draftid)\./.test(k); A.write('', [FILE()]); await inStore('f'); sees(await nextTab(A), '', ['f']);
});
test('a file kept for a box whose words are another\'s by now, never sent: it is there, and nothing is said of it', async () => {
  reset(); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); close(A); for (const k of Object.keys(W.disk)) if (k.startsWith('barkbot.own.')) delete W.disk[k]; W.disk['barkbot.draftid.ada'] = JSON.stringify({ id: 'x', of: 'y' }); sees(await open(), 'see this', ['f']);
});
test('its person takes the file out just as its message is taken in the other tab: it is not there in a new tab', async () => {
  const { A, answer } = await onItsWay(), B = await open(); B.write('typed here'); await sleep(10); W.late = LATE; const done = answer('ok'); await until(() => server.idem.size, 'taken'); B.write('typed here', []); await done; B.write('', []); sees(await nextTab(A, B), '', []);
});
test('a third tab sent the file on, and what came of that is not known: it is kept with that message and its line, though the first one was taken', async () => {
  const { A, answer } = await onItsWay(), B = await open(), C = await open(); B.write('typed here'); C.write('from C'); await sleep(10); await C.send('500'); doubts(C, 'from C', ['f']); W.late = LATE;
  await answer('ok'); await sleep(20); B.write('', []); doubts(C, 'from C', ['f']); doubts(await nextTab(A, B, C), 'from C', ['f']);
});
test('it was not taken: a file let go of in one tab is still there, with its line, from the other', async () => {
  const { A, answer } = await onItsWay(), B = await open(); B.write('typed here'); await sleep(10); W.late = LATE; const done = answer('500'); B.write('typed here', []); await done; B.write('', []); doubts(await nextTab(A, B), 'see this', ['f']);
});
test('not known to be taken, and its own tab lets go of it: it is not noted as gone while another tab has it, and stays there with its line', async () => {
  const { A, answer } = await onItsWay(), B = await open(); B.write('typed here'); await sleep(10); await answer('500'); A.write('', []); await sleep(10);
  assert.equal(W.disk['barkbot.let.ada.f'], undefined); doubts(B, 'typed here', ['f']); const C = await nextTab(A, B); doubts(C, 'typed here', ['f']);
});
test('one tab: a file sent and taken while the store refuses is not there when it is opened again', async () => {
  const { A, answer } = await onItsWay(); await answer('ok'); sees(await nextTab(A), '', []);
});

const PICTURE = (name = 'cat.png', of = 'older') => ({ id: name, name, data: '', ref: name, of }), THERE = 'Left in its own conversation: cat.png.';
const LINES = { maybe: '', beside: (x) => x };
const holds = async (t, text, pictures, files = []) => { t.m.box = { id: t.o.newId(), text, pictures, files }; await t.d.hold('ada', { ...t.m.box }, LINES); await sleep(5); };
for (const how of ['its tab\'s own row', 'the draft all tabs share', 'a message that was not sent']) test(`a picture of another conversation is not said to be lost: from ${how}; the words are there, and it is said once, also loaded again`, async () => {
  reset(); const A = await open(); await holds(A, 'what is it', [PICTURE()]);
  if (how.startsWith('a message')) { const out = A.o.enter('ada', A.m.box, 0); await tick(); A.o.back(out, 'Not sent.'); await sleep(5); }
  close(A); if (how.startsWith('the draft')) for (const k of Object.keys(W.disk)) if (k.startsWith('barkbot.own.')) delete W.disk[k];
  for (let i = 0; i < 2; i++) { const B = await open(); assert.equal(B.m.box.text, 'what is it'); assert.deepEqual(B.m.box.pictures, []); assert.doesNotMatch(B.says() ?? '', /Not kept/); assert.equal(B.says().split(THERE).length, 2, B.says()); await sleep(5); close(B); await tick(); }
});
test('its own conversation: the picture is there, and no line', async () => {
  reset(); const A = await open(); await holds(A, 'what is it', [PICTURE('cat.png', 's-ada')]); close(A); const B = await open(); assert.deepEqual([B.m.box.pictures.length, B.says()], [1, undefined]);
});
test('a picture of another conversation and a file that was lost: each in its own words, and added again the file\'s goes', async () => {
  reset(); refuses(); W.idbMode = () => 'ok'; const A = await open(); await holds(A, 'both', [PICTURE()]); A.m.box = { ...A.m.box, id: A.o.newId(), files: [FILE()] }; void A.d.hold('ada', { ...A.m.box }, LINES); close(A); await tick();
  const B = await open(); assert.equal(B.says(), `${THERE} Not kept, so add again: note.txt.`); B.write('both', [FILE('g')]); assert.equal(B.says(), THERE);
});
test('the lines: each part keeps its place, and nothing else is taken with the doubt', async () => {
  reset(); const { o } = await open(), NO = 'Not kept, so add again: a.txt.', MAY = 'This was on its way, so it may have been sent', LOOK = 'ook in the conversation before sending it again.', OTHER = 'Some of this was written in another tab.', LATER = 'A later version of this was sent. Look in the conversation before sending it.';
  assert.equal(o.notKept('', ['a.txt'], ['cat.png']), `${THERE} ${NO}`); assert.equal(o.asOne([NO, THERE, `Refused. ${THERE}`]), `Refused. ${THERE} ${NO}`);
  assert.equal(o.asOne([`${MAY}: l${LOOK}`, THERE, NO]), `${MAY}. ${THERE} ${NO} L${LOOK}`);
  for (const [line, name, then] of [[THERE, 'cat.png', undefined], [`${THERE} ${NO}`, 'cat.png', NO], [`${THERE} ${NO}`, 'a.txt', THERE], [`${THERE} ${OTHER}`, 'cat.png', OTHER], [THERE, 'at.png', THERE]]) assert.equal(o.addedAgain(line, name), then, `${line} + ${name}`);
  for (const [line, then] of [[`${MAY}: l${LOOK}`, undefined], [`Refused v1.2. ${MAY}. ${NO} L${LOOK}`, `Refused v1.2. ${NO}`], [`${MAY}. ${OTHER} L${LOOK}`, OTHER], [`${MAY}. ${LATER}`, LATER], [NO, NO], [undefined, undefined]]) assert.equal(o.noDoubt(line), then, String(line));
});
