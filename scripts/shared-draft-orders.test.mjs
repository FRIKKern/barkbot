// Two tabs and one shared draft. Check what each person is told, then read what survived in a fresh tab.
import assert from 'node:assert/strict';
import { test as check } from 'node:test';
import { W, server, writer, tick, reset, close } from './lib/tabs.mjs';

const RISK = /draft from another tab may be lost/i;
let off = 0;
const test = (title, run) => check(title, {timeout: 30_000}, async () => {
  const now = Date.now, start = now(); reset(); off = 0;
  try { Date.now = () => start + off; await run(); }
  finally { Date.now = now; off = 0; reset(); }
});
const SHARED = 'barkbot.draft.ada', NAME = 'barkbot.draftid.ada', OWN = 'barkbot.own.', OUT = 'barkbot.out.', MAY = /may have been sent/, MINUTE = 61_000;
// In tabs.mjs lock queries and storage deliveries run as microtasks. Cross that queue once. For a send or a file, wait for the store itself.
const quiet = () => tick(1);
const until = async (ready, why) => { const end = performance.now() + 25_000; while (!ready()) { assert.ok(performance.now() < end, why); await quiet(); } };
const open = async (ses) => { const t = await writer('ada', false, ses); await quiet(); return t; };
const write = async (t, words, files) => { t.write(words, files); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { assert.ok(t.open); close(t); await quiet(); } };
/** Whether the line stands over this tab's box that the browser can't keep what is in it. */
const says = async (t) => (await import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href)).notKept('ada');
const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
const room = (left) => { const max = used(W.disk) + left; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
const roomy = () => { W.quota = () => false; };
const noRows = (of) => { W.quota = (k, _v, t) => k.startsWith(OWN) && (!of || t === of); };
const noMessages = () => { W.quota = (k) => k.startsWith(OWN) || k.startsWith(OUT); };
const rows = () => Object.keys(W.disk).filter((k) => k.startsWith(OWN) || k.startsWith(OUT)), rowOf = (t) => `${OWN}ada.${t.o.thisPage()}`, name = () => JSON.parse(W.disk[NAME] ?? 'null');
const lines = (t) => t.m.box.text.split('\n').sort();
const box = (t, words, why) => assert.equal(t.m.box.text, words, why);
const two = async (nolocks = false) => { W.nolocks = nolocks; const A = await open(), B = await open(); noRows(); return { A, B }; };
const only = async (t, words) => {
  assert.ok(words && t.m.box.id); box(t, words);
  assert.deepEqual([W.disk[SHARED], name()?.id, name()?.page, rows(), await says(t)], [words, t.m.box.id, t.o.thisPage(), [], false], 'control: kept only here, under its own id');
};
const left = async (words, nolocks) => { const { A, B } = await two(nolocks); await write(A, words); await only(A, words); await shut(A); return { A, B }; };
const refused = async (t, words, older) => { box(t, words); assert.deepEqual([await says(t), W.disk[SHARED], rows()], [true, older, []], 'said at once, and the older words stay'); };
/** Hold this Enter at the server until the message is actually in the shared draft. Always release it, even on a failed assertion. */
async function inFlight(B, during, answer = 'ok') {
  const id = B.m.box.id, reply = Promise.withResolvers();
  assert.deepEqual(server.asked, []); assert.equal(W.disk[SHARED], 'rose');
  server.next = [() => reply.promise];
  const sent = B.send('ok');
  try {
    await until(() => server.asked.length && W.disk[SHARED] === 'oak', 'Enter reached both the server and the shared draft');
    assert.deepEqual(server.asked.map((r) => r.by.id), [id]); assert.deepEqual(rows(), []); assert.match(B.says() ?? '', RISK);
    await during();
  } finally { reply.resolve(answer); await sent; }
}
const LOCKS = [[false, 'locks'], [true, 'no locks'], ['refused', 'locks refused']], NONE = LOCKS.slice(1);

for (const [no, how] of LOCKS) test(`O1 (${how}) B writes two lines, A writes the first of them, A is closed, B is emptied and closed: the next tab has A's`, async () => {
  const { A, B } = await two(no); await write(B, 'rose\nbud'); await write(A, 'rose'); assert.deepEqual([await says(A), await says(B)], [false, true]); assert.deepEqual(rows(), [], 'control: no rows');
  await shut(A); await write(B, ''); await shut(B); box(await open(), 'rose');
});
test('O2 both are open, B writes, A writes, B is emptied: the next tab has A\'s', async () => {
  const { A, B } = await two(); await write(B, 'rose'); await write(A, 'bud'); assert.equal(await says(B), true); await write(B, ''); assert.equal(await says(A), false); await shut(A, B); box(await open(), 'bud');
});
for (const [no, how] of LOCKS) test(`O3 (${how}) B writes before A closes: A sees the warning, B keeps the place`, async () => {
  const { A, B } = await two(no); await write(A, 'bud'); await only(A, 'bud'); await write(B, 'rose'); await only(B, 'rose');
  box(A, 'bud'); assert.equal(await says(A), true); await shut(A, B); box(await open(), 'rose');
});
for (const [no, how] of NONE) test(`O3b (${how}) B writes on before A answers the first letter`, async () => {
  const { A, B } = await two(no); await write(A, 'rose'); await only(A, 'rose'); W.lag.add(A);
  try {
    for (const text of ['o', 'oak']) {
      await write(B, text); await refused(B, text, 'rose'); assert.equal(name().page, '?' + B.m.box.id.slice(1));
    }
  } finally { W.lag.delete(A); W.deliver(A); await quiet(); }
  await only(B, 'oak'); assert.equal(await says(A), true); await shut(A, B); box(await open(), 'oak');
});
for (const [words, how] of [['rose oak', 'written on'], ['', 'emptied']]) test(`O4 A is closed, B opens with its words, and they are ${how}: that is what the next tab has`, async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); await shut(A, other); const B = await open(); box(B, 'rose'); assert.equal(await says(B), false); await write(B, words); assert.equal(await says(B), false); await shut(B); box(await open(), words);
});
test('O5 A stays open, B opens with its words and writes on in them: A says that its own are not kept, and the next tab has B\'s', async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); await shut(other); const B = await open(); box(B, 'rose'); await write(B, 'rose oak'); assert.deepEqual([await says(A), await says(B)], [true, false]); await shut(A, B); box(await open(), 'rose oak');
});
test('O6 both write in the same moment: the one that lost the place says so once it hears, and the other says nothing', async () => {
  const { A, B } = await two(); W.lag.add(A); W.lag.add(B);
  try { await write(A, 'rose'); await only(A, 'rose'); await write(B, 'oak'); assert.ok(A.inbox.length && B.inbox.length); }
  finally { W.lag.clear(); W.deliver(A); W.deliver(B); }
  assert.deepEqual([await says(A), await says(B)], [true, false]); await shut(A, B); box(await open(), 'oak');
});
test('O22 A is closed, B sends with no room for the message, and is closed before an answer: the next tab has it, and says that it may have been sent', async () => {
  const { B } = await left('rose'); noMessages(); await write(B, 'oak');
  await inFlight(B, async () => { await shut(B); const C = await open(); box(C, 'oak'); assert.match(C.says() ?? '', MAY); });
});
for (const room of ['none', 'draft', 'both']) test(`O23 B writes on and switches bots before the answer, room for new rows: ${room}`, async () => {
  const { A, B } = await left('rose'), writes = []; noMessages(); await write(B, 'oak');
  await inFlight(B, async () => {
    await write(B, 'leaf'); await B.show('bo'); assert.deepEqual([B.m.bot, B.drafts.ada.text, W.disk[SHARED]], ['bo', 'leaf', 'oak\nleaf']);
    W.quota = (k, v) => { if (k === SHARED) writes.push(v); return (room !== 'both' && k.startsWith(OUT)) || (room === 'none' && k.startsWith(OWN)); };
  });
  assert.deepEqual(server.ran.map((x) => x.content), ['oak']);
  assert.equal([...B.own.keys()].some((k) => k.startsWith(OUT)), room === 'both', 'control: the last save of the message');
  const warning = B.o.sentToo('ada', B.drafts.ada.id, null) ?? '';
  if (room === 'none') {
    assert.match(warning, RISK); assert.deepEqual([W.disk[SHARED], name().id, rows()], ['leaf', B.drafts.ada.id, []]);
    await shut(B); box(await open(), 'leaf'); return;
  }
  assert.doesNotMatch(warning, RISK); assert.deepEqual(writes, ['rose']);
  assert.deepEqual([W.disk[SHARED], name().id, JSON.parse(W.disk[rowOf(B)]).text], ['rose', A.m.box.id, 'leaf']);
  await shut(B); assert.deepEqual(lines(await open()), ['leaf', 'rose']);
});
for (const late of [false, true]) test(`O23b C sends B's new words, B hears ${late ? 'after' : 'before'} C empties the shared draft`, async () => {
  const { A, B } = await left('rose'); noMessages(); await write(B, 'oak');
  await inFlight(B, async () => { await write(B, 'leaf'); await B.show('bo'); });
  const C = await open(), pending = [], { onstorage } = B; box(C, 'leaf'); assert.equal(C.m.box.id, B.drafts.ada.id); roomy();
  try {
    if (late) B.onstorage = (e) => pending.push(e);
    await C.send('ok');
    if (late) await until(() => !B.ls[SHARED] && !B.ls[NAME] && pending.length, 'C emptied the place before B handled Enter');
  } finally { B.onstorage = onstorage; for (const e of pending) onstorage(e); await quiet(); }
  assert.deepEqual(server.ran.map((x) => x.content), ['oak', 'leaf']); assert.equal(B.drafts.ada, undefined);
  assert.deepEqual([W.disk[SHARED], name().id], ['rose', A.m.box.id]); await shut(B, C); box(await open(), 'rose');
});
test('O24 A is closed, B writes and has a file, with no row to list it: the next tab has B\'s words and its file, and the file never stands with A\'s words', async () => {
  const { B } = await left('rose'); assert.equal(W.disk['barkbot.waiting.ada'], undefined);
  await write(B, 'oak', [{ id: 'leaf', name: 'leaf.txt', size: '3 B', data: 'YWJj' }]);
  await until(() => W.disk['barkbot.waiting.ada'] === '1', 'the file was stored'); await only(B, 'oak'); assert.match(B.says() ?? '', RISK);
  await shut(B); const C = await open(); box(C, 'oak'); assert.deepEqual(C.m.box.files.map((x) => x.name), ['leaf.txt']);
});
for (const first of [true, false]) test(`O27 A closes ${first ? 'before B writes and closes' : 'while B awaits the lock answer'}: the only copy of A survives`, async () => {
  const { A, B } = await two(), { query } = B.nav.locks, gate = Promise.withResolvers(); let asked = 0;
  await write(A, 'rose'); await only(A, 'rose'); if (first) await shut(A);
  B.nav.locks.query = async () => { asked++; await gate.promise; return query(); };
  try {
    B.write('oak'); await refused(B, 'oak', 'rose'); assert.equal(asked, 1); close(first ? B : A);
  } finally { B.nav.locks.query = query; gate.resolve(); await quiet(); }
  if (!first) { await refused(B, 'oak', 'rose'); await shut(B); }
  assert.equal(name().id, A.m.box.id); box(await open(), 'rose');
});
test('O27b B writes, then A closes in the same turn without hearing a warning', async () => {
  const { A, B } = await two(); await write(A, 'rose'); await only(A, 'rose'); B.write('oak'); close(A); await quiet();
  await refused(B, 'oak', 'rose'); await shut(B); box(await open(), 'rose');
});

test('O29 A writes on with no room for the name of that, B opens with its words and is closed, and A is emptied: they do not come back', async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); const its = name().id; W.quota = (k, _v, t) => k.startsWith(OWN) || (k === NAME && t === A); await write(A, 'rose oak'); assert.deepEqual([W.disk[SHARED], name().id], ['rose oak', its], 'control: by its older name');
  await shut(other); const B = await open(); box(B, 'rose oak'); assert.equal(name().page, B.o.thisPage(), 'control: B named them'); await shut(B); assert.equal(await says(A), false); await write(A, ''); assert.equal(W.disk[SHARED], undefined); await shut(A); box(await open(), '');
});
test('O30 A is open, B opens with its words and writes nothing, and A writes on: nothing is said in either', async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); await shut(other); const B = await open(); box(B, 'rose'); await write(A, 'rose oak'); assert.deepEqual([await says(A), await says(B)], [false, false]); await shut(A, B); box(await open(), 'rose oak');
});

for (const no of [true, 'refused']) test(`O7 (${no === true ? 'no locks' : 'locks refused'}) A was quiet for a minute and may be closed, and B writes: A's words stay and nothing is said there, and B is told at once`, async () => {
  const { A, B } = await two(no); await write(A, 'rose'); off += MINUTE; await write(B, 'oak'); await refused(B, 'oak', 'rose'); assert.equal(await says(A), false); await shut(A, B); box(await open(), 'rose');
});
for (const [no, how] of LOCKS) for (const end of ['stays', 'is emptied']) test(`O9 (${how}) A is closed, B was open and writes, no room for a row, and B ${end}: B is told at once, and A's words are in the next tab`, async () => {
  const { A, B } = await left('rose', no); room(0); await write(B, 'oak'); await refused(B, 'oak', 'rose');
  if (end !== 'stays') await write(B, ''), assert.equal(await says(B), false);
  await shut(B); const C = await open(); box(C, 'rose'); assert.equal(C.m.box.id, A.m.box.id);
});
test('O9a no room for an id either: a shorter draft cannot silently take the place of the closed one', async () => {
  const { A, B } = await two(); room(SHARED.length + 4); await write(A, 'rose');
  assert.deepEqual([W.disk[SHARED], name(), rows(), await says(A)], ['rose', null, [], false]);
  await shut(A); await write(B, 'oak'); await refused(B, 'oak', 'rose'); await shut(B); box(await open(), 'rose');
});
test('O9b no locks and no pagehide: a recent write is not proof that A can hear a warning', async () => {
  const { A, B } = await two(true); await write(A, 'rose'); await only(A, 'rose'); close(A, true);
  await write(B, 'oak'); await refused(B, 'oak', 'rose'); await shut(B); box(await open(), 'rose');
});
test('O9c only an older id fits: the closed tab keeps its last words', async () => {
  const { A, B } = await two(); await write(A, 'rose'); await only(A, 'rose'); const old = name().id;
  W.quota = (key) => key === NAME || key.startsWith(OWN); await write(A, 'rose oak'); assert.equal(name().id, old); assert.equal(await says(A), false);
  await shut(A); await write(B, 'bud'); await refused(B, 'bud', 'rose oak'); await shut(B); box(await open(), 'rose oak');
});
test('O10 A is closed, B has room for a row of its own and writes: the next tab has the words of both, each once, and nothing is said', async () => {
  const { A, B } = await left('rose'); noRows(A); await write(B, 'oak'); assert.ok(W.disk[rowOf(B)], 'control: B has a row'); assert.equal(await says(B), false); await shut(B); assert.deepEqual(lines(await open()), ['oak', 'rose']);
});
for (const [no, how] of NONE) test(`O10 (${how}) the same, and there is no room for a letter more as B goes: its row stays, and the next tab has the words of both`, async () => {
  const { A, B } = await left('rose', no); W.quota = (k, v, t) => k.startsWith(OWN) && (t === A || v.includes('"bases"')); await write(B, 'oak');
  assert.equal(W.disk[SHARED], 'rose'); assert.equal(await says(B), false); assert.ok(JSON.parse(W.disk[rowOf(B)]).beat);
  room(0); await shut(B); const row = JSON.parse(W.disk[rowOf(B)]); assert.deepEqual([row.text, row.left], ['oak', true]); roomy(); assert.deepEqual(lines(await open()), ['oak', 'rose']);
});
test('O10a without locks, even a store refusing every write on close leaves the original row intact', async () => {
  const { A, B } = await two(true); roomy(); await write(A, 'rose'); const key = rowOf(A), was = W.disk[key]; assert.equal(JSON.parse(was).text, 'rose');
  await write(B, 'oak'); assert.equal(W.disk[SHARED], 'oak'); W.quota = () => true; await shut(A); assert.equal(W.disk[key], was);
  roomy(); await shut(B); off += MINUTE; assert.deepEqual(lines(await open()), ['oak', 'rose']);
});
test('O11 room for 102 letters more, B has the shared draft only and is closed, A writes on: the next tab has the words of both', async () => {
  const A = await open(); await write(A, 'w1.'); room(102); const B = await open(); await write(B, 'w1. w4. w7. w9.'); assert.deepEqual([W.disk[SHARED], rows(), await says(B)], ['w1. w4. w7. w9.', [rowOf(A)], false], 'control: only A has a row');
  await shut(B); await write(A, 'w1. w3. w10.'); assert.equal(await says(A), false); await shut(A); assert.deepEqual(lines(await open()), ['w1. w3. w10.', 'w1. w4. w7. w9.']);
});
for (const [a, b] of [['rose\n\nbud', 'rose\nbud'], ['rose bud', 'rose bud\nand a lamp']]) test(`O12 A leaves ${JSON.stringify(a)} and is closed, B writes ${JSON.stringify(b)}: B is told, and the next tab has A's, just as it was`, async () => {
  const { B } = await left(a); await write(B, b); await refused(B, b, a); await write(B, ''); await shut(B); box(await open(), a);
});
test('O13 B writes "rose", A writes "bud", B is emptied, A changes to "rose" and is closed, B writes: B is told, and the next tab has A\'s "rose"', async () => {
  const { A, B } = await two(); await write(B, 'rose'); await write(A, 'bud'); await write(B, ''); await write(A, 'rose'); assert.equal(await says(A), false, 'control'); await shut(A); await write(B, 'oak'); await refused(B, 'oak', 'rose'); await write(B, ''); await shut(B); box(await open(), 'rose');
});
test('O14 A is closed, there is room again, B writes the same words in a row of its own, C writes, and both are emptied: the next tab has A\'s', async () => {
  const A = await open(), B = await open(), C = await open(); noRows(); await write(A, 'rose'); await only(A, 'rose'); await shut(A); roomy(); await write(B, 'rose'); assert.ok(W.disk[rowOf(B)], 'control: a row'); await write(C, 'oak'); assert.deepEqual([await says(B), await says(C)], [false, false]);
  await write(B, ''); await write(C, ''); assert.deepEqual(rows(), []); await shut(B, C); box(await open(), 'rose');
});
/** Both write the same words. The place is the last one's, by its id, and the other says that its own are not kept. */
const same = async () => {
  const { A, B } = await two(); await write(A, 'rose'); await only(A, 'rose');
  const { fire } = A; // Browsers do not fire an event for the unchanged text, only for the new id.
  try { A.fire = (kind, e) => { if (kind !== 'storage' || e.key !== SHARED) fire(kind, e); }; await write(B, 'rose'); }
  finally { A.fire = fire; }
  await only(B, 'rose'); assert.notEqual(A.m.box.id, B.m.box.id); assert.equal(await says(A), true); return { A, B };
};
test('O15a both write the same words, B is closed, A is emptied: the next tab has B\'s', async () => { const { A, B } = await same(); await shut(B); await write(A, ''); await shut(A); box(await open(), 'rose'); });
test('O15b both write the same words, A is closed, B is emptied: A was told, and nothing comes back', async () => { const { A, B } = await same(); await shut(A); await write(B, ''); await shut(B); box(await open(), ''); });
test('O15c A is closed, B writes the same words and is emptied: B is told, and the next tab has A\'s', async () => {
  const { B } = await left('rose'), its = name().id; await write(B, 'rose'); await refused(B, 'rose', 'rose'); assert.equal(name().id, its); await write(B, ''); await shut(B); box(await open(), 'rose');
});
test('O15d both open, only the first id fits: B is told and cannot erase A by emptying its own identical draft', async () => {
  const { A, B } = await two(); await write(A, 'rose'); await only(A, 'rose'); W.quota = (k) => k.startsWith(OWN) || k === NAME;
  await write(B, 'rose'); await refused(B, 'rose', 'rose'); await only(A, 'rose'); await shut(A); await write(B, ''); await shut(B); box(await open(), 'rose');
});
for (const words of ['', 'bud']) test(`O16 A writes "rose", B writes it and a line more over it: A is told, B is not, and once A is closed and B becomes ${JSON.stringify(words)}, that is what the next tab has`, async () => {
  const { A, B } = await two(); await write(A, 'rose'); await write(B, 'rose\nbud'); assert.deepEqual([await says(A), await says(B)], [true, false]); await shut(A); await write(B, words); await shut(B); box(await open(), words);
});
for (const [words, what] of [['rose\nbu d', 'a space within a line'], ['rose\n bud', 'a space before a line'], ['rose\n\nbud', 'a blank line']]) test(`O17 no room for ${what}: it is said, and the older words stay`, async () => {
  const { A, B } = await two(); await write(A, 'rose\nbud'); await only(A, 'rose\nbud'); W.quota = (k, v) => k.startsWith(OWN) || (k === SHARED && v.length > 8); await write(A, words); await refused(A, words, 'rose\nbud'); await shut(A, B); box(await open(), 'rose\nbud');
});
for (const bot of ['ada', 'bo']) test(`O18 B is at ${bot} when the message is taken: the next tab has A's words`, async () => {
  const { A, B } = await left('rose'); noMessages(); await write(B, 'oak'); await refused(B, 'oak', 'rose');
  await inFlight(B, async () => { if (bot !== 'ada') await B.show(bot); assert.equal(B.m.bot, bot); });
  assert.deepEqual(server.ran.map((x) => x.content), ['oak']); box(B, ''); assert.equal(B.says(), undefined);
  assert.deepEqual([W.disk[SHARED], name()?.id, rows(), B.o.sentToo('ada', '', null)], ['rose', A.m.box.id, [], null]);
  await shut(B); const C = await open(); box(C, 'rose'); assert.equal(C.m.box.id, A.m.box.id);
});
test('O18b B switches bots and the refused message fits in its own row after all', async () => {
  const { A, B } = await left('rose'); noMessages(); await write(B, 'oak');
  await inFlight(B, async () => { await B.show('bo'); roomy(); }, 'refuse');
  assert.deepEqual([B.m.bot, server.ran, W.disk[SHARED], name()?.id], ['bo', [], 'rose', A.m.box.id]);
  assert.deepEqual(B.o.messages('ada').map((m) => [m.state, m.text]), [['back', 'oak']]);
  await shut(B); const C = await open(); assert.deepEqual(lines(C), ['oak', 'rose']); assert.match(C.says() ?? '', /not sent/);
});
test('O18 the same, and the message is refused: it is in B\'s box again, B is told, and the next tab has A\'s words', async () => {
  const { B } = await left('rose'); noMessages(); await write(B, 'oak'); const id = B.m.box.id; await B.send('refuse'); await quiet();
  assert.deepEqual(server.asked.map((x) => x.by.id), [id]); assert.match(B.says() ?? '', /not sent/); assert.doesNotMatch(B.says(), RISK);
  await refused(B, 'oak', 'rose'); await shut(B); box(await open(), 'rose');
});
test('O21 A is loaded again, and B writes before it is back: A has its own words, and B is told', async () => {
  const { A, B } = await left('rose'); await write(B, 'oak'); await refused(B, 'oak', 'rose'); box(await open(A.ses), 'rose');
});
test('O25 A is closed, B opens with its words and stays open, C writes: C\'s are kept, and B says that its own are not', async () => {
  const { B: C } = await left('rose'), B = await open(); box(B, 'rose'); await write(C, 'oak'); assert.deepEqual([await says(B), await says(C)], [true, false]); await shut(B, C); box(await open(), 'oak');
});
test('O26 A is closed, B is told and writes on: it is said at each letter, and no more once there is room; then the next tab has both', async () => {
  const { B } = await left('rose'); for (const words of ['o', 'oa', 'oak']) await write(B, words), await refused(B, words, 'rose'); roomy(); await write(B, 'oak leaf'); assert.deepEqual([await says(B), W.disk[SHARED]], [false, 'rose']); await shut(B); assert.deepEqual(lines(await open()), ['oak leaf', 'rose']);
});
test('O28 A is closed, B is told, C opens with A\'s words and empties them, and B writes on: it has the place now, and A\'s words do not come back', async () => {
  const { B } = await left('rose'); await write(B, 'oak'); const C = await open(); box(C, 'rose'); await write(C, ''); await write(B, 'oak leaf'); assert.deepEqual([await says(B), W.disk[SHARED]], [false, 'oak leaf']); await shut(B, C); box(await open(), 'oak leaf');
});
