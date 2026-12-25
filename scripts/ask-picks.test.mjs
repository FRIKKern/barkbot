// Same tab, same request id and identical questions. Only the session differs.
// The app reads these picks when mounting a card and clears them on Send.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepPicks, readPicks } from '../app/src/chat/askPicks.ts';
import { AT, harness } from './lib/conversation-hook.mjs';
import { pages } from './lib/home-page.mjs';

function tab(t) {
  const data = new Map();
  globalThis.window = { sessionStorage: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  } };
  t.after(() => { delete globalThis.window; });
  return data;
}

test('O3: the same request in a second session starts blank and Send leaves the first draft intact', t => {
  tab(t);
  const ask = '1';
  const a = { 'Which bag?': ['rucksack'] };
  const b = { 'Which bag?': ['tote'], 'Which shoes?': ['boots'] };

  keepPicks(ask, a, 'A');
  assert.deepEqual(readPicks(ask, 'A'), a);
  assert.deepEqual(readPicks(ask, 'B'), {}, 'B must not restore A’s choice');
  assert.deepEqual(readPicks('01', 'A'), {}, 'a different request in A starts blank');

  keepPicks(ask, b, 'B');
  assert.deepEqual(readPicks(ask, 'B'), b);
  assert.deepEqual(readPicks(ask, 'A'), a);
  keepPicks(ask, null, 'B');
  assert.deepEqual(readPicks(ask, 'B'), {});
  assert.deepEqual(readPicks(ask, 'A'), a);
});

test('an old request-only draft has no known owner and cannot be restored', t => {
  const data = tab(t);
  data.set('barkbot.picks.1', JSON.stringify({ 'Which bag?': ['rucksack'] }));
  assert.deepEqual(readPicks('1', 'A'), {});
  assert.deepEqual(readPicks('1', 'B'), {});
});

test('without a session the card cannot leave picks for another card', t => {
  const data = tab(t);
  keepPicks('1', { 'Which bag?': ['rucksack'] }, undefined);
  assert.equal(data.size, 0);
  assert.deepEqual(readPicks('1', undefined), {});
});

// A question where several can be picked, answered: its card stays with the chosen rows (useConversation.ts answeredCards,
// Cards.tsx AnsweredCard). The page answers with a list; Barkpark stores one string, the labels joined with ', ' in the
// order they were pressed, or the person's own words in their place (its question_answer.ex).
const several = (options, question = 'Which days?') => ({ question, multiSelect: true, options });
const DAYS = several(['Mon', 'Tue', 'Wed']);
const row = (questions, answers, status = 'allowed') => ({ seq: 2, role: 'question', source_markdown: 'AskUserQuestion', inserted_at: AT,
  metadata: { request_id: 'q-1', tool_name: 'AskUserQuestion', input: { questions }, approval_status: status, ...(answers && { answers }) } });
// Each card as its rows: 'A Mon', and own words with no letter in quotes.
const cards = h => h.view().bubbles.filter(b => b.answered).map(({ answered: a }) => [a.question, ...(a.picks ?? [a]).map(p => (p.letter === null ? `"${p.label}"` : `${p.letter} ${p.label}`))]);
async function answer(t, questions, answers) {
  const h = await harness(t, { choose: async () => ({ answered: true }) });
  h.say('approval_requested', { approval_id: 'q-1', native: { tool_name: 'AskUserQuestion', input: { questions } } });
  await h.view().choose(answers); h.view();
  h.say('control_completed', { native: { operation: 'answer_approval' } }); h.view(); h.view();
  return h;
}
async function loaded(t, questions, answers, status) {
  const h = await harness(t);
  h.stored(row(questions, answers, status)); h.view();
  return h;
}

for (const [what, options, pressed, rows] of [
  ['one picked', DAYS.options, ['Tue'], ['B Tue']],
  ['two picked, the last first: the order is the question\u2019s', DAYS.options, ['Wed', 'Mon'], ['A Mon', 'C Wed']],
  ['all picked', DAYS.options, ['Tue', 'Wed', 'Mon'], ['A Mon', 'B Tue', 'C Wed']],
  ['a comma in a label', ['Red, warm', 'Blue', 'Green'], ['Blue', 'Red, warm'], ['A Red, warm', 'B Blue']],
  ['ten rows', [...'abcdefghij'].map(x => `Choice ${x}`), [...'jihgfedcba'].map(x => `Choice ${x}`), [...'abcdefghij'].map(x => `${x.toUpperCase()} Choice ${x}`)],
]) {
  const q = several(options);
  test(`several, ${what}: the card stays once answered, and is one card when the stored answer comes`, async t => {
    const h = await answer(t, [q], { [q.question]: pressed });
    assert.deepEqual(cards(h), [[q.question, ...rows]]);
    h.stored(row([q], { [q.question]: pressed.join(', ') }));
    assert.deepEqual(cards(h), [[q.question, ...rows]]);
  });
  test(`several, ${what}: the card is there when the page is loaded again`, async t => {
    const h = await loaded(t, [q], { [q.question]: pressed.join(', ') });
    assert.deepEqual(cards(h), [[q.question, ...rows]]);
  });
}

test('several, stored words that two sets of choices could have made are shown as they are', async t => {
  const q = several(['Red', 'Blue', 'Red, Blue']);
  const h = await loaded(t, [q], { [q.question]: 'Red, Blue' });
  assert.deepEqual(cards(h), [[q.question, '"Red, Blue"']]);
});

test('several, the same choices answered here: what was pressed is known, and stays when the stored words come', async t => {
  const q = several(['Red', 'Blue', 'Red, Blue']);
  const h = await answer(t, [q], { [q.question]: ['Red, Blue'] });
  h.stored(row([q], { [q.question]: 'Red, Blue' }));
  assert.deepEqual(cards(h), [[q.question, 'C Red, Blue']]);
});

for (const [what, words] of [['alone', 'Any day but Friday'], ['after picks', 'Mon, Tue, or later'], ['that begin as a label does', 'Monday'], ['with labels and no comma', 'Mon: Tue']])
  test(`several, own words ${what}: shown whole, as written`, async t => {
    assert.deepEqual(cards(await loaded(t, [DAYS], { 'Which days?': words })), [['Which days?', `"${words}"`]]);
  });

test('a stored list is read as a list', async t => {
  assert.deepEqual(cards(await loaded(t, [DAYS], { 'Which days?': ['Wed', 'Mon'] })), [['Which days?', 'A Mon', 'C Wed']]);
});

const TWO = [DAYS, { question: 'When?', multiSelect: false, options: ['Morning', 'Evening'] }];
const TWO_CARDS = [['Which days?', 'A Mon', 'C Wed'], ['When?', 'B Evening']];
test('two questions in one ask: a card each, in their order, and no more when the stored answers come', async t => {
  const h = await answer(t, TWO, { 'Which days?': ['Wed', 'Mon'], 'When?': 'Evening' });
  assert.deepEqual(cards(h), TWO_CARDS);
  h.stored(row(TWO, { 'Which days?': 'Wed, Mon', 'When?': 'Evening' }));
  assert.deepEqual(cards(h), TWO_CARDS);
});
test('two questions in one ask, loaded again: a card each', async t => {
  assert.deepEqual(cards(await loaded(t, TWO, { 'Which days?': 'Wed, Mon', 'When?': 'Evening' })), TWO_CARDS);
});

for (const [what, answers, status] of [['nothing picked', { 'Which days?': [] }], ['an empty answer', { 'Which days?': ' ' }], ['no answer to it', {}], ['dismissed', undefined, 'denied'], ['canceled', undefined, 'canceled']])
  test(`several, ${what}: no card, as before`, async t => {
    assert.deepEqual(cards(await loaded(t, [DAYS], answers, status)), []);
  });

test('one choice: what its card is given is as before', async t => {
  const q = { question: 'When?', multiSelect: false, options: ['Morning', 'Evening'] };
  const [b] = (await loaded(t, [q], { 'When?': 'Evening' })).view().bubbles.filter(x => x.answered);
  assert.deepEqual(b.answered, { question: 'When?', letter: 'B', label: 'Evening' });
});

test('what copies or reads out the card names every chosen row', async t => {
  const [b] = (await loaded(t, [DAYS], { 'Which days?': 'Wed, Mon' })).view().bubbles.filter(x => x.answered);
  assert.deepEqual([b.answered.letter, b.answered.label], ['A, C', 'Mon, Wed']);
});

test('the answered card as drawn: a lettered row for each pick, own words with no letter, and one choice as before', async t => {
  await pages(t);
  const { AnsweredCard } = await import('../app/src/components/Cards.tsx?answered');
  // The tree as [class, ...children]; a part stood in for gives its text.
  const drawn = el => {
    if (el === null || el === undefined || el === false) return [];
    if (Array.isArray(el)) return el.flatMap(drawn);
    if (typeof el !== 'object') return [String(el)];
    if (el.type?.part) return [el.props.text];
    if (el.type === 'fragment') return drawn(el.props.children);
    if (typeof el.type === 'function') return drawn(el.type(el.props));
    return [[el.props.className ?? el.type, ...drawn(el.props.children)]];
  };
  const rowsOf = props => drawn(AnsweredCard(props))[0][1][2];
  const lettered = (letter, label) => ['qcard-row', ['ask-letter picked', letter], ['ask-choice-text', ['ask-label', label]]];
  const card = picks => rowsOf({ question: 'Which days?', letter: '', label: '', picks });
  assert.deepEqual(card([{ letter: 'A', label: 'Mon' }, { letter: 'C', label: 'Wed' }]), ['qcard-rows several', lettered('A', 'Mon'), lettered('C', 'Wed')]);
  assert.deepEqual(card([{ letter: null, label: 'Any **day**' }]), ['qcard-rows several', ['qcard-row', ['ask-choice-text', ['ask-label as-written', 'Any **day**']]]]);
  assert.deepEqual(rowsOf({ question: 'When?', letter: 'B', label: 'Evening' }), ['qcard-rows', lettered('B', 'Evening')]);
});
