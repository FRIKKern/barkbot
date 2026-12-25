// A tab that opens leaves alone what another tab has (app/src/chat/outbox.ts `left`): a message that was taken is let go of by its own tab, while that is
// open or on its way back; and in a browser without locks, where a tab that is only quiet looks closed, nothing is said to be lost of a message of which
// nothing is here, and it is not taken over. In doubt it stays, with its line.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000), real = Date.now; after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' });
const LOST = 'Not kept, so add again: note.txt.', NOT = 'This message was not sent (runtime unavailable). Send it again when the computer is reachable.';
const LOCKS = { 'with locks': false, 'without locks': true, 'with locks refused': 'refused' };
const fresh = (nolocks) => { Date.now = real; reset(); W.nolocks = nolocks; }, late = (ms) => { Date.now = () => real() + ms; };
const open = async (ses, bot = 'ada') => { const t = await writer(bot, false, ses); await tick(); return t; };
const sees = (t, words, files, line, why) => assert.deepEqual([t.m.box.text, t.m.box.files.map((f) => f.id), t.says()], [words, files, line], why);
const until = async (is, what) => { for (let i = 0; i < 2000 && !is(); i++) await sleep(2); assert.ok(is(), what); };
const row = () => Object.keys(W.disk).some((k) => k.startsWith('barkbot.out.ada.'));
const took = () => Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && v.includes('"ok":1'));
/** The store of files as said, and that of the notes slow: a message is taken a while before its tab is done with it. */
const files = (how) => { W.idbMode = (what, _t, name) => (what !== 'readwrite' ? 'ok' : name !== 'barkbot-waiting' ? { late: 1500 } : how === 'slow' ? { late: 600 } : how === 'refuses' ? 'fail' : 'ok'); };

/** Tab A's message with a file is taken, and A is not done with it. */
const taken = async (nolocks, how, words, typed) => {
  fresh(nolocks); const B = await open(new Map(), 'bo'), A = await open(); A.write(words, [FILE()]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length, 'in the store'); await sleep(10);
  files(how); const sent = A.send('ok'); if (typed) { await tick(3); A.write(typed); } await until(took, 'taken'); assert.ok(row(), 'its tab is not done with it'); return { A, B, sent };
};
for (const [locks, nolocks] of Object.entries(LOCKS)) for (const how of ['works', 'refuses', 'slow']) {
  test(`a taken message of a tab that is loaded again in the same moment as another: the other leaves it, and it comes back in none; ${locks}, a store that ${how}`, async () => {
    for (const [words, typed] of [['', ''], ['see this', ''], ['see this', 'and this']]) {
      const { A, B } = await taken(nolocks, how, words, typed); close(A); close(B); await tick();
      const B2 = await open(B.ses); assert.ok(row(), 'the other tab leaves it'); sees(B2, typed, [], undefined, 'the other tab: what is typed there is shown here too, as any draft');
      const A2 = await open(A.ses); sees(A2, typed, [], undefined, 'its own tab'); assert.ok(!row(), 'its own tab lets go of it');
      W.idbMode = () => 'ok'; close(A2); close(B2); await tick(); sees(await open(A2.ses), typed, [], undefined, 'loaded once more'); assert.equal(server.ran.length, 1);
    }
  });
  test(`a taken message whose tab is open and not done with it: another tab leaves it, and shows nothing; ${locks}, a store that ${how}`, async () => {
    const { A, B, sent } = await taken(nolocks, how, 'see this'); await B.show('ada'); assert.ok(row(), 'left'); sees(B, '', [], undefined);
    await sent; await sleep(5); assert.ok(!row(), 'its own tab lets go of it'); sees(A, '', [], undefined); close(A); close(B); W.idbMode = () => 'ok'; await tick(); sees(await open(), '', [], undefined); assert.equal(server.ran.length, 1);
  });
}
for (const [locks, nolocks] of Object.entries(LOCKS)) test(`a taken message whose tab was closed, and does not come back: the next tab lets go of it; ${locks}`, async () => {
  const { A, B: other } = await taken(nolocks, 'refuses', 'see this'); close(other); close(A); await tick(); const B = await open(); assert.ok(!row(), 'let go of'); sees(B, '', [], undefined); close(B); W.idbMode = () => 'ok'; await tick(); sees(await open(), '', [], undefined);
});

/** A file alone that the store refused was sent from tab A and refused: it stands in A's box, and only there. Two minutes go. */
const quiet = async (nolocks, words = '') => {
  fresh(nolocks); W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); const A = await open(); A.write(words, [FILE()]); await sleep(5); await A.send('refuse'); await tick(); sees(A, words, ['f'], NOT); assert.ok(row());
  W.idbMode = () => 'ok'; late(120_000); return A;
};
for (const [locks, nolocks] of Object.entries(LOCKS)) {
  test(`a file in a tab that is open and quiet: no other tab says that it is lost, or lets go of its message, one after the other; closed, the next one says it, once; ${locks}`, async () => {
    const A = await quiet(nolocks), B = await open(); sees(B, '', [], undefined, 'the second tab'); assert.ok(row(), 'the message stays');
    const C = await open(); sees(C, '', [], undefined, 'the third'); close(B); await tick(); const D = await open(); sees(D, '', [], undefined, 'after the second was closed'); assert.ok(row(), 'and stays'); sees(A, '', ['f'], NOT);
    close(C); close(D); close(A); await tick(); const E = await open(); sees(E, '', [], `${NOT} ${LOST}`); close(E); await tick(); sees(await open(), '', [], undefined);
  });
  test(`the same, and words are typed and sent in the other tab: the message stays, and is sent once from its own; ${locks}`, async () => {
    const A = await quiet(nolocks), B = await open(); B.write('typed here'); await sleep(10); await tick(); assert.ok(row(), 'beside words typed there'); sees(B, 'typed here', [], undefined);
    await B.send('ok'); await sleep(5); assert.ok(row(), 'after those were sent'); await A.send('ok'); await sleep(5); assert.ok(!row()); assert.deepEqual(server.ran.map((x) => x.content), ['typed here', '']); sees(A, '', [], undefined); sees(B, '', [], undefined);
  });
}
for (const nolocks of [true, 'refused']) {
  test(`its tab said nothing as it went: a day later the line is said, once; ${nolocks === true ? 'without locks' : 'with locks refused'}`, async () => {
    const A = await quiet(nolocks); close(A, true); await tick(); sees(await open(), '', [], undefined, 'it may only be quiet'); assert.ok(row(), 'it stays');
    late(25 * 3600_000); const B = await open(); sees(B, '', [], `${NOT} ${LOST}`); close(B); await tick(); sees(await open(), '', [], undefined);
  });
  test(`words beside such a file come to the other tab as before, with the file named: they would else go on without it; ${nolocks === true ? 'without locks' : 'with locks refused'}`, async () => {
    const A = await quiet(nolocks, 'see this'), B = await open(); assert.deepEqual([B.m.box.text, B.m.box.files], ['see this', []]); assert.ok(B.says()?.includes(LOST)); sees(A, 'see this', ['f'], NOT);
  });
}
for (const [locks, nolocks] of Object.entries(LOCKS)) test(`its own tab comes back to the bot before it is done with a taken message: it lets go of it there, as before; ${locks}`, async () => {
  const { A, sent } = await taken(nolocks, 'refuses', 'see this'); await A.show('bo'); await A.show('ada'); assert.ok(!row(), 'let go of'); sees(A, '', [], undefined); await sent; sees(A, '', [], undefined); assert.equal(server.ran.length, 1);
});
for (const nolocks of [true, 'refused']) test(`a file that the store has, in a tab that is only quiet, comes to the other tab as before; ${nolocks === true ? 'without locks' : 'with locks refused'}`, async () => {
  fresh(nolocks); const A = await open(); A.write('', [FILE()]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length, 'in the store'); await sleep(5); await A.send('refuse'); await tick(); late(120_000); sees(await open(), '', ['f'], NOT); sees(A, '', ['f'], NOT);
});
