// A reply around an ask, after a reconnect (app/src/chat/stored-row.ts withRow, useConversation.ts land).
// Barkpark stores a turn as one row, each model message's text a paragraph apart. A turn that asked leave
// (Allow or Deny) or a question in its middle shows its text live as two bubbles with the answered card
// between them. On the stream's next open the stored row is replayed: before, its run of live bubbles
// stopped at the card, the row matched nothing, and the whole reply was added again under the turn.
// Now the run passes over an answered card, so the row claims both bubbles and nothing is added.
// Node only: no browser, no Barkpark, no model. The last case runs the real hook with stand-in React.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import {flat, withRow} from '../app/src/chat/stored-row.ts';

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
  assert.deepEqual(keys(after), ['seq-5@5', 'u1', 'decided-ap-1', 'u2'], 'and it is older than both');
  const cardOnly = withRow([allowed('ap-1')], row(6, 'assistant', ''));
  assert.deepEqual(keys(cardOnly), ['decided-ap-1', 'seq-6@6'], 'a card has no pictures to be claimed by either');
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

test('a message sent at once as the stream is back: the first part heard before the drop still stands there once, above it', () => {
  const all = withRow([asked, said('a', 'Let me look.'), user('v', 'And now?'), said('c', 'Now this.')], row(2, 'assistant', 'Let me look.\n\nDone: three files.'));
  assert.deepEqual(keys(all), ['u@1', 'a@2', 'seq-2@2', 'v', 'c']);
  assert.equal(all[2].text, 'Done: three files.');
});

test('in doubt the whole row is added, and nothing on the page is changed', () => {
  const whole = 'Done.\n\nMore of it.';
  const doubts = {
    'the live message is of a turn after the row\'s': [asked, said('x', 'Old.', {seq: 2}), user('v', 'Again', {seq: 9}), said('a', 'Done.')],
    'the person\'s message above it is not stored yet': [asked, said('x', 'Old.', {seq: 2}), user('v', 'Again'), said('a', 'Done.')],
    'another stored reply stands above it': [asked, said('x', 'Old.', {seq: 2}), said('a', 'Done.')],
    'a stored message stands under it': [asked, said('a', 'Done.'), user('v', 'Again', {seq: 4})],
    'its words are cut in the middle': [asked, said('a', 'Do')],
    'its words end inside a paragraph': [asked, said('a', 'Done.\n\nMore')],
    'only the second message is the row\'s': [asked, said('z', 'Hm.'), said('a', 'Done.')],
    'only the first message is the row\'s': [asked, said('a', 'Done.'), said('z', 'Hm.')],
    'in another order': [asked, said('z', 'More of it.'), said('a', 'Done.')],
    'nothing above it': [said('a', 'Done.')],
  };
  for (const [why, live] of Object.entries(doubts)) {
    const after = withRow(live, row(5, 'assistant', whole));
    assert.deepEqual(after.filter((b) => b.key !== 'seq-5'), live, why);
    assert.equal(after.find((b) => b.key === 'seq-5')?.text, whole, why);
  }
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

// ── A message sent while the history is still on its way. ──
const history = [row(1, 'user', 'Tidy the folder'), row(2, 'assistant', 'Done.'), row(3, 'user', 'ok'), row(4, 'assistant', 'Good.')];
const fold = (all, rows, opened) => rows.reduce((a, r) => withRow(a, r, opened), all);

test('older messages that come late stand above the one just sent, which stays last at every step', () => {
  let all = [user('v', 'And now?')];
  for (const r of history) { all = withRow(all, r); assert.equal(all.at(-1).key, 'v', `after row ${r.seq}`); }
  assert.deepEqual(keys(all), ['seq-1@1', 'seq-2@2', 'seq-3@3', 'seq-4@4', 'v']);
  all = fold(all, [row(5, 'user', 'And now?'), row(6, 'assistant', 'Now this.')]);
  assert.deepEqual(keys(all).slice(4), ['v@5', 'seq-6@6'], 'then its own row finds it, and its answer stands under it');
});

test('its live answer stays under it while the history comes', () => {
  const all = fold([user('v', 'And now?'), said('c', 'Done.')], [...history, row(5, 'user', 'And now?'), row(6, 'assistant', 'Done.')]);
  assert.deepEqual(keys(all), ['seq-1@1', 'seq-2@2', 'seq-3@3', 'seq-4@4', 'v@5', 'c@6']);
});

test('another tab\'s message, stored between two of this page\'s, stands between them', () => {
  const all = fold([user('u', 'one'), said('a', 'First.'), user('v', 'two'), said('c', 'Second.')], [row(1, 'user', 'one'), row(2, 'assistant', 'First.'), row(3, 'user', 'other'), row(4, 'assistant', 'Other.'), row(5, 'user', 'two'), row(6, 'assistant', 'Second.')]);
  assert.deepEqual(keys(all), ['u@1', 'a@2', 'seq-3@3', 'seq-4@4', 'v@5', 'c@6']);
});

test('the same words again: an older "ok" from a stream open before the send does not take the new one', () => {
  const sentAt = Date.parse(AT), old = history.map((r) => ({...r, at: '2026-12-20T10:00:00Z'}));
  const all = fold([user('v', 'ok')], old, sentAt - 3000);
  assert.deepEqual(keys(all), ['seq-1@1', 'seq-2@2', 'seq-3@3', 'seq-4@4', 'v']);
  assert.deepEqual(keys(fold(all, [row(5, 'user', 'ok')], sentAt + 9000)).at(-1), 'v@5', 'its own row, on a later stream, does');
  assert.deepEqual(keys(withRow([user('v', 'ok')], row(5, 'user', 'ok'), sentAt - 3000)), ['v@5'], 'a row written after the send may be it, whatever the stream');
  assert.deepEqual(keys(withRow([user('v', 'ok')], {...row(5, 'user', 'ok'), at: '2026-12-20T10:00:00Z'}, sentAt - 100)), ['v@5'], 'sent as the stream opened: it may be it');
  const pic = {images: ['p1']};
  assert.deepEqual(keys(withRow([user('v', '', pic)], {...row(5, 'user', '', pic), at: '2026-12-20T10:00:00Z'}, sentAt - 3000)), ['seq-5@5', 'v'], 'a picture alone, sent again, the same');
});

test('words tidied on the way are still known: spaces, line breaks, invisible characters, a letter written another way, emoji', () => {
  for (const [sent, stored] of [['  one\r\ntwo  ', 'one\ntwo'], ['a\u200bb', 'ab'], ['cafe\u0301', 'café'], ['👩\u200d💻 hi', '👩\u200d💻 hi'], ['/compact now', '/compact now']])
    assert.deepEqual(keys(withRow([user('v', sent)], row(5, 'user', stored))), ['v@5'], JSON.stringify(sent));
  assert.deepEqual(keys(withRow([user('v', '\u200b')], row(5, 'user', '\u200d'))), ['seq-5@5', 'v'], 'nothing to see is not the same as nothing to see');
});

test('a message whose row is never known: it stays last, nothing is lost, and no answer is taken from another', () => {
  const all = fold([user('v', 'changed beyond knowing'), said('c', 'Now this.')], [...history, row(5, 'user', 'something else'), row(6, 'assistant', 'Other words.')]);
  assert.deepEqual(keys(all), ['seq-1@1', 'seq-2@2', 'seq-3@3', 'seq-4@4', 'seq-5@5', 'seq-6@6', 'v', 'c']);
});

test('a reload shows the stored rows as they are', () => {
  let all = [];
  for (const r of [row(1, 'user', 'Tidy the folder'), row(2, 'assistant', 'Let me look.\n\nDone.')]) all = withRow(all, r);
  assert.deepEqual(texts(all), ['Tidy the folder', 'Let me look.\n\nDone.']);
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

// Stand-in React with hook slots that keep their values, memos and effects across renders, so the hook
// runs as a mounted component: an effect runs after its render when its deps changed, its cleanup first.
const REACT = `
  const slots = []
  let index = 0, effects = []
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
      if (!url.endsWith('/chat/useConversation.ts')) return next(url, context);
      const source = readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.DEV', 'false');
      return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source)};
    },
  });
  t.after(() => hooks.deregister());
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
  t.after(() => { for (const k of ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventSource']) delete globalThis[k]; });
  const {render} = await import('react');
  const {useConversation} = await import('../app/src/chat/useConversation.ts');
  const answers = [];
  const transport = {events: () => '/events', send: assert.fail, upload: assert.fail, choose: assert.fail, answer: async (...a) => (answers.push(a), {answered: true})};
  const view = () => {
    for (let n = 0; frames.size && n < 50; n++) { const due = [...frames.values()]; frames.clear(); due.forEach((f) => f(0)); }
    return render(() => useConversation('session', transport));
  };
  const stream = () => streams.at(-1);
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
  say('turn_started');
  say('text_delta', {native: {delta: 'I will look first.'}});
  textEnds();
  say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'ls'}}});
  const asking = view();
  assert.equal(asking.ask?.id, 'ap-1');
  await asking.answer('allow');
  assert.deepEqual(answers, [['session', 'ap-1', 'allow']]);
  view();
  say('control_completed', {native: {operation: 'answer_approval'}});
  view();
  say('text_delta', {native: {delta: 'Done: three files.'}});
  textEnds();
  say('turn_completed');
  const live = ['user:Tidy the folder@1', 'assistant:I will look first.', 'card:allow', 'assistant:Done: three files.'];
  assert.deepEqual(shown(view()), live);

  // The stream drops and the browser opens it again; Barkpark replays the stored rows.
  stream().readyState = 0;
  stream().onerror();
  stream().onopen();
  ROWS.forEach(stored);
  const after = view();
  assert.deepEqual(shown(after), ['user:Tidy the folder@1', 'assistant:I will look first.@3', 'card:allow', 'assistant:Done: three files.@3']);
  assert.equal(after.bubbles.filter((b) => b.key === 'seq-3').length, 0, 'the reply is not added a second time');
  assert.equal(streams.length, 1, 'no second stream was needed');
});
