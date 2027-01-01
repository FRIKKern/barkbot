// Same tab, same request id and identical questions. Only the session differs.
// The app reads these picks when mounting a card and clears them when the question closes.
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

const day = (header, multi = false, question = 'Which day?', labels = ['Monday', 'Friday']) =>
  ({ header, question, multi, options: labels.map(label => ({ label })) });
const twoLeft = '2 questions still need a choice', oneLeft = '1 question still needs a choice';
const mismatch = 'Questions with the same wording need the same answer here.';

for (const [when, show] of [['after Send', answer], ['on reload', loaded]]) {
  test(`same words: Pickup and Return still identify the two answers ${when}`, async t => {
    const questions = [day('Pickup'), day('Return'), {...DAYS, header: 'Delivery'}];
    const h = await show(t, questions, {'Which day?': 'Monday', 'Which days?': when === 'on reload' ? 'Mon, Wed' : ['Mon', 'Wed']});
    const answered = h.view().bubbles.filter(b => b.answered).map(b => b.answered);
    assert.deepEqual(answered.map(a => [a.header, a.question, a.label]), [
      ['Pickup', 'Which day?', 'Monday'], ['Return', 'Which day?', 'Monday'], ['Delivery', 'Which days?', 'Mon, Wed'],
    ]);
  });
}

test('the heading stays above the chosen day while sending and on the answered card', async t => {
  const page = await pages(t);
  const card = await page.mount('components/Cards.tsx');
  const {all} = card.draw({id: 'trip', bot: 'Ada', questions: [day('Return')], locked: false, onChoose: () => {}});
  all.find(x => x.props?.className === 'ask-choice').props.onClick({detail: 1});
  const expected = ['Return', 'Which day?', 'A', 'Monday'];
  assert.deepEqual(words(card.draw({locked: true}).all[0]), expected);
  const {AnsweredCard} = await import('../app/src/components/Cards.tsx?heading');
  assert.deepEqual(words(AnsweredCard({header: 'Return', question: 'Which day?', letter: 'A', label: 'Monday'})), expected);
});

// Each read checks the whole card before handing back the controls for the next press.
async function withCard(t, questions, draft, run) {
  let reads = 0;
  const page = await pages(t, { readPicks: (...args) => { reads++; return readPicks(...args); }, keepPicks });
  const { reset } = await import('react');
  const card = await page.mount('components/Cards.tsx'), sent = [];
  const props = { id: 'trip', sessionId: 's', bot: 'Ada', questions, locked: false, onChoose: a => sent.push(a) };
  const read = (marks, lines, enabled = false) => {
    const { all } = card.draw(props);
    const byClass = name => all.filter(x => x.props?.className === name);
    const fields = byClass('ask-question'), choices = byClass('ask-choice'), send = byClass('ask-allow');
    assert.deepEqual(fields.map(x => x.props.disabled), [false, false]);
    assert.deepEqual(fields.map(x => x.props['aria-label']), questions.map(q => q.question));
    assert.deepEqual(all.filter(x => x.props && 'tag' in x.props).map(x => x.props.tag), questions.map(q => q.header));
    assert.deepEqual(choices.map(x => x.props.children.props.label), questions.flatMap(q => q.options.map(o => o.label)));
    assert.deepEqual(choices.map(x => x.props['aria-keyshortcuts']), ['A', 'B', 'A', 'B']);
    assert.deepEqual(choices.map(x => x.props['aria-pressed']), [...marks].map(c => c === '+'));
    assert.deepEqual(choices.map(x => x.props.children.props.picked), [...marks].map(c => c === '+'));
    assert.deepEqual(byClass('ask-missing').map(x => x.props.children), lines);
    assert.deepEqual(send.map(x => x.props.disabled), [!enabled]);
    assert.deepEqual(sent, []);
    return {
      pick: i => choices[i].props.onClick({ detail: 1 }),
      secondB: () => fields[1].props.onKeyDown({ key: 'b', nativeEvent: {}, preventDefault() {},
        currentTarget: { querySelectorAll: () => choices.slice(2) }, target: choices[2] }),
      send: () => send[0].props.onClick({ detail: 1 }),
    };
  };
  window.sessionStorage = window.localStorage;
  try {
    if (draft) {
      keepPicks('trip', draft, 's');
      assert.deepEqual(readPicks('trip', 's'), draft);
    }
    run(read, sent, reset, () => reads);
  } finally {
    reset();
    delete window.sessionStorage;
  }
}

test('same words: Pickup alone leaves Return blank, different days cannot go, matching days go once', t =>
  withCard(t, [day('Pickup'), day('Return')], null, (read, sent, reset) => {
    read('----', [twoLeft]).pick(0);
    read('+---', [oneLeft]);
    reset();
    read('+---', [oneLeft]).secondB();
    read('+--+', [mismatch]);
    reset();
    read('+--+', [mismatch]).pick(2);
    read('+-+-', [], true).send();
    assert.deepEqual(sent, [{ 'Which day?': 'Monday' }]);
  }));

test('same words: several picks must agree even when made in opposite orders', t =>
  withCard(t, [day('Pickup', true), day('Return', true)], null, (read, sent) => {
    read('----', [twoLeft]).pick(0);
    read('+---', [oneLeft]).pick(1);
    read('++--', [oneLeft]).pick(3);
    read('++-+', [mismatch]).pick(2);
    read('++++', [], true).pick(0);
    read('-+++', [mismatch]).pick(0);
    read('++++', [], true).send();
    assert.equal(sent.length, 1);
    assert.deepEqual(Object.keys(sent[0]), ['Which day?']);
    assert.deepEqual([...sent[0]['Which day?']].sort(), ['Friday', 'Monday']);
  }));

test('same words: a shared old pick cannot identify either heading', t =>
  withCard(t, [day('Pickup'), day('Return')], { 'Which day?': ['Friday'] }, read => read('----', [twoLeft])));

test('same words: an old pick offered only under Return leaves Pickup unanswered', t =>
  withCard(t, [day('Pickup'), day('Return', false, 'Which day?', ['Monday', 'Sunday'])],
    { 'Which day?': ['Sunday'] }, read => read('---+', [oneLeft])));

test('same words: one matching pick fits both a single choice and a pick-several', t =>
  withCard(t, [day('Pickup'), day('Return', true)], null, (read, sent) => {
    read('----', [twoLeft]).pick(3);
    read('---+', [oneLeft]).pick(1);
    read('-+-+', [], true).send();
    assert.deepEqual(sent, [{ 'Which day?': 'Friday' }]);
  }));

test('control: distinct questions keep old picks and send separate answers', t =>
  withCard(t, [day('Pickup'), day('Return', false, 'Return when?')], { 'Which day?': ['Monday'] }, (read, sent) => {
    read('+---', [oneLeft]).pick(3);
    read('+--+', [], true).send();
    assert.deepEqual(sent, [{ 'Which day?': 'Monday', 'Return when?': 'Friday' }]);
  }));

test('control: a stored typed answer to repeated pick-several questions stays as written', async t => {
  const q = several(['Monday', 'Friday'], 'Which day?');
  const h = await loaded(t, [{ ...q, header: 'Pickup' }, { ...q, header: 'Return' }], { 'Which day?': 'After lunch' });
  assert.deepEqual(cards(h), [['Which day?', '"After lunch"'], ['Which day?', '"After lunch"']]);
});

const train = 'Which train?';
const trains = [{label: 'Express', description: '08:00'}, {label: 'Express', description: '18:00'}, {label: 'Local', description: '12:00'}];
const notice = 'The bot only gets “Express”. Say which one in your next message.';

const services = multi => ['Pickup', 'Return'].map(header => ({
  header, question: 'Which service?', multi, options: trains.slice(0, 2),
}));
test('Pickup A and Return B keep separate Express marks through remount and send one name', t =>
  withCard(t, services(false), null, (read, sent, reset, reads) => {
    read('----', [twoLeft]).pick(0);
    read('+---', [oneLeft]).secondB();
    read('+--+', [], true);
    const before = reads();
    reset();
    const restored = read('+--+', [], true);
    assert.equal(reads(), before + 1);
    restored.send();
    assert.deepEqual(sent, [{ 'Which service?': 'Express' }]);
  }));

test('several: Return B first, then moving or clearing Pickup leaves Return alone', t =>
  withCard(t, services(true), null, (read, sent, reset, reads) => {
    read('----', [twoLeft]).secondB();
    read('---+', [oneLeft]).pick(0);
    read('+--+', [], true).pick(1);
    read('-+-+', [], true).pick(1);
    read('---+', [oneLeft]).pick(0);
    read('+--+', [], true);
    const before = reads();
    reset();
    const restored = read('+--+', [], true);
    assert.equal(reads(), before + 1);
    restored.send();
    assert.deepEqual(sent, [{ 'Which service?': ['Express'] }]);
  }));

// Read the text actually drawn, including letters and notes. Inline stands in for formatted text.
function words(el) {
  if (el == null || el === false) return [];
  if (Array.isArray(el)) return el.flatMap(words);
  if (typeof el !== 'object') return [String(el)];
  if (el.type?.part) return [el.props.text];
  return words(typeof el.type === 'function' ? el.type(el.props) : el.props.children);
}

async function trainCard(t, multi, options = trains, draft = {}) {
  let reads = 0;
  const p = await pages(t, {readPicks: () => { reads++; return structuredClone(draft); }, keepPicks: (_, picks) => { draft = structuredClone(picks ?? {}); }});
  const sent = [], props = {id: 'trains', sessionId: 's', bot: 'Ada', questions: [{question: train, multi, options}], locked: false, onChoose: a => sent.push(a)};
  const card = await p.mount('components/Cards.tsx');
  const open = (pressed) => {
    const {all} = card.draw(props);
    const buttons = all.filter(x => x.props?.className === 'ask-choice');
    const field = all.find(x => x.type === 'fieldset');
    const send = all.find(x => x.props?.className === 'ask-allow');
    assert.deepEqual(sent, []);
    assert.equal(field.props.disabled, false);
    assert.deepEqual(buttons.map(b => b.props['aria-keyshortcuts']), ['A', 'B', 'C']);
    assert.deepEqual(buttons.map(b => words(b)[1]), options.map(o => o.label));
    assert.deepEqual(buttons.map(b => b.props['aria-pressed']), pressed);
    const letters = buttons.map(b => {
      const choice = b.props.children;
      const letter = choice.type(choice.props).props.children[0];
      return [letter.props.children, letter.props.className];
    });
    assert.deepEqual(letters, pressed.map((on, i) => ['ABC'[i], on ? 'ask-letter picked' : 'ask-letter']));
    assert.equal(!!send, multi);
    assert.equal(send?.props.disabled, multi ? !pressed.includes(true) : undefined);
    return {buttons, send, letter(key) {
      let prevented = false;
      field.props.onKeyDown({key, nativeEvent: {}, currentTarget: {querySelectorAll: () => buttons}, target: buttons[0], preventDefault: () => { prevented = true; }});
      assert.equal(prevented, true);
    }};
  };
  return {open, sent, reads: () => reads, locked: () => words(card.draw({locked: true}).all[0])};
}

const direct = [undefined, undefined, undefined];
test('before choosing, each shared name explains what reaches the bot and each button has its own key', async t => {
  const {buttons} = (await trainCard(t, false)).open(direct);
  assert.deepEqual(buttons.map(words), [['A', 'Express', '08:00 — ' + notice], ['B', 'Express', '18:00 — ' + notice], ['C', 'Local', '12:00']]);
  assert.ok(buttons.every(b => b.key != null));
  assert.equal(new Set(buttons.map(b => b.key)).size, 3);
});

for (const by of ['click', 'letter']) test(`B by ${by} sends the name and immediately shows it without A or either time`, async t => {
  const c = await trainCard(t, false);
  const start = c.open(direct);
  assert.deepEqual(words(start.buttons[1]).slice(0, 2), ['B', 'Express']);
  if (by === 'click') start.buttons[1].props.onClick({detail: 1});
  else start.letter('b');
  assert.deepEqual(c.sent, [{[train]: 'Express'}]);
  assert.deepEqual(c.locked(), [train, 'Express']);
});

test('a unique name beside shared names still answers as C', async t => {
  const c = await trainCard(t, false);
  const {buttons} = c.open(direct);
  assert.deepEqual(words(buttons[2]), ['C', 'Local', '12:00']);
  buttons[2].props.onClick({detail: 1});
  assert.deepEqual(c.sent, [{[train]: 'Local'}]);
  assert.deepEqual(c.locked(), [train, 'C', 'Local']);
});

test('three distinct names keep their notes, shortcuts and chosen letter', async t => {
  const c = await trainCard(t, false, [trains[0], {...trains[1], label: 'Sleeper'}, trains[2]]);
  const start = c.open(direct);
  assert.deepEqual(start.buttons.map(words), [['A', 'Express', '08:00'], ['B', 'Sleeper', '18:00'], ['C', 'Local', '12:00']]);
  start.letter('b');
  assert.deepEqual(c.sent, [{[train]: 'Sleeper'}]);
  assert.deepEqual(c.locked(), [train, 'B', 'Sleeper']);
});

// Send from a fresh card at each stopping point. C keeps Send available even when Express is off.
const local = [false, false, true], withA = [true, false, true], withB = [false, true, true];
const both = ['Local', 'Express'];
function sendPicks(c, pressed, labels) {
  c.open(pressed).send.props.onClick({detail: 1});
  assert.deepEqual(c.sent, [{[train]: labels}]);
}
async function pickLocal(t, options) {
  const c = await trainCard(t, true, options);
  c.open([false, false, false]).buttons[2].props.onClick({detail: 1});
  return c;
}
async function pickA(t) {
  const c = await pickLocal(t);
  c.open(local).buttons[0].props.onClick({detail: 1});
  return c;
}
async function moveToB(t) {
  const c = await pickA(t);
  c.open(withA).letter('b');
  return c;
}
test('several: C then A sends Local and Express once', async t => {
  sendPicks(await pickA(t), withA, both);
});
test('several: A then B moves the mark and still sends Express once', async t => {
  sendPicks(await moveToB(t), withB, both);
});
test('several: with no other pick, A then B keeps Send available for Express', async t => {
  const c = await trainCard(t, true);
  c.open([false, false, false]).buttons[0].props.onClick({detail: 1});
  c.open([true, false, false]).buttons[1].props.onClick({detail: 1});
  sendPicks(c, [false, true, false], ['Express']);
});
test('several: A then B then B clears Express and still sends Local', async t => {
  const c = await moveToB(t);
  c.open(withB).buttons[1].props.onClick({detail: 1});
  sendPicks(c, local, ['Local']);
});
test('several: A twice clears Express and still sends Local', async t => {
  const c = await pickA(t);
  c.open(withA).buttons[0].props.onClick({detail: 1});
  sendPicks(c, local, ['Local']);
});
test('several: moving to B keeps Express ahead of a later pick', async t => {
  const c = await trainCard(t, true);
  c.open([false, false, false]).buttons[0].props.onClick({detail: 1});
  c.open([true, false, false]).letter('c');
  c.open(withA).buttons[1].props.onClick({detail: 1});
  sendPicks(c, withB, ['Express', 'Local']);
});
test('several: only B is marked after remount, then A moves the mark and B moves it back', async t => {
  const c = await pickLocal(t);
  const {reset} = await import('react');
  try {
    c.open(local).letter('b');
    c.open(withB);
    const before = c.reads();
    reset();
    const restored = c.open(withB);
    assert.equal(c.reads(), before + 1);
    restored.buttons[0].props.onClick({detail: 1});
    c.open(withA).buttons[1].props.onClick({detail: 1});
    sendPicks(c, withB, both);
  } finally {
    reset();
  }
});

test('several: an old draft lights both rows and sends the shared name once', async t => {
  const c = await trainCard(t, true, trains, {[train]: [...both]});
  sendPicks(c, [true, true, true], both);
});
test('several: A clears both lit rows in an old draft', async t => {
  const c = await trainCard(t, true, trains, {[train]: [...both]});
  c.open([true, true, true]).buttons[0].props.onClick({detail: 1});
  sendPicks(c, local, ['Local']);
});
test('several: B clears both lit rows in an old draft', async t => {
  const c = await trainCard(t, true, trains, {[train]: [...both]});
  c.open([true, true, true]).letter('b');
  sendPicks(c, local, ['Local']);
});
test('several: distinct names stay independent and send in press order', async t => {
  const c = await pickLocal(t, [trains[0], {...trains[1], label: 'Sleeper'}, trains[2]]);
  c.open(local).letter('a');
  c.open(withA).buttons[1].props.onClick({detail: 1});
  c.open([true, true, true]).letter('a');
  sendPicks(c, withB, ['Local', 'Sleeper']);
});

for (const multiSelect of [false, true]) {
  const questions = [{question: train, options: trains, multiSelect}];
  const expected = [[train, '"Express"', ...(multiSelect ? ['C Local'] : [])]];
  test(`shared name after confirmation, multiSelect=${multiSelect}`, async t => {
    const sent = [], h = await harness(t, {choose: async (session, id, a) => { sent.push([session, id, structuredClone(a)]); }});
    h.say('approval_requested', {approval_id: 'q-1', native: {tool_name: 'AskUserQuestion', input: {questions}}});
    const v = h.view(), answers = {[train]: multiSelect ? ['Local', 'Express'] : 'Express'};
    assert.deepEqual([v.ask.id, v.ask.answering, v.ask.questions[0].options, cards(h), sent], ['q-1', null, trains, [], []]);
    await v.choose(structuredClone(answers));
    assert.deepEqual(sent, [['session', 'q-1', answers]]);
    assert.deepEqual([h.view().ask.answering, cards(h)], ['choice', []]);
    h.say('control_completed', {native: {operation: 'answer_approval'}});
    h.view(); h.view();
    assert.deepEqual(cards(h), expected);
    assert.deepEqual(sent, [['session', 'q-1', answers]]);
  });
  test(`shared name on a fresh page, multiSelect=${multiSelect}`, async t => {
    const h = await harness(t);
    assert.deepEqual(cards(h), []);
    h.stored(row(questions, {[train]: multiSelect ? 'Local, Express' : 'Express'}));
    h.view();
    assert.deepEqual(cards(h), expected);
  });
}
