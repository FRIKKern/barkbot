// A browser that is full: a tab that finds no room for the id of its own draft leaves the words another tab, or a closed one, has kept in the draft all tabs share.
// The real page over the real modules (lib/viewer-page.mjs), and the modules alone where a file is in it (lib/tabs.mjs). Made orders of the same: others-kept-orders.test.mjs.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {W, close, reset, server, sleep, writer} from './lib/tabs.mjs';
import {LONG, full, roomy, times} from './lib/kept-orders.mjs';
import {person} from './lib/viewer-page.mjs';

const HERS = 'see you', SHARED = 'barkbot.draft.ada', ID = 'barkbot.draftid.ada';
const it = (name, f) => test(name, async () => { reset(); try { await f(); } finally { roomy(); W.idbMode = () => 'ok'; } });
const size = (part) => Object.entries(W.disk).filter(([k]) => k.startsWith(part)).reduce((n, [k, v]) => n + k.length + v.length, 0);
/** How much the browser needs for a tab's own words, and for the id of the draft all tabs share. */
async function needs(text) {
  const me = await person(); await me.type(text);
  const its = {own: size('barkbot.own.ada.'), id: size(ID)}; reset(); return its;
}
/** One tab has the last room there is for its own words, and none for their id. Another's few words find room only in the draft all tabs share, with no id. */
async function two(text = LONG) {
  const {own} = await needs(text), a = await person(), b = await person();
  full(own + 45); await a.type(text); await b.type(HERS); await sleep(3); await a.rest();
  assert.equal(W.disk[SHARED], HERS); assert.equal(W.disk[ID], undefined); assert.equal(size('barkbot.own.ada.') > 0, true);
  assert.equal(b.box.line, null, 'they are kept: nothing is said'); assert.equal(a.box.line, null);
  return [a, b];
}
const lines = (me) => me.box.text.split('\n').filter(Boolean).sort();
/** What a new tab has, with room, when the others are closed. */
const next = async (...open) => { for (const x of open) x.gone(); roomy(); const me = await person(); await me.rest(); return me; };

it('the other tab is closed, and one letter more is written here: its words come in the next tab, with these', async () => {
  const [a, b] = await two(); b.gone(); await a.rest();
  await a.type(`${LONG} x`); assert.equal(W.disk[SHARED], HERS); assert.equal(a.box.line, null);
  assert.deepEqual(lines(await next(a)), [`${LONG} x`, HERS].sort());
});
it('the other tab is open: its words are kept still, so it says nothing, and has them when it is loaded again', async () => {
  let [a, b] = await two();
  await a.type(`${LONG} x`); await sleep(5); await b.rest();
  assert.equal(b.box.text, HERS); assert.equal(b.box.line, null);
  b = await b.again(); assert.equal(b.box.text, HERS); assert.equal(times(b.box.line), 0);
});
it('emptied here: the other\'s words stay, and these do not come back', async () => {
  const [a, b] = await two(); b.gone(); await a.rest();
  await a.type(''); assert.deepEqual(lines(await next(a)), [HERS]);
});
it('sent from here: the other\'s words stay, and what was sent does not come back', async () => {
  const [a, b] = await two(); b.gone(); await a.rest();
  await a.enter(); await a.rest(15); assert.deepEqual(server.ran.map((x) => x.content), [LONG]);
  assert.deepEqual(lines(await next(a)), [HERS]); assert.equal(server.ran.length, 1);
});
it('emptied by the one who wrote them, they do not come back', async () => {
  const [a, b] = await two(); await a.type(`${LONG} x`); await sleep(5); await b.rest();
  await b.type(''); assert.deepEqual(lines(await next(a, b)), [`${LONG} x`]);
});
it('the other\'s words have an id, and this tab\'s, with its line, needs more room than that: both stay, and so does the other\'s file', async () => {
  const file = {id: 'f1', name: `${'the plan of the back door '.repeat(4)}.txt`, size: '3 B', data: 'YWJj'}, a = await writer(), b = await writer();
  a.write(LONG, []); await sleep(10); await a.send('refuse'); a.write(`${LONG} x`, []); await sleep(10); assert.match(W.disk[ID], /was not sent/);
  full(); b.write(HERS, [file]); await sleep(20); const id = W.disk[ID]; // no room for a row of its own, but in the place of the other's
  assert.equal(W.disk[SHARED], HERS); assert.doesNotMatch(id, /was not sent/); assert.equal(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.own.ada.')).length, 1);
  close(b); await sleep(5); full(); a.write(`${LONG} y`, []); await sleep(10);
  assert.equal(W.disk[SHARED], HERS); assert.equal(W.disk[ID], id);
  close(a); await sleep(5); roomy(); const c = await writer(); await sleep(10);
  assert.deepEqual(c.m.box.text.split('\n').sort(), [`${LONG} y`, HERS].sort()); assert.deepEqual(c.m.box.files.map((x) => x.name), [file.name]);
});
it('the other\'s words stand under this tab\'s old id, as there was no room for theirs: emptied or sent here, they stay', async () => {
  for (const end of ['emptied', 'sent']) {
    reset(); const a = await person(), b = await person(); await a.type(LONG); const id = W.disk[ID];
    W.quota = (k, _, t) => t === b.t && (k === ID || k.startsWith('barkbot.own.')); await b.type(HERS); await sleep(3); await a.rest();
    assert.equal(W.disk[SHARED], HERS); assert.equal(W.disk[ID], id); assert.equal(b.box.line, null);
    b.gone(); await a.rest(); if (end === 'sent') await a.enter(), await a.rest(15), assert.equal(server.ran.length, 1); else await a.type('');
    assert.deepEqual(lines(await next(a)), [HERS], end);
  }
});
it('sent from here with no room for the message: on its way it does not go over the other\'s words, and a tab closed before the answer has both once', async () => {
  for (const end of ['taken', 'closed']) {
    reset(); const a = await person(), b = await person();
    W.quota = (k, _, t) => k === ID || (t === b.t && k.startsWith('barkbot.own.')); await a.type(LONG); await b.type(HERS); await sleep(3); b.gone(); await a.rest();
    W.quota = (k) => k.startsWith('barkbot.out.'); if (end === 'closed') server.next = [() => new Promise(() => {})];
    await a.enter(end === 'taken'); await a.rest(15); assert.equal(W.disk[SHARED], HERS, end);
    assert.deepEqual(lines(await next(a)), end === 'taken' ? [HERS] : [LONG, HERS].sort(), end);
  }
});
it('this tab\'s own older words there still go: they stand once, and emptied they do not come back', async () => {
  for (const end of ['stands', 'emptied']) {
    reset(); const {own} = await needs(`${HERS} x`), a = await person();
    full(40); await a.type(HERS); assert.equal(W.disk[SHARED], HERS); assert.equal(W.disk[ID], undefined);
    full(own + 5); await a.type(`${HERS} x`); assert.equal(W.disk[SHARED], undefined, 'its row has them now');
    if (end === 'emptied') await a.type('');
    assert.deepEqual(lines(await next(a)), end === 'emptied' ? [] : [`${HERS} x`]);
  }
});
it('read there by a new tab with no room for their id: written on they stand once, and emptied they do not come back', async () => {
  for (const words of [`${HERS} x`, '']) for (const left of [0, 'row']) {
    reset(); const {own} = await needs(`${HERS} x`), a = await person();
    full(40); await a.type(HERS); a.gone(); full(left ? own + 5 : 5);
    const b = await person(); assert.equal(b.box.text, HERS); await b.type(words);
    assert.deepEqual(lines(await next(b)), words ? [words] : []);
  }
});
it('loaded again and written on, with room for that in its own row only: sent, what stood there before does not come back', async () => {
  for (const end of ['sent', 'emptied']) {
    reset(); let a = await person(); await a.type(LONG); a = await a.again(true); assert.equal(a.box.text, LONG);
    W.quota = (k, v) => k === SHARED && v.length > LONG.length; await a.type(`${LONG}!`); assert.equal(W.disk[SHARED], LONG, 'no room for a letter more there'); assert.equal(a.box.line, null);
    if (end === 'sent') await a.enter(), await a.rest(15), assert.deepEqual(server.ran.map((x) => x.content), [`${LONG}!`]); else await a.type('');
    assert.deepEqual(lines(await next(a)), [], end);
  }
});
it('two closed tabs\' words come into one box, and there is room for them in its own row only: each stands once, and emptied none comes back', async () => {
  for (const words of ['written on', '']) {
    reset(); const a = await person(), b = await person(); await a.type(HERS); await b.type(LONG); a.gone(); b.gone();
    W.quota = (k) => k === SHARED || k === ID; let c = await person(); assert.deepEqual(lines(c), [LONG, HERS].sort());
    await c.type(words && `${c.box.text}\n${words}`); c = await next(c);
    assert.deepEqual(lines(c), words ? [LONG, HERS, words].sort() : []);
  }
});
it('only another\'s file is there, with no words: a box that is emptied here leaves its id', async () => {
  const file = {id: 'f1', name: 'plan.txt', size: '3 B', data: 'YWJj'}, a = await writer(), b = await writer();
  a.write(LONG, []); await sleep(10); b.write(HERS, [file]); await sleep(10); b.write('', [file]); await sleep(10); const id = W.disk[ID]; assert.ok(id); assert.equal(W.disk[SHARED], undefined);
  a.write('', []); await sleep(10); assert.equal(W.disk[ID], id); // as it was before
});
it('with room: another open tab\'s draft is shown here too, that tab is closed, and it is emptied here: it does not come back', async () => {
  const a = await person(); await a.type(LONG); const b = await person(); assert.equal(b.box.text, LONG);
  a.gone(); await b.rest(); await b.type(''); assert.equal(W.disk[SHARED], undefined);
});
it('with room: loaded again and emptied, nothing comes back', async () => {
  let a = await person(); await a.type(HERS); a = await a.again(); assert.equal(a.box.text, HERS); await a.type('');
  assert.deepEqual(lines(await next(a)), []);
});
it('only a file here, in no list as there is no room for one: it comes in the next tab, and so do the other\'s words, also when those find a row of their own first', async () => {
  for (const later of [false, true]) {
    reset(); const file = {id: 'f1', name: 'plan.txt', size: '3 B', data: 'YWJj'}, a = await writer(), b = await writer();
    full(40); b.write(HERS, []); await sleep(10); assert.equal(W.disk[SHARED], HERS);
    full(); a.write('', [file]); await sleep(20); assert.equal(W.disk[SHARED], HERS);
    close(a); if (later) roomy(), b.write(`${HERS} x`, []), await sleep(10);
    close(b); await sleep(5); roomy(); const c = await writer(); await sleep(10);
    assert.equal(c.m.box.text, later ? `${HERS} x` : HERS); assert.deepEqual(c.m.box.files.map((x) => x.name), ['plan.txt'], `${later}`);
  }
});
it('the last words here found room in this tab\'s own row only, and it is loaded again: sent or emptied, the older ones do not come back, and the other\'s stay', async () => {
  const parts = ['I will be there', ' at nine', ' and bring', ' the drawings', ' and the keys', ' to the back door', ' of the house'];
  for (const end of ['send', 'empty']) for (let room = 40; room <= 150; room += 10) {
    reset(); const b = await person(); await b.type(HERS); let a = await person(), t = parts[0]; await a.type(t); full(room);
    for (const p of parts.slice(1)) await a.type((t += p));
    a = await a.again(); if (a.box.text !== t) { a.gone(); b.gone(); continue; } // it had no room at all
    if (end === 'send') await a.enter(); else await a.type('');
    await a.rest(12); assert.deepEqual(server.ran.map((x) => x.content), end === 'send' ? [t] : []);
    assert.deepEqual(lines(await next(b, a)), [HERS], `${end}, room ${room}`);
  }
});
