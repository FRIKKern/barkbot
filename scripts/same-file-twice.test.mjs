// One message that holds the same bytes twice (a draft read back, two messages put together): Barkpark gives the same bytes the same
// id, whatever the name, and refuses a message that names an id twice (chat_user_turn.ex validate_ids). So the page names it once
// (app/src/chat/useConversation.ts send), under its first name, and the message in the conversation shows what was sent.
// That a copy is not added to the box in the first place: file-at-enter.test.mjs. Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {AT, harness} from './lib/conversation-hook.mjs';

const idOf = (data) => createHash('sha256').update(data).digest('hex');
const LAKE = 'png the lake', HILL = 'png the hill', PLAN = 'pdf the plan', NOTES = 'pdf the notes';
const pic = (name, data) => ({name, data}), doc = (name, data) => ({name, data, file: true}), stored = (name, data) => ({name, data: '', id: idOf(data)});
const REPEATED = 'This message was not sent (attachments must not repeat an id).';

/** The conversation, and Barkpark as it is: an id is made of the bytes, and a message that repeats one is refused. `answer`: what the nth message it takes is answered. */
async function page(t, answer = () => ({accepted: true})) {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const given = [], uploads = [], told = [];
  const h = await harness(t, {crosses: true, auto: false, send: async (_session, words, refs = [], key) => {
    const ids = refs.map((r) => (typeof r === 'string' ? r : r.id));
    given.push({words, refs: structuredClone(refs), key});
    return new Set(ids).size < ids.length ? {failed: REPEATED} : answer(given.length);
  }});
  h.transport.upload = async (_session, data) => { uploads.push(data); return {id: idOf(data), media_type: data.startsWith('png') ? 'image/png' : 'application/pdf', byte_size: data.length}; };
  const s = h.streams.findLast((x) => x.onopen); s.readyState = 1; s.onopen(); h.view();
  return {
    given, uploads, told,
    send: (words, items, {own, m} = {}) => h.view().send(words, items, (why) => void told.push(why), m, undefined, undefined, own),
    /** The person's messages in the conversation: the words, the pictures by id and name, and the files. */
    shown: () => h.view().bubbles.filter((b) => b.role === 'user').map((b) => {
      assert.equal(b.imageNames?.length ?? 0, b.images?.length ?? 0, 'one name per picture');
      return [b.text, (b.images ?? []).map((id, i) => [id, b.imageNames[i]]), (b.files ?? []).map((f) => [f.id, f.name])];
    }),
    last: () => h.view().bubbles.at(-1),
  };
}

for (const [what, items, images, files] of [
  ['a picture, its copy under another name, and another picture', [pic('lake.png', LAKE), pic('lake (1).png', LAKE), pic('hill.png', HILL)], [[idOf(LAKE), 'lake.png'], [idOf(HILL), 'hill.png']], []],
  ['a PDF, another, and a copy of the first', [doc('plan.pdf', PLAN), doc('notes.pdf', NOTES), doc('plan (1).pdf', PLAN)], [], [[idOf(PLAN), 'plan.pdf'], [idOf(NOTES), 'notes.pdf']]],
  ['a picture, and its bytes once more as a file', [pic('lake.png', LAKE), doc('lake', LAKE)], [[idOf(LAKE), 'lake.png']], []],
  ['a picture the conversation has, and its bytes once more', [stored('lake.png', LAKE), pic('lake (1).png', LAKE)], [[idOf(LAKE), 'lake.png']], []],
  ['a picture the conversation has, named twice', [stored('lake.png', LAKE), stored('lake.png', LAKE)], [[idOf(LAKE), 'lake.png']], []],
]) test(`${what}: it is sent, each once under its first name, and the conversation shows just that`, async (t) => {
  const p = await page(t), why = await p.send('see this', items);
  assert.deepEqual([p.told, why], [[], null]);
  assert.deepEqual(p.given.map((g) => [g.words, g.refs]), [['see this', [...images, ...files].map(([id, name]) => ({id, name}))]]);
  assert.deepEqual(p.shown(), [['see this', images, files]]);
});

test('with a copy left out no picture is drawn as another; control: with none left out each has the box\'s own copy', async (t) => {
  const p = await page(t), own = (key, ...srcs) => ({own: {key, at: AT, srcs}});
  // What a tile is drawn from (Cards.tsx PictureTiles): the box's own copy at its place, else the stored picture of its id.
  const tiles = () => p.last().images.map((id, i) => p.last().srcs?.[i] ?? id);
  assert.equal(await p.send('two', [pic('lake.png', LAKE), pic('hill.png', HILL)], own('a', 'own lake', 'own hill')), null);
  assert.deepEqual([p.last().text, tiles()], ['two', ['own lake', 'own hill']], 'control');
  assert.deepEqual(p.given.map((g) => g.words), ['two']);
  const why = await p.send('three', [pic('lake.png', LAKE), pic('lake (1).png', LAKE), pic('hill.png', HILL)], own('b', 'own lake', 'own lake', 'own hill'));
  assert.deepEqual(p.told, []);
  assert.equal(why, null);
  const refs = [{id: idOf(LAKE), name: 'lake.png'}, {id: idOf(HILL), name: 'hill.png'}];
  assert.deepEqual(p.given.map((g) => [g.words, g.refs]), [['two', refs], ['three', refs]]);
  assert.deepEqual([p.last().text, tiles()], ['three', [idOf(LAKE), idOf(HILL)]]);
});

test('no answer, and the message is sent again: the same key and the same ids, and nothing is stored once more', async (t) => {
  const id = crypto.randomUUID(), m = {id, key: id};
  const p = await page(t, (n) => (n === 1 ? {unsure: 'no answer', again: 'safe'} : {accepted: true})), items = [pic('lake.png', LAKE), pic('lake (1).png', LAKE), doc('plan.pdf', PLAN)];
  const first = await p.send('see this', items, {m});
  assert.deepEqual(p.told, []); assert.match(first, /again is safe/);
  const before = p.uploads.length; assert.ok(before > 0, 'control: they were stored');
  assert.deepEqual(p.given, [{words: 'see this', refs: [{id: idOf(LAKE), name: 'lake.png'}, {id: idOf(PLAN), name: 'plan.pdf'}], key: id}]);
  assert.equal(await p.send('see this', items, {m}), null);
  assert.deepEqual(p.given, Array(2).fill({words: 'see this', refs: [{id: idOf(LAKE), name: 'lake.png'}, {id: idOf(PLAN), name: 'plan.pdf'}], key: id}));
  assert.equal(p.uploads.length, before);
});

test('control: two different files of one name both go, and the same picture goes in each of two messages', async (t) => {
  const p = await page(t);
  assert.equal(await p.send('two', [doc('plan.pdf', PLAN), doc('plan.pdf', NOTES)]), null);
  assert.deepEqual(p.given.map((g) => g.words), ['two']);
  assert.equal(await p.send('once', [pic('lake.png', LAKE)]), null);
  assert.deepEqual(p.given.map((g) => g.words), ['two', 'once']);
  assert.equal(await p.send('and again', [pic('lake.png', LAKE)]), null);
  assert.deepEqual(p.shown(), [['two', [], [[idOf(PLAN), 'plan.pdf'], [idOf(NOTES), 'plan.pdf']]], ['once', [[idOf(LAKE), 'lake.png']], []], ['and again', [[idOf(LAKE), 'lake.png']], []]]);
  assert.deepEqual(p.given.map((g) => g.refs.length), [2, 1, 1]);
  assert.deepEqual(p.given.map((g) => [g.words, g.refs]), [
    ['two', [{id: idOf(PLAN), name: 'plan.pdf'}, {id: idOf(NOTES), name: 'plan.pdf'}]],
    ['once', [{id: idOf(LAKE), name: 'lake.png'}]], ['and again', [{id: idOf(LAKE), name: 'lake.png'}]],
  ]);
});
