// A reply around an ask, after a reconnect (app/src/chat/stored-row.ts withRow, useConversation.ts land).
// Barkpark stores a turn as one row, each model message's text a paragraph apart. A turn that asked leave
// (Allow or Deny) or a question in its middle shows its text live as two bubbles with the answered card
// between them. On the stream's next open the stored row is replayed: before, its run of live bubbles
// stopped at the card, the row matched nothing, and the whole reply was added again under the turn.
// Now the run passes over an answered card, so the row claims both bubbles and nothing is added.
// Node only: no browser, no Barkpark, no model. The stream cases run the real hook with stand-in React.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import {flat, foundAgain, withRow} from '../app/src/chat/stored-row.ts';
import {blocks} from '../app/src/components/blocks.ts';
import {harness} from './lib/conversation-hook.mjs';

const AT = '2026-12-21T10:00:00Z';
const ROW_AT = '2026-12-21T10:00:05Z';
const user = (key, text, more = {}) => ({key, role: 'user', text, at: AT, ...more});
const said = (key, text, more = {}) => ({key, role: 'assistant', text, at: AT, ...more});
const allowed = (id) => ({key: `decided-${id}`, role: 'assistant', text: '', answered: {question: 'run a command', letter: '', label: '', decision: 'allow', detail: 'ls'}, at: AT});
const chose = (id, i, label) => ({key: `answered-${id}-${i}`, role: 'assistant', text: '', answered: {question: `Which ${i}?`, letter: 'A', label}, at: AT});
const row = (seq, role, text, more = {}) => ({seq, role, text, at: ROW_AT, ...more});
const keys = (all) => all.map((b) => `${b.key}${b.seq === undefined ? '' : `@${b.seq}`}`);

test('a reply around an Allow or Deny card: its one stored row claims both live messages, the card stays, nothing is added', () => {
  const live = [user('u', 'Tidy the folder', {seq: 1}), said('a', 'I will look first.'), allowed('ap-1'), said('b', 'Done: three files.')];
  const after = withRow(live, row(3, 'assistant', 'I will look first.\n\nDone: three files.'));
  assert.deepEqual(keys(after), ['u@1', 'a@3', 'decided-ap-1', 'b@3']);
  assert.equal(after[1].at, ROW_AT, 'the row\'s own time replaces the page\'s');
  assert.equal(after[2], live[2], 'the card is left as it was');
});

test('a reply around a question\'s answered cards: the row claims every live message, over both cards', () => {
  const live = [user('u', 'Pick fruit', {seq: 1}), said('a', 'Two questions.'), chose('q', 0, 'pear'), chose('q', 1, 'plum'), said('b', 'Pear and plum it is.')];
  assert.deepEqual(keys(withRow(live, row(4, 'assistant', 'Two questions.\n\nPear and plum it is.'))), ['u@1', 'a@4', 'answered-q-0', 'answered-q-1', 'b@4']);
});

test('the run passes over a card only to make the row\'s own words: other words after it are not claimed, and the row is added', () => {
  const live = [said('a', 'I will look first.'), allowed('ap-1'), said('c', 'Something else.')];
  const after = withRow(live, row(3, 'assistant', 'I will look first.\n\nDone: three files.'));
  assert.deepEqual(keys(after), ['a', 'decided-ap-1', 'c', 'seq-3@3']);
});

test('a card is never claimed, and a person\'s row never runs over one', () => {
  const live = [user('u1', 'yes'), allowed('ap-1'), user('u2', 'please')];
  const after = withRow(live, row(5, 'user', 'yes please'));
  assert.deepEqual(keys(after), ['seq-5@5', 'u1', 'decided-ap-1', 'u2'], 'and it stands above what was sent here and has no row yet');
  const cardOnly = withRow([allowed('ap-1')], row(6, 'assistant', ''));
  assert.deepEqual(keys(cardOnly), ['decided-ap-1', 'seq-6@6'], 'a card has no pictures to be claimed by either');
});

// ── The page is made anew and reads every row again (a bot left and come back to): where a bubble of the page before is now. ──
const anew = (...rows) => rows.reduce((all, r) => withRow(all, r), []);
const again = (was, key, now) => { const f = foundAgain(was, key, now); return f && [f.at.key, f.over]; };

test('a conversation read anew: what was heard or sent here has no number and another key, and is found by its words', () => {
  const was = [user('seq-1', 'Tidy the folder', {seq: 1}), said('seq-2', 'Done.', {seq: 2}), user('local-1', 'And the desk?', {turn: 1}), said('local-2', 'I will look.', {turn: 1}), said('local-3', 'The desk\n\nis tidy.', {turn: 1})];
  const now = anew(row(1, 'user', 'Tidy the folder'), row(2, 'assistant', 'Done.'), row(3, 'user', 'And the desk?'), row(4, 'assistant', 'I will look.\n\nThe desk\n\nis tidy.\n\nAnd the lamp.'));
  assert.deepEqual(again(was, 'seq-2', now), ['seq-2', []]);
  assert.deepEqual(again(was, 'local-1', now), ['seq-3', []]);
  assert.deepEqual(again(was, 'local-2', now), ['seq-4', []]);
  assert.deepEqual(again(was, 'local-3', now), ['seq-4', ['I will look.']], 'the second message of its turn stands under the first in their one row');
  assert.equal(again(was, 'local-3', now.slice(0, 3)), null, 'its row has not come yet');
  assert.equal(again(was, 'local-9', now), null);
  assert.equal(again(was, undefined, now), null);
});

test('back after two live bullet updates, the saved message starts at the first paragraph below their one list', async (t) => {
  const h = await harness(t);
  const {backIn} = await import('../app/src/chat/scroll-kept.ts');
  const parts = ['- Sorted the notes.', '- Filed the receipts.', 'Here is the summary.\n\nHere are the details.'];
  h.say('turn_started');
  for (const delta of parts) {
    h.say('text_delta', {native: {delta}});
    h.textEnds();
  }
  h.say('turn_completed');
  const live = h.view();
  assert.deepEqual(h.replies(live), parts);
  const key = live.bubbles.at(-1).key;
  const replay = anew(row(2, 'assistant', parts.join('\n\n')));
  const hit = backIn({key, offset: -80, left: {key, bubbles: live.bubbles}}, 'key', replay);
  const drawn = blocks(hit.at.text);
  assert.deepEqual(drawn.map((b) => b.kind), ['ul', 'p', 'p']);
  const over = hit.over.reduce((n, words) => n + blocks(words).length, 0);
  assert.equal(drawn[over].text, 'Here is the summary.');
});

test('read anew, the same words said more than once: each is found where it stood, and never among those that had a number already', () => {
  const was = [user('seq-1', 'yes', {seq: 1}), said('seq-2', 'Done.', {seq: 2}), user('local-1', 'yes', {turn: 1}), said('local-2', 'Done.', {turn: 1}), user('local-3', 'yes', {turn: 2}), said('local-4', 'Done.', {turn: 2}), said('local-5', 'Really.', {turn: 2})];
  const now = anew(row(1, 'user', 'yes'), row(2, 'assistant', 'Done.'), row(3, 'user', 'yes'), row(4, 'assistant', 'Done.'), row(5, 'user', 'yes'), row(6, 'assistant', 'Done.\n\nReally.'), row(7, 'user', 'yes'), row(8, 'assistant', 'Done.'));
  assert.deepEqual(['local-1', 'local-2', 'local-3', 'local-4', 'local-5'].map((key) => again(was, key, now)), [['seq-3', []], ['seq-4', []], ['seq-5', []], ['seq-6', []], ['seq-6', ['Done.']]]);
});

test('read anew: a picture alone is found by the picture, a card by its key, and a message that has its number by that', () => {
  const card = allowed('ap-1');
  const was = [user('local-1', '', {images: ['one']}), user('local-2', '', {images: ['two']}), said('local-3', 'I will look.', {turn: 1, seq: 4}), card, said('local-4', 'Done.', {turn: 1, seq: 4})];
  const now = [...anew(row(1, 'user', '', {images: ['one']}), row(2, 'user', '', {images: ['two']})), {...card, seq: 3}, {...row(4, 'assistant', 'I will look.\n\nDone.'), key: 'seq-4'}];
  assert.deepEqual(['local-1', 'local-2', 'decided-ap-1', 'local-3', 'local-4'].map((key) => again(was, key, now)), [['seq-1', []], ['seq-2', []], ['decided-ap-1', []], ['seq-4', []], ['seq-4', ['I will look.']]]);
});

// ── The stream dropped in the turn, so only its first messages were heard live. ──
const texts = (all) => all.map((b) => (b.answered ? '[card]' : b.text));
const asked = user('u', 'Tidy the folder', {seq: 1});

test('after a drop: what was heard live stays, claimed, and only the rest of the row is added under it', () => {
  const one = withRow([asked, said('a', 'Let me look.')], row(2, 'assistant', 'Let me look.\n\nDone: three files.'));
  assert.deepEqual(keys(one), ['u@1', 'a@2', 'seq-2@2']);
  assert.deepEqual(texts(one), ['Tidy the folder', 'Let me look.', 'Done: three files.']);
  const two = withRow([asked, said('a', 'Let me look.\n\n- one\n- two'), said('b', 'Found it.')], row(2, 'assistant', 'Let me look.\n\n- one\n- two\n\nFound it.\n\nDone.\n\nAll of it.'));
  assert.deepEqual(texts(two), ['Tidy the folder', 'Let me look.\n\n- one\n- two', 'Found it.', 'Done.\n\nAll of it.']);
  assert.equal(withRow(two, row(2, 'assistant', 'whatever')), two, 'the row replayed once more changes nothing');
  const card = withRow([asked, said('a', 'I will look.'), allowed('ap-1')], row(3, 'assistant', 'I will look.\n\nDone.'));
  assert.deepEqual(texts(card), ['Tidy the folder', 'I will look.', '[card]', 'Done.'], 'under an answered card, in the order it went');
});

test('in doubt the whole row is added, and nothing on the page is changed', () => {
  const whole = 'Done.\n\nMore of it.';
  const doubts = {
    'the live message is of a turn after the row\'s': [asked, said('x', 'Old.', {seq: 2}), user('v', 'Again', {seq: 9}), said('a', 'Done.')],
    'the person\'s message above it is not stored yet': [asked, said('x', 'Old.', {seq: 2}), user('v', 'Again'), said('a', 'Done.')],
    'another stored reply stands above it': [asked, said('x', 'Old.', {seq: 2}), said('a', 'Done.')],
    'its words are cut in the middle': [asked, said('a', 'Do')],
    'its words end inside a paragraph': [asked, said('a', 'Done.\n\nMore')],
    'only the second message is the row\'s': [asked, said('z', 'Hm.'), said('a', 'Done.')],
    'only the first message is the row\'s': [asked, said('a', 'Done.'), said('z', 'Hm.')],
    'in another order': [asked, said('z', 'More of it.'), said('a', 'Done.')],
    'nothing above it': [said('a', 'Done.')],
  };
  for (const [why, live] of Object.entries(doubts)) {
    const after = withRow(live, row(5, 'assistant', whole));
    assert.deepEqual(after.filter((b) => b.key !== 'seq-5').map(({turn, ...b}) => b), live, why);
    assert.equal(after.find((b) => b.key === 'seq-5')?.text, whole, why);
  }
});

test('a message sent since stands under it: the row still claims what was heard, and its rest goes above the message', () => {
  const after = withRow([asked, said('a', 'Done.'), user('v', 'Again')], row(5, 'assistant', 'Done.\n\nMore of it.'));
  assert.deepEqual(keys(after), ['u@1', 'a@5', 'seq-5@5', 'v']);
  assert.deepEqual(texts(after), ['Tidy the folder', 'Done.', 'More of it.', 'Again']);
});

test('two turns that begin with the same words, and the same short answer twice: each keeps its own', () => {
  let all = [asked, said('a', 'Let me look.'), said('b', 'Three files.'), user('v', 'And now?'), said('c', 'Let me look.')];
  for (const r of [row(1, 'user', 'Tidy the folder'), row(2, 'assistant', 'Let me look.\n\nThree files.'), row(3, 'user', 'And now?'), row(4, 'assistant', 'Let me look.\n\nFour files.')]) all = withRow(all, r);
  assert.deepEqual(keys(all), ['u@1', 'a@2', 'b@2', 'v@3', 'c@4', 'seq-4@4']);
  assert.equal(all.at(-1).text, 'Four files.');
  let done = [asked, said('a', 'Done.'), user('v', 'Again'), said('b', 'Done.')];
  for (const r of [row(2, 'assistant', 'Done.'), row(3, 'user', 'Again'), row(4, 'assistant', 'Done.')]) done = withRow(done, r);
  assert.deepEqual(keys(done), ['u@1', 'a@2', 'v@3', 'b@4']);
});

test('an answer that comes after the next message was sent stands above it, and only then', () => {
  const next = [asked, user('v', 'And now?'), said('c', 'Now this.')];
  assert.deepEqual(keys(withRow(next, row(2, 'assistant', 'Done.'))), ['u@1', 'seq-2@2', 'v', 'c']);
  const later = [asked, user('v', 'never stored'), said('x', 'Old.', {seq: 4})];
  assert.deepEqual(keys(withRow(later, row(5, 'assistant', 'Done.'))), ['u@1', 'v', 'x@4', 'seq-5@5'], 'a stored row stands under it: last, as ever');
});

test('a late answer never takes the next turn\'s, heard live under a message whose own row has not come', () => {
  let all = [asked, user('v', 'And now?'), said('c', 'Done.')];
  all = withRow(all, row(2, 'assistant', 'Done.'));
  assert.deepEqual(keys(all), ['u@1', 'seq-2@2', 'v', 'c']);
  for (const r of [row(3, 'user', 'And now?'), row(4, 'assistant', 'Done.')]) all = withRow(all, r);
  assert.deepEqual(keys(all), ['u@1', 'seq-2@2', 'v@3', 'c@4'], 'and the next turn\'s own rows find theirs');
});

test('a reload shows the stored rows as they are', () => {
  let all = [];
  for (const r of [row(1, 'user', 'Tidy the folder'), row(2, 'assistant', 'Let me look.\n\nDone.')]) all = withRow(all, r);
  assert.deepEqual(texts(all), ['Tidy the folder', 'Let me look.\n\nDone.']);
});

test('sending "nowhere" while history loads leaves the older "now here" intact', () => {
  const live = [user('local', 'nowhere')];
  const older = withRow(live, row(399, 'user', 'now here'));
  assert.deepEqual(texts(older), ['now here', 'nowhere']);
  assert.deepEqual(keys(older), ['seq-399@399', 'local']);
  const both = withRow(older, row(601, 'user', 'nowhere'));
  assert.deepEqual(texts(both), ['now here', 'nowhere']);
  assert.deepEqual(keys(both), ['seq-399@399', 'local@601']);
});

test('the same picture does not erase differences in line breaks or spaces at the ends', () => {
  const picture = {images: ['p']};
  const live = [user('local', '  now\nhere  ', picture)];
  const first = withRow(live, row(1, 'user', '  now here  ', picture));
  assert.deepEqual(keys(first), ['seq-1@1', 'local']);
  const next = withRow(first, row(2, 'user', 'now\nhere', picture));
  assert.deepEqual(keys(next), ['seq-1@1', 'seq-2@2', 'local']);
  const all = withRow(next, row(3, 'user', '  now\nhere  ', picture));
  assert.deepEqual(keys(all), ['seq-1@1', 'seq-2@2', 'local@3']);
  assert.deepEqual(texts(all), ['  now here  ', 'now\nhere', '  now\nhere  ']);
});

test('an exact multiline send with a file and picture is claimed once, only with the same attachments', () => {
  const text = '  one\ntwo  ';
  const file = {id: 'f', name: 'notes.txt', size: '1KB'};
  const held = {images: ['p'], files: [file]};
  const live = [user('local', text, held)];
  const other = withRow(live, row(1, 'user', text, {...held, files: [{...file, name: 'other.txt'}]}));
  assert.deepEqual(keys(other), ['seq-1@1', 'local']);
  const stored = row(2, 'user', text, held);
  const both = withRow(other, stored);
  assert.deepEqual(keys(both), ['seq-1@1', 'local@2']);
  assert.deepEqual(both[1], user('local', text, {...held, seq: 2, at: ROW_AT}));
  assert.equal(withRow(both, stored), both);
});

test('unchanged: a row already shown, one bubble, a joined run, the last message alone, no match', () => {
  const live = [user('u', 'hi', {seq: 1}), said('a', 'Hello'), said('b', 'there')];
  assert.equal(withRow(live, row(1, 'user', 'hi')), live, 'a seq the page holds changes nothing');
  assert.deepEqual(keys(withRow([said('a', 'Hello  there\n')], row(2, 'assistant', 'Hello there'))), ['a@2'], 'white space is not compared');
  assert.deepEqual(keys(withRow(live, row(2, 'assistant', 'Hello\n\nthere'))), ['u@1', 'a@2', 'b@2']);
  assert.deepEqual(keys(withRow(live, row(2, 'assistant', 'there'))), ['u@1', 'a', 'b@2'], 'the older recorder kept only the last message');
  assert.deepEqual(keys(withRow(live, row(2, 'assistant', 'Goodbye'))), ['u@1', 'a', 'b', 'seq-2@2']);
  assert.deepEqual(keys(withRow(live, row(2, 'user', 'Hello'))), ['u@1', 'a', 'b', 'seq-2@2'], 'a row claims its own role only');
});

test('unchanged: the same words twice are claimed in order, and pictures alone claim by their pictures', () => {
  const twice = [user('u1', 'ok'), said('a', 'Sure.'), user('u2', 'ok')];
  const first = withRow(twice, row(1, 'user', 'ok'));
  assert.deepEqual(keys(withRow(first, row(3, 'user', 'ok'))), ['u1@1', 'a', 'u2@3']);
  const pics = [user('p1', '', {images: ['x']}), user('p2', '', {images: ['y']})];
  const claimed = withRow(pics, row(4, 'user', '', {images: ['y'], imageKinds: ['image/png']}));
  assert.deepEqual(keys(claimed), ['p1', 'p2@4']);
  assert.deepEqual(claimed[1].imageKinds, ['image/png']);
  assert.equal(flat(' a\n\tb '), 'ab');
});

const report = () => [user('u', 'Make it', {seq: 1}), said('a', 'Report ready.')];
const pdf = {id: 'f', name: 'report.pdf', size: '2KB'};
test('the live reply keeps its key and words and gets the stored PDF', () => {
  const after = withRow(report(), row(2, 'assistant', 'Report ready.', {files: [pdf]}));
  assert.deepEqual(keys(after), ['u@1', 'a@2']);
  assert.equal(after[1].text, 'Report ready.');
  assert.deepEqual(after[1].files, [pdf]);
});
test('the live reply gets the picture and its name from the stored row', () => {
  const after = withRow(report(), row(2, 'assistant', 'Report ready.', {images: ['p'], imageNames: ['chart.png']}));
  assert.deepEqual(keys(after), ['u@1', 'a@2']);
  assert.deepEqual(after[1].images, ['p']);
  assert.deepEqual(after[1].imageNames, ['chart.png']);
});
test('one row for two live messages puts the PDF on the first alone', () => {
  const after = withRow([...report(), said('b', 'And a summary.')], row(2, 'assistant', 'Report ready.\n\nAnd a summary.', {files: [pdf]}));
  assert.deepEqual(keys(after), ['u@1', 'a@2', 'b@2']);
  assert.deepEqual(texts(after), ['Make it', 'Report ready.', 'And a summary.']);
  assert.deepEqual(after.map((b) => b.files), [undefined, [pdf], undefined]);
});
test('the same stored reply with its PDF replayed again leaves the list alone', () => {
  const stored = row(2, 'assistant', 'Report ready.', {files: [pdf]});
  const after = withRow(report(), stored);
  assert.deepEqual(keys(after), ['u@1', 'a@2']);
  assert.equal(withRow(after, stored), after);
});
test('when the row adds words only the added bubble carries its PDF', () => {
  const after = withRow(report(), row(2, 'assistant', 'Report ready.\n\nAnd a summary.', {files: [pdf]}));
  assert.deepEqual(keys(after), ['u@1', 'a@2', 'seq-2@2']);
  assert.deepEqual(texts(after), ['Make it', 'Report ready.', 'And a summary.']);
  assert.deepEqual(after.map((b) => b.files), [undefined, undefined, [pdf]]);
});
test('a row with words alone adds no attachment fields to the live reply', () => {
  const after = withRow(report(), row(2, 'assistant', 'Report ready.'));
  assert.deepEqual(keys(after), ['u@1', 'a@2']);
  for (const field of ['files', 'images', 'imageNames']) assert.equal(Object.hasOwn(after[1], field), false, field);
});
test('the real hook: after reconnect the live reply gets its PDF once', async (t) => {
  const h = await harness(t, {auto: false});
  h.reopen();
  h.stored({seq: 1, role: 'user', source_markdown: 'Make it', inserted_at: AT, metadata: {}});
  assert.deepEqual(keys(h.view().bubbles), ['seq-1@1']);
  h.say('turn_started');
  h.say('text_delta', {native: {delta: 'Report ready.'}});
  h.textEnds();
  h.say('turn_completed');
  const live = h.view();
  assert.deepEqual(h.replies(live), ['Report ready.']);
  const reply = live.bubbles[1];
  assert.equal(reply.files, undefined);
  h.drop(); h.reopen();
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Report ready.', inserted_at: ROW_AT, metadata: {},
    attachments: [{id: 'f', media_type: 'application/pdf', byte_size: 2000, name: 'report.pdf'}]});
  const after = h.view();
  assert.deepEqual(h.replies(after), ['Report ready.@2']);
  assert.deepEqual(keys(after.bubbles), ['seq-1@1', `${reply.key}@2`]);
  assert.deepEqual(after.bubbles[1].files?.map((f) => f.id), ['f']);
});

// Stand-in React with hook slots that keep their values, memos and effects across renders, so the hook
// runs as a mounted component: an effect runs after its render when its deps changed, its cleanup first.
const REACT = `
  const slots = []
  let index = 0, effects = []
  export function reset() { for (const s of slots) s?.cleanup?.(); slots.length = 0 }
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  export function render(f) { index = 0; effects = []; const out = f(); for (const run of effects) run(); return out }
  export function useState(initial) {
    const i = index++
    if (!(i in slots)) { const box = {value: initial}; box.set = (v) => { box.value = typeof v === 'function' ? v(box.value) : v }; slots[i] = box }
    return [slots[i].value, slots[i].set]
  }
  export function useRef(v) { const i = index++; if (!(i in slots)) slots[i] = {current: v}; return slots[i] }
  export function useCallback(f, deps) { const i = index++; if (!(i in slots) || !same(slots[i].deps, deps)) slots[i] = {f, deps}; return slots[i].f }
  export function useEffect(f, deps) {
    const i = index++
    const was = slots[i]
    if (was && deps && same(was.deps, deps)) return
    slots[i] = {deps, cleanup: was?.cleanup}
    effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = f() })
  }
`;
const API = 'export const answerApproval = () => { throw Error("unexpected API call") }; export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval';

test('the real hook: a reply around an Allow is shown once after the stream opens again and its rows are replayed', async (t) => {
  const stubs = {react: REACT, './api': API};
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
      if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
      return next(name, context);
    },
    load(url, context, next) {
      if (!url.endsWith('/chat/useConversation.ts?allow')) return next(url, context);
      const source = readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.DEV', 'false');
      return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source)};
    },
  });
  t.after(() => hooks.deregister());
  const {render, reset} = await import('react');
  const frames = new Map();
  let frame = 0;
  const streams = [];
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {localStorage: {getItem: () => null, setItem: () => {}}}),
    document: Object.assign(new EventTarget(), {hidden: false, visibilityState: 'visible'}),
    requestAnimationFrame: (f) => (frames.set(++frame, f), frame),
    cancelAnimationFrame: (id) => frames.delete(id),
    EventSource: class extends EventTarget {
      static CLOSED = 2;
      readyState = 1;
      constructor(url) { super(); this.url = url; streams.push(this); }
      close() { this.readyState = 2; }
    },
  });
  t.after(() => {
    try { reset(); }
    finally { for (const k of ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventSource']) delete globalThis[k]; }
  });
  // This test has its own React, so it needs a separate module from the shared harness above.
  const {useConversation} = await import('../app/src/chat/useConversation.ts?allow');
  const answers = [];
  const transport = {events: () => '/events', send: assert.fail, upload: assert.fail, choose: assert.fail, answer: async (...a) => (answers.push(a), {answered: true})};
  const view = () => {
    for (let n = 0; frames.size && n < 50; n++) { const due = [...frames.values()]; frames.clear(); due.forEach((f) => f(0)); }
    return render(() => useConversation('session', transport));
  };
  const stream = () => streams[0]; // only the original stream carries live events
  const say = (kind, more = {}) => stream().dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})}));
  const stored = (r) => stream().dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  const textEnds = () => say('item_completed', {native: {params: {item: {type: 'text'}}}});
  const shown = (h) => h.bubbles.map((b) => (b.answered ? `card:${b.answered.decision}` : `${b.role}:${b.text}${b.seq === undefined ? '' : `@${b.seq}`}`));
  const ROWS = [
    {seq: 1, role: 'user', source_markdown: 'Tidy the folder', inserted_at: AT, metadata: {}},
    {seq: 2, role: 'approval', source_markdown: 'Bash', inserted_at: AT, metadata: {request_id: 'ap-1', tool_name: 'Bash', input: {command: 'ls'}, approval_status: 'allowed'}},
    {seq: 3, role: 'assistant', source_markdown: 'I will look first.\n\nDone: three files.', inserted_at: ROW_AT, metadata: {}},
  ];

  view();
  stream().onopen();
  stored(ROWS[0]);
  assert.deepEqual(shown(view()), ['user:Tidy the folder@1']);
  assert.equal(streams.length, 1);
  say('turn_started');
  assert.equal(streams.length, 2, 'the opening row alone calls for one question lookup');
  streams[1].onerror(); // no help from that read
  assert.equal(streams[1].readyState, EventSource.CLOSED);
  say('text_delta', {native: {delta: 'I will look first.'}});
  textEnds();
  say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'ls'}}});
  const asking = view();
  assert.equal(asking.ask?.id, 'ap-1');
  assert.deepEqual([asking.ask.answering, answers, shown(asking)], [null, [], ['user:Tidy the folder@1', 'assistant:I will look first.']]);
  await asking.answer('allow');
  assert.deepEqual(answers, [['session', 'ap-1', 'allow']]);
  assert.equal(view().ask?.answering, 'allow');
  say('control_completed', {native: {operation: 'answer_approval'}});
  assert.equal(view().ask, null);
  say('text_delta', {native: {delta: 'Done: three files.'}});
  textEnds();
  say('turn_completed');
  const live = ['user:Tidy the folder@1', 'assistant:I will look first.', 'card:allow', 'assistant:Done: three files.'];
  assert.deepEqual(shown(view()), live);

  // The stream drops and the browser opens it again; Barkpark replays the stored rows.
  stream().readyState = 0;
  stream().onerror();
  assert.equal(view().ready, false);
  stream().readyState = 1;
  stream().onopen();
  ROWS.forEach(stored);
  const after = view();
  assert.equal(after.ready, true);
  assert.deepEqual(shown(after), ['user:Tidy the folder@1', 'assistant:I will look first.@3', 'card:allow', 'assistant:Done: three files.@3']);
  assert.equal(after.bubbles.filter((b) => b.key === 'seq-3').length, 0, 'the reply is not added a second time');
  assert.equal(streams.length, 2, 'neither the Allow nor the reconnect needed another read');
});
