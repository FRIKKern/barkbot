// The same words with a picture, sent more than once (app/src/chat/stored-row.ts): each message finds its own stored row by
// its words AND by what it carries. A picture is known by the id Barkpark gave it (made of its bytes), a file by its id and name.
// Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {withRow} from '../app/src/chat/stored-row.ts';
import {AT, harness} from './lib/conversation-hook.mjs';

const CAT = 'ca'.repeat(32), DOG = 'd0'.repeat(32), W = 'Look at this';
const PDF = {id: 'f1'.repeat(32), name: 'plan.pdf'}, PDF2 = {id: 'f2'.repeat(32), name: 'plan.pdf'};
const what = (b) => [b.text, ...(b.images ?? []), ...(b.files ?? []).map((f) => `${f.name} ${f.id}`)].join(' + ');

// The page, whose stream goes away and comes back; Barkpark stores what is sent from here (`send`) and elsewhere (`other`).
const page = async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const h = await harness(t, {crosses: true, auto: false, send: async () => ({accepted: true})});
  const rows = [], main = () => h.streams.findLast((s) => s.onopen);
  const feed = (s, r) => s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  let heard = 0;
  const p = {
    keep: (words, held = []) => rows.push({seq: rows.length + 1, role: 'user', source_markdown: words, inserted_at: AT, metadata: {},
      ...(held.length ? {attachments: held.map((a) => (typeof a === 'string' ? {id: a, media_type: 'image/png', byte_size: 9, name: 'image.png'} : {...a, media_type: 'application/pdf', byte_size: 9}))} : {})}),
    // `stored` false: the row is still to be written, so another device's can come before it.
    send: async (words, held = [], stored = true) => {
      assert.equal(await h.view().send(words, held.map((a) => (typeof a === 'string' ? {data: '', name: 'image.png', id: a} : {data: '', file: true, size: '9B', ...a}))), null);
      if (stored) p.keep(words, held);
      h.view();
    },
    open: () => { const s = main(); s.readyState = 1; s.onopen(); h.view(); },
    drop: () => { const s = main(); s.readyState = 0; s.onerror(); h.view(); },
    replay: () => { for (const r of rows.slice(heard)) feed(main(), r); heard = rows.length; h.view(); },
    shown: () => h.view().bubbles.map(what),
    rows: () => rows.map((r) => what({text: r.source_markdown, images: (r.attachments ?? []).filter((a) => a.media_type === 'image/png').map((a) => a.id), files: (r.attachments ?? []).filter((a) => a.media_type !== 'image/png')})),
    keys: () => h.view().bubbles.map((b) => b.key),
  };
  p.open();
  return p;
};

for (const [name, mine, theirs] of [
  ['two different pictures', [CAT], [DOG]],
  ['a picture here and none there', [CAT], []],
  ['none here and a picture there', [], [CAT]],
  ['one picture here, that and another there', [CAT], [CAT, DOG]],
  ['two files of one name', [PDF], [PDF2]],
  ['a file here and a picture there', [PDF], [CAT]],
]) for (const first of ['theirs', 'mine']) test(`the same words from two tabs, ${name}, ${first} stored first, and a drop: each stands once, with its own`, async (t) => {
  const p = await page(t); await p.send(W, mine, first === 'mine'); p.drop(); p.keep(W, theirs);
  if (first === 'theirs') p.keep(W, mine);
  p.open(); p.replay();
  assert.deepEqual(p.shown(), p.rows());
  p.drop(); p.open(); p.replay();
  assert.deepEqual(p.shown(), p.rows(), 'and after one more');
});

test('the same words sent here twice with two pictures, stored the other way round: each finds its own, and they stand as they are stored', async (t) => {
  const p = await page(t); await p.send(W, [CAT], false); await p.send(W, [DOG], false); p.drop();
  p.keep(W, [DOG]); p.keep(W, [CAT]); p.open(); p.replay();
  assert.deepEqual(p.shown(), p.rows());
});

for (const elsewhere of [false, true]) test(`the same words with the same picture twice${elsewhere ? ', once from another tab' : ''}: two messages, both there`, async (t) => {
  const p = await page(t); await p.send(W, [CAT]);
  if (elsewhere) p.drop(), p.keep(W, [CAT]); else await p.send(W, [CAT]), p.drop();
  p.open(); p.replay();
  assert.deepEqual(p.shown(), [`${W} + ${CAT}`, `${W} + ${CAT}`]);
});

test('pictures alone, and files alone of one name: each finds its own', async (t) => {
  const p = await page(t); await p.send('', [CAT], false); await p.send('', [PDF], false); p.drop();
  p.keep('', [DOG]); p.keep('', [PDF2]); p.keep('', [CAT]); p.keep('', [PDF]); p.open(); p.replay();
  assert.deepEqual(p.shown(), p.rows());
});

for (const held of [[CAT], [CAT, DOG], [PDF], [CAT, PDF], []]) test(`no drop, one message with ${held.length ? held.map((a) => (a.name ? 'a file' : 'a picture')).join(' and ') : 'words alone'}: its row finds it, and it is the same bubble`, async (t) => {
  const p = await page(t); await p.send(W, held); const before = p.keys(); p.replay();
  assert.deepEqual(p.shown(), p.rows());
  assert.deepEqual(p.keys(), before);
});

for (const stored of [false, true]) test(`a replay of a second file of the same name ${stored ? 'already has its row' : 'still needs its own card'}`, async (t) => {
  const answers = [{unsure: 'lost', again: 'safe'}, {accepted: true, replay: true}];
  const h = await harness(t, {auto: false, send: async () => answers.shift()});
  h.reopen();
  const file = (id) => ({id, file: true, name: 'report.txt', data: ''});
  const ids = () => h.view().bubbles.map((b) => b.files.map((f) => f.id));
  const second = {id: 'second', key: 'second'};
  const row = (seq, id) => h.stored({seq, role: 'user', source_markdown: '', inserted_at: AT, attachments: [{id, name: 'report.txt', media_type: 'text/plain'}]});
  row(1, PDF.id);
  assert.deepEqual(ids(), [[PDF.id]]);
  assert.match(await h.view().send('', [file(PDF2.id)], undefined, second), /sending it again is safe/);
  assert.deepEqual(ids(), [[PDF.id]]);
  if (stored) {
    row(2, PDF2.id);
    assert.deepEqual(ids(), [[PDF.id], [PDF2.id]]);
  }
  assert.equal(await h.view().send('', [file(PDF2.id)], undefined, second), null);
  assert.equal(answers.length, 0);
  assert.deepEqual(ids(), [[PDF.id], [PDF2.id]]);
});

test('one file under two names, from two tabs: each message keeps the name it was sent with', async (t) => {
  const p = await page(t); await p.send(W, [PDF], false); p.drop(); p.keep(W, [{...PDF, name: 'copy.pdf'}]); p.keep(W, [PDF]); p.open(); p.replay();
  assert.deepEqual(p.shown(), p.rows());
});

test('no picture is taken for another by its name: only its id says what it is', () => {
  const mine = {key: 'a', role: 'user', text: W, images: [CAT], imageNames: ['image.png']};
  const after = withRow([mine], {seq: 1, role: 'user', text: W, images: [DOG], imageNames: ['image.png']});
  assert.deepEqual(after.map((b) => [b.key, b.seq]), [['seq-1', 1], ['a', undefined]]);
  // And the same picture is the same whatever it is called.
  assert.deepEqual(withRow([mine], {seq: 1, role: 'user', text: W, images: [CAT], imageNames: ['cat.png']}).map((b) => [b.key, b.seq]), [['a', 1]]);
});

// Every way two or three messages of the same words, with no picture, one or another, sent here or elsewhere, can be stored:
// once the rows have come, the page holds just what is stored.
test('the same words any way round: what stands is what is stored', () => {
  const kinds = [[], [CAT], [DOG]].flatMap((images) => [true, false].map((here) => ({images, here})));
  const pick = (n) => (n ? pick(n - 1).flatMap((l) => kinds.map((k) => [...l, k])) : [[]]);
  let told = 0;
  for (const list of [...pick(2), ...pick(3)]) for (const turned of [false, true]) {
    const own = list.map((m, i) => ({key: `own-${i}`, role: 'user', text: W, ...(m.images.length && {images: m.images}), here: m.here})).filter((m) => m.here);
    let all = turned ? own.toReversed() : own;
    for (const [i, m] of list.entries()) all = withRow(all, {seq: i + 1, role: 'user', text: W, ...(m.images.length && {images: m.images})});
    assert.deepEqual(all.map(what).toSorted(), list.map((m) => what({text: W, ...m})).toSorted(), JSON.stringify(list.map((m) => [m.images[0]?.slice(0, 2), m.here])));
    assert.ok(all.every((b) => b.seq !== undefined));
    told++;
  }
  assert.equal(told, 2 * (36 + 216));
});
