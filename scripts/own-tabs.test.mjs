// Several tabs, each with a draft of its own for the same bot, loaded again: each has its own back, once, and nothing else (app/src/chat/this-tab.ts).
// What a tab that was closed for good had comes up in the next tab opened, once. On lib/tabs.mjs's `writer`: the real modules, and for each tab the
// storage a browser keeps for that tab alone.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { OLD, W, server, tab, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const ONE = 'one in here', TWO = 'two over there', THREE = 'three as well';
const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' });
const real = Date.now, page = performance.now.bind(performance); let off = 0;
/** The time that goes, by a clock of its own: nothing here sleeps for it. `set`: someone sets the clock of the computer, and no time goes. */
const later = (ms) => { off += ms; Date.now = () => real() + off; performance.now = () => page() + off; };
const set = (ms) => { Date.now = () => real() + off + ms; };
afterEach(() => { Date.now = real; performance.now = page; off = 0; reset(); });
const open = async (bot, ses, old = false) => { const t = await writer(bot, old, ses); await tick(); return t; };
/** The same tab, loaded again. */
const load = (t, old) => open(t.m.bot, t.ses, old);
const again = async (t, killed) => { close(t, killed); return load(t); };
const write = async (t, words, files) => { t.write(words, files); await sleep(3); };
const shut = async (...tabs) => { for (const t of tabs) close(t); await tick(); };
const settled = () => sleep(30);
const box = (t) => [t.m.box.text, t.m.box.files.map((f) => f.name).join(), t.says()];
const has = (words, files = '', line) => [words, files, line];
/** The words of each that stand in a tab opened when all are closed: each once. */
const once = async (all, ...words) => { await settled(); await shut(...all); const t = await open(), text = t.m.box.text; for (const w of words) assert.equal(text.split(w).length - 1, 1, `${w}: once in ${JSON.stringify(text)}`); return t; };

// How the tabs are loaded again: `at`, the order their pages go in, and whether each is back before the next one goes.
const ORDERS = {
  'one by one': async (tabs, at) => { const out = [...tabs]; for (const i of at) out[i] = await again(tabs[i]); return out; },
  'all gone, then back one by one': async (tabs, at) => { const out = [...tabs]; for (const i of at) close(tabs[i]); for (const i of at) out[i] = await load(tabs[i]); return out; },
  'at the same moment': async (tabs, at) => { const out = [...tabs]; for (const i of at) close(tabs[i]); await Promise.all(at.map(async (i) => { out[i] = await load(tabs[i]); })); return out; },
  'the next goes while the one before comes back': async (tabs, at) => { const out = [...tabs]; await Promise.all(at.map(async (i, n) => { await sleep(n); out[i] = await again(tabs[i]); })); return out; },
  'killed, all of them, and brought back': async (tabs, at) => { const out = [...tabs]; for (const i of at) close(tabs[i], true); await tick(); for (const i of at) out[i] = await load(tabs[i]); return out; },
};
for (const [how, go] of Object.entries(ORDERS)) for (const at of [[0, 1], [1, 0]]) test(`two tabs, ${how}, ${at[0] ? 'the second' : 'the first'} first: each its own, with a file and without`, async () => {
  for (const files of [[], ['a.txt'], ['a.txt', 'b.txt']]) for (const last of [0, 1]) {
    reset();
    const A = await open(), B = await open(), of = (i) => (files[i] ? [FILE(files[i])] : []);
    if (last) await write(A, ONE, of(0)), await write(B, TWO, of(1)); else await write(B, TWO, of(1)), await write(A, ONE, of(0));
    await settled();
    const said = `files ${files}, ${last ? 'B' : 'A'} wrote last`;
    let tabs = [A, B];
    for (const time of ['once', 'and once more']) { tabs = await go(tabs, at); await settled(); assert.deepEqual(tabs.map(box), [has(ONE, files[0]), has(TWO, files[1])], `${said}, ${time}`); }
    const t = await once(tabs, ONE, TWO); assert.deepEqual(t.m.box.files.map((f) => f.name).sort(), files, said);
  }
});
for (const [how, go] of Object.entries(ORDERS)) test(`three tabs, ${how}: each its own`, async () => {
  for (const at of [[0, 1, 2], [2, 1, 0], [1, 2, 0]]) {
    reset(); const tabs = [await open(), await open(), await open()];
    for (const [i, w] of [ONE, TWO, THREE].entries()) await write(tabs[i], w, i === 1 ? [FILE('b.txt')] : []);
    await settled(); const back = await go(tabs, at); await settled();
    assert.deepEqual(back.map(box), [has(ONE), has(TWO, 'b.txt'), has(THREE)], `${at}`); await once(back, ONE, TWO, THREE);
  }
});
for (const [how, go] of Object.entries(ORDERS)) test(`one tab empty, ${how}: it stays empty, and the other has its own`, async () => {
  for (const at of [[0, 1], [1, 0]]) for (const was of ['never written in', 'emptied', 'sent']) {
    reset(); const A = await open(), B = await open();
    if (was !== 'never written in') await write(B, 'gone by now'), was === 'sent' ? await B.send('ok') : await write(B, '', []);
    await write(A, ONE); await settled();
    const back = await go([A, B], at); await settled(); assert.deepEqual(back.map(box), [has(ONE), has('')], `${at}, ${was}`); await once(back, ONE);
  }
});
for (const [how, go] of Object.entries(ORDERS)) test(`two bots, ${how}: each tab its own, of each bot`, async () => {
  for (const at of [[0, 1], [1, 0]]) {
    reset(); const A = await open(), B = await open(); await write(A, ONE); await write(B, TWO);
    await A.show('bo'); await write(A, `${ONE} for bo`); await B.show('bo'); await write(B, `${TWO} for bo`); await settled();
    const back = await go([A, B], at); await settled(); assert.deepEqual(back.map(box), [has(`${ONE} for bo`), has(`${TWO} for bo`)], `${at}: bo`);
    for (const t of back) await t.show('ada'); await settled(); assert.deepEqual(back.map(box), [has(ONE), has(TWO)], `${at}: ada`);
    await once(back, ONE, TWO);
  }
});
const LAST = async (words, files = '') => { const t = await open(); assert.deepEqual(box(t), has(words, files)); return t; };
for (const killed of [false, true]) test(`a tab ${killed ? 'killed' : 'closed'} for good: its words come up in the next tab opened, once, also if another was loaded again in between`, async () => {
  for (const between of [false, true]) for (const file of [false, true]) {
    reset(); let A = await open(); const B = await open(); await write(A, ONE); await write(B, TWO, file ? [FILE('b.txt')] : []); await settled();
    close(B, killed); if (between) { A = await again(A); assert.deepEqual(box(A), has(ONE)); await settled(); }
    const C = await open(); assert.deepEqual(box(C), has(TWO, file ? 'b.txt' : '')); await settled();
    assert.deepEqual([box(A = await again(A)), box(await again(C))], [has(ONE), has(TWO, file ? 'b.txt' : '')]);
  }
});
test('a tab closed for good and no new one: its words come up in the one that is left, when its bot is opened after 30 seconds, or it is loaded again then', async () => {
  for (const how of ['opened', 'loaded']) {
    reset(); let A = await open(); const B = await open(); await write(A, ONE); await write(B, TWO); await settled(); close(B);
    A = await again(A); assert.deepEqual(box(A), has(ONE)); await A.show('bo'); await A.show('ada'); await settled(); assert.deepEqual(box(A), has(ONE), 'at once');
    later(29_000); await A.show('bo'); await A.show('ada'); await settled(); assert.deepEqual(box(A), has(ONE), '29 seconds'); later(1_100);
    if (how === 'opened') await A.show('bo'), await A.show('ada'); else A = await again(A);
    await settled(); assert.deepEqual(box(A).slice(0, 2), [`${ONE}\n${TWO}`, ''], how); await once([A], ONE, TWO);
  }
});
test('a tab closed after the other was loaded again: its words come when the bot is opened there, at once, as before', async () => {
  let A = await open(); const B = await open(); await write(A, ONE); await write(B, TWO); await settled(); A = await again(A); await settled(); close(B); assert.deepEqual(box(A), has(ONE));
  await A.show('bo'); await A.show('ada'); await settled(); assert.equal(A.m.box.text, `${ONE}\n${TWO}`); assert.match(A.says(), /written in another tab/); A = await again(A); assert.equal(A.m.box.text, `${ONE}\n${TWO}`);
});
test('the clock of the computer is set back or forward: what a closed tab left is shown then, never kept back for longer', async () => {
  for (const ms of [-3600_000, -60_000, 40_000, 3600_000]) for (const how of ['opened', 'loaded']) {
    reset(); let A = await open(); const B = await open(); await write(A, ONE); await write(B, TWO); await settled(); close(B); A = await again(A); assert.deepEqual(box(A), has(ONE));
    set(ms); if (how === 'opened') await A.show('bo'), await A.show('ada'); else A = await again(A);
    await settled(); assert.ok(A.m.box.text.includes(TWO), `${ms}, ${how}`); await once([A], ONE, TWO); Date.now = real;
  }
  // Set back by less than has gone: no page keeps them back for more than 30 seconds of its own time.
  reset(); let A = await open(); const B = await open(); await write(A, ONE); await write(B, TWO); await settled(); close(B); A = await again(A);
  later(31_000); set(-25_000); await A.show('bo'); await A.show('ada'); await settled(); assert.ok(A.m.box.text.includes(TWO));
});
test('an empty tab, and what waits is the only draft there is: the box is empty, and it comes when the bot is opened after 30 seconds, or in a new tab', async () => {
  for (const how of ['new', 'opened', 'loaded']) {
    reset(); const B = await open(); let A = await open(); await write(B, TWO); await settled(); close(B); A = await again(A); assert.deepEqual(box(A), has('')); later(30_100);
    if (how === 'opened') await A.show('bo'), await A.show('ada'); else if (how === 'loaded') A = await again(A); else A = await open();
    await settled(); assert.deepEqual(box(A), has(TWO), how);
  }
});
test('a tab not loaded again takes what a closed one left as it always did: when its bot is opened', async () => {
  const A = await open(), B = await open(); await write(A, ONE); await write(B, TWO); await shut(B); await A.show('bo'); await A.show('ada'); await settled();
  assert.equal(A.m.box.text, `${ONE}\n${TWO}`);
});
test('one tab comes back long after the other: its draft waits for it', async () => {
  let A = await open(), B = await open(); await write(A, ONE); await write(B, TWO); await settled(); close(A, true); close(B, true);
  A = await load(A); later(600_000); B = await load(B); await settled(); assert.deepEqual([box(A), box(B)], [has(ONE), has(TWO)]);
});
test('a bot not opened yet since its tab was loaded again: its draft there is that tab\'s, however long, till the tab is closed', async () => {
  let A = await open(), B = await open(); await write(B, TWO); await B.show('bo'); await write(B, 'for bo'); await write(A, ONE); await settled();
  B = await again(B); A = await again(A); later(31_000);
  await A.show('bo'); await A.show('ada'); await settled(); assert.deepEqual(box(A), has(ONE));
  B = await again(B); await B.show('ada'); await settled(); assert.deepEqual(box(B), has(TWO), 'loaded twice before it is opened');
  reset(); A = await open(); B = await open(); await write(B, TWO); await B.show('bo'); await write(A, ONE); await settled();
  B = await again(B); await shut(B); await A.show('bo'); await A.show('ada'); await settled(); assert.equal(A.m.box.text, `${TWO}\n${ONE}`, 'closed before');
});
test('loaded again before the box is there, and once more: still its own', async () => {
  let A = await open(), B = await open(); await write(A, ONE); await write(B, TWO); await settled(); close(A); close(B);
  for (let i = 0; i < 2; i++) { const half = await tab('s', { ls: W.disk }, false, A.ses); half.o.thisPage(); close(half); }
  A = await load(A); B = await load(B); await settled(); assert.deepEqual([box(A), box(B)], [has(ONE), has(TWO)]);
});
test('an empty box, loaded again, stays empty only till its person goes to another bot and back: then it shows the draft of the other open tab, as before', async () => {
  let A = await open(); const B = await open(); await write(B, TWO); A = await again(A); assert.deepEqual(box(A), has('')); await A.show('bo'); await A.show('ada'); assert.deepEqual(box(A), has(TWO));
});
test('one tab with a draft for two bots, loaded again: what it still holds for the other bot does not count as another tab, and its message goes', async () => {
  let A = await open(); await write(A, ONE); await A.show('bo'); await write(A, TWO); await A.show('ada'); await settled(); A = await again(A); assert.deepEqual(box(A), has(ONE));
  W.idbMode = (_what, _tab, name) => (name === 'barkbot-tries' ? 'fail' : 'ok'); await A.send('ok'); await settled(); assert.equal(server.ran.length, 1); assert.deepEqual(box(A), has(''));
});
test('found and not drawn, and the tab is loaded again: it is still its own', async () => {
  let A = await open(), B = await open(); await write(A, ONE); await write(B, TWO); await settled(); close(A); close(B);
  A = await open('bo', A.ses); await A.show('ada', false); await A.show('bo'); await A.show('ada', false); await settled();
  A = await again(A); B = await load(B); await settled(); assert.deepEqual([box(A), box(B)], [has(ONE), has(TWO)]);
});
test('found and not drawn, and something typed there first: loaded again, both are its own', async () => {
  let A = await open(); await write(A, ONE); await settled(); close(A); A = await open('bo', A.ses); await A.show('ada', false); await write(A, TWO); await settled();
  A = await again(A); assert.ok([ONE, TWO].every((w) => A.m.box.text.includes(w)), A.m.box.text); await once([A], ONE, TWO);
});
test('little room, and a draft of a closed tab is written on in one that was loaded again: what is written is not lost', async () => {
  for (let room = 0; room < 2000; room += 100) {
    reset(); const long = `${TWO} ${'and so on '.repeat(60)}`.trim(); let A = await open('bo'); const B = await open(); await write(B, long); await settled(); close(B); close(A);
    const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0), max = used(A) + room;
    W.quota = (k, v, t) => used(t) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max;
    A = await load(A); await A.show('ada'); await write(A, `${long} more`); await A.show('bo'); await write(A, ONE); await settled(); await shut(A);
    if (room >= 300) { const t = await open(); assert.ok(t.m.box.text.includes('more'), `room ${room}`); await t.show('bo'); assert.ok(t.m.box.text.includes(ONE), `room ${room}: bo`); }
  }
});
for (const files of [false, true]) test(`a tab made from another (it begins with a copy of what that has for itself)${files ? ', with a file' : ''}: nothing lost, nothing twice, whatever is loaded again`, async () => {
  const of = files ? [FILE('a.txt')] : [], its = files ? 'a.txt' : '';
  let A = await open(); await write(A, ONE, of); await settled();
  let D = await open('ada', new Map(A.ses)); assert.deepEqual(box(D), has(ONE, its), 'it shows the draft of the other, as any new tab');
  await write(D, TWO, []); await settled();
  for (const go of Object.values(ORDERS)) for (const at of [[0, 1], [1, 0]]) { [A, D] = await go([A, D], at); await settled(); assert.deepEqual([box(A), box(D)], [has(ONE, its), has(TWO)]); }
  await once([A, D], ONE, TWO);
  // Not written in, and both loaded again; and made just as the first was going.
  for (const at of [[0, 1], [1, 0]]) for (const went of [false, true]) {
    reset(); A = await open(); await write(A, ONE, of); await settled(); if (went) close(A);
    D = await open('ada', new Map(A.ses)); if (went) A = await load(A);
    [A, D] = await ORDERS['at the same moment']([A, D], at); await settled(); for (const t of [A, D]) assert.ok(['', ONE].includes(t.m.box.text));
    assert.ok([A, D].some((t) => t.m.box.text === ONE)); await (A.m.box.text ? A : D).send('ok'); await settled();
    await shut(A, D); assert.equal(server.ran.length, 1); await LAST('');
  }
});
for (const file of [false, true]) test(`a message that did not go stands in the box of its own tab again${file ? ', with its file' : ''}`, async () => {
  for (const nolocks of [false, true]) for (const [how, go] of Object.entries(ORDERS)) for (const at of [[0, 1], [1, 0]]) {
    if (nolocks && how.startsWith('killed')) continue;
    reset(); W.nolocks = nolocks; const A = await open(), B = await open(); await write(A, ONE); await write(B, TWO, file ? [FILE('b.txt')] : []); await B.send('refuse'); await settled();
    const line = B.says(); assert.ok(line); const back = await go([A, B], at); await settled();
    assert.deepEqual(back.map(box), [has(ONE), has(TWO, file ? 'b.txt' : '', line)], `${nolocks ? 'no locks, ' : ''}${how}, ${at}`); await once(back, ONE, TWO);
  }
});
test('a message on its way as its tab was loaded again comes back there, with its line, and not in the other', async () => {
  for (const at of [[0, 1], [1, 0]]) {
    reset(); server.ms = 200; let A = await open(), B = await open(); await write(A, ONE); await write(B, TWO); void B.send('ok'); while (!server.asked.length) await sleep(5);
    [A, B] = await ORDERS['all gone, then back one by one']([A, B], at); await settled(); assert.deepEqual(box(A), has(ONE)); assert.equal(B.m.box.text, TWO); assert.match(B.says(), /may have been sent/);
  }
});
for (const [how, go] of Object.entries(ORDERS).filter(([how]) => !how.startsWith('killed'))) test(`no locks, ${how}: each its own`, async () => {
  for (const at of [[0, 1], [1, 0]]) { reset(); W.nolocks = true; const tabs = [await open(), await open()]; await write(tabs[0], ONE); await write(tabs[1], TWO); await settled(); const back = await go(tabs, at); await settled(); assert.deepEqual(back.map(box), [has(ONE), has(TWO)], `${at}`); await once(back, ONE, TWO); }
});
test('the browser refuses what a tab has for itself: as it was before, both in each, and nothing lost', async () => {
  let A = await open(), B = await open(); W.noSes = true; await write(A, ONE); await write(B, TWO); close(A); close(B); A = await load(A); B = await load(B); await settled();
  for (const w of [ONE, TWO]) assert.ok(A.m.box.text.includes(w)); await once([A, B], ONE, TWO);
  for (const bad of ['', '{', '[]', '{"page":3}', '{"page":"x","pages":4,"went":true}', 'null']) { reset(); A = await open(); await write(A, ONE); close(A); A = await open('ada', new Map([['barkbot.tab', bad]])); assert.deepEqual(box(A), has(ONE), bad); }
});
test('storage with little room, or that refuses every write, as they are loaded again: as before, both in one box, and with room to spare each has its own; no words are lost but where every write is refused, as before', async () => {
  for (const room of [-1, 0, 40, 200, 1000, 9000, 11_000, 50_000]) for (const at of [[0, 1], [1, 0]]) {
    reset(); const A = await open(), B = await open(); await write(A, ONE); await write(B, TWO); await settled();
    const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0), max = used(A) + room;
    W.quota = (k, v, t) => room < 0 || used(t) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max;
    const back = await ORDERS['all gone, then back one by one']([A, B], at); await settled(); const its = back.map((t) => t.m.box.text);
    if (room > 10_500) assert.deepEqual(its, [ONE, TWO], `room ${room}, ${at}`); else for (const w of [ONE, TWO]) assert.ok(its.some((text) => text.includes(w)), `room ${room}, ${at}: ${its}`);
    if (room < 0) continue; // it refuses every write: a row that is taken out can't be written again, and one of the two is lost when all are closed, as before
    await shut(...back); const t = await open(); for (const w of [ONE, TWO]) assert.ok(t.m.box.text.includes(w), `room ${room}, ${at}: ${w} in ${t.m.box.text}`);
  }
});
// With OLD=<app/src/chat of the version before>: a tab that has it, and one that has not.
if (OLD) test('a tab of the version before, open beside this one or loaded again into it: nothing lost, nothing twice when all are closed', async () => {
  for (const to of [false, true]) for (const at of [[0, 1], [1, 0]]) {
    reset(); const A = await open(), B = await open('ada', undefined, true); await write(A, ONE); await write(B, TWO, [FILE('b.txt')]); await settled();
    const back = [A, B]; for (const i of at) close(back[i]); for (const i of at) back[i] = await load(back[i], i === 1 && to); await settled();
    for (const w of [ONE, TWO]) assert.ok(back.some((t) => t.m.box.text.includes(w)), `${at} ${to}`); const t = await once(back, ONE, TWO); assert.equal(t.m.box.files.length, 1);
  }
});
