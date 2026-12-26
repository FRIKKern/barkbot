// The third of three files (line-handed-on.test.mjs says what is asked): what a page still has on its way stays in its own row while its bot is opened again, and a
// file stands once.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, sleep, tick, reset, close } from './lib/tabs.mjs';
import { LONG, MAY, NOROOM, NOT, ONE, STORES, away, later, onItsWay, open, quiet, shut, works, write } from './lib/line-handed-on.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));

// The message's words stay in this page's own row while its bot is opened again.
for (const how of Object.keys(NOROOM)) for (const files of [[], [ONE]]) for (const words of ['see this', LONG]) for (const locks of [undefined, true, 'refused']) test(`the storage ${how}; ${words === LONG ? 'long' : 'short'} words ${files.length ? 'and a file' : 'alone'}; ${locks ? (locks === true ? 'no locks' : 'locks refused') : 'locks'}: left and shown again, and a second tab writes: the words are in the next tab if it had no answer, and not if it was taken`, async () => {
  const real = Date.now;
  try { for (const end of ['closed', 'killed', 'ok', '500', 'refuse']) for (const typed of [true, false]) for (const times of [1, 2]) {
    Date.now = real; const { A, B, answer } = await onItsWay(how, { files, words, locks }), shut = !['ok', '500', 'refuse'].includes(end); for (let i = 0; i < times; i++) await away(A); assert.equal(A.m.box.text, '', 'as before: it is on its way'); if (typed) await write(B, 'typed in B');
    if (!shut) { await answer(end); assert.equal(A.m.box.text, end === 'ok' ? '' : words); } works(); close(A, end === 'killed'); close(B, end === 'killed'); if (locks) Date.now = () => real() + 120_000;
    const t = await open(); await quiet(); const at = `${end}, ${typed}, ${times}`; const n = t.m.box.text.split(words).length - 1, both = locks && end === 'closed'; // without locks its page gives the message a row as it goes, if there is room again: both stay
    assert.ok(both ? n === 1 || n === 2 : n === (end === 'ok' ? 0 : 1), `${at}: ${n}`); if (typed) assert.ok(t.m.box.text.includes('typed in B'), at); if (end !== 'ok') assert.match(t.says() ?? '', end === 'refuse' ? NOT : MAY, at); else assert.equal(t.says(), undefined, at);
  } } finally { Date.now = real; }
});
test('it is taken in any moment while its bot is being opened: it does not come back in the next tab', async () => {
  for (const how of Object.keys(NOROOM)) for (let n = 0; n < 40; n += 2) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); const p = A.show('ada'); for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); await answer('ok'); await p; await quiet(); await write(B, 'typed in B'); assert.equal(A.m.box.text, '', `${n}`); works(); const rows = () => Object.entries(W.disk).map(([k, v]) => `${k}: ${v.slice(0, 300)}`), before = rows(); await shut(A, B); const left = rows();
    // Red once, on a rented machine, 26 December 2026: which moment, and what the browser had, is said.
    try { await later('typed in B', []); } catch (e) { e.message = `${how}, moment ${n}: ${e.message}\n  before the tabs closed:\n  ${before.join('\n  ')}\n  after:\n  ${left.join('\n  ')}`; throw e; }
  }
});

// A file once. The tab goes when the store has the file that was picked again, and if it has not in 500 looks the test is red: before that it is not kept, and the next tab says so (many-tabs.test.mjs, `unsaid`).
const stored = (id) => [...(W.dbs['barkbot-waiting']?.all ?? [])].some(([key, x]) => key === 'ada' && x?.files?.some((f) => f.id === id));
for (const store of Object.keys(STORES)) test(`the store ${store} as tab 1 sends, and it writes on in tab 3's draft with the same file: the file stands once`, async () => {
  for (const end of ['closed', 'killed', 'ok']) for (const more of store === 'refuses' ? [[]] : [[], [{ ...ONE, id: 'again' }]]) { // one it refuses is nowhere
    reset(); const one = await open(); await write(one, 'w4.', [ONE]); const three = await open(); await write(three, 'w4. w5.'); W.idbMode = (what, t, name) => (what === 'readwrite' && t.n === one.n && name === 'barkbot-waiting' ? (store === 'refuses' ? 'fail' : store === 'works' ? 'ok' : { late: 100 }) : 'ok');
    let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = one.send(); await sleep(10); await one.show('bo'); await one.show('ada'); assert.equal(one.m.box.text, 'w4. w5.', 'control: it shows tab 3\'s'); one.write('w4. w5. w6.', [...one.m.box.files, ...more]); await sleep(10);
    for (const f of more) { for (let i = 0; i < 500 && !stored(f.id); i++) await sleep(2); assert.ok(stored(f.id), `control: ${f.id} is in the store as the tab goes`); }
    if (end === 'ok') { for (let i = 0; i < 500 && !answer; i++) await sleep(2); answer(end); await p; await quiet(); } close(one, end === 'killed'); close(three, end === 'killed'); await tick(); works(); await quiet();
    const t = await open(); await quiet(); const has = t.m.box.files.map((f) => f.id); assert.ok(t.m.box.text.includes('w4. w5. w6.'), end); assert.equal(has.length, new Set(has).size, `${end}: ${has}`); if (end !== 'ok') assert.ok(has.includes('one.txt'), end); for (const f of more) assert.ok(has.includes(f.id), end);
  }
});
