// An answer to the bot that did not get there (app/src/chat/useConversation.ts): the line says so in the app's words, never the
// browser's, stands no longer than it holds, and the card is there to be answered again. Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {keepPicks, readPicks} from '../app/src/chat/askPicks.ts';
import {AT, harness} from './lib/conversation-hook.mjs';
import {pages} from './lib/home-page.mjs';

const LOST = 'The connection was lost, so your answer may not have reached the bot. If the card is still here when the connection is back, answer again.';
const RECONNECTING = /^Reconnecting to the conversation/, MAY = /^Your answer may have reached the bot \(/;
const lost = () => { throw new TypeError('Failed to fetch'); }; // what fetch does with no connection
const STONE = {questions: [{question: 'Which stone?', multiSelect: false, options: [{label: 'flint'}, {label: 'slate'}]}]};

/** The bot asks, Allow or Deny or a question, and `say` is what becomes of an answer. */
async function asked(t, kind) {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const got = [], p = {say: async () => ({answered: true})};
  const take = (...x) => { got.push(x.slice(1)); return p.say(); };
  const h = await harness(t, {auto: false, answer: async (...x) => take(...x), choose: async (...x) => take(...x)});
  h.transport.answerSignal = true;
  const main = () => h.streams.findLast((s) => s.onopen);
  const say = (k, more = {}) => { main().dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind: k, ...more})})); return h.view(); };
  const pass = (ms) => { for (let k = 0; k < ms; k += 20) { t.mock.timers.tick(20); h.view(); } return h.view(); };
  const ask = (id) => say('approval_requested', {approval_id: id, native: kind === 'choice' ? {tool_name: 'AskUserQuestion', input: STONE} : {tool_name: 'Bash', input: {command: 'ls'}}});
  Object.assign(p, {
    h, got, tell: say, pass, ask, line: () => h.view().error,
    /** The browser gives the stream up; so does the page, after five tries (`stop`). */
    shut: () => { main().readyState = 2; main().onerror(); return h.view(); },
    stop: () => { for (let i = 0; i < 6; i++) { p.shut(); pass(1000 * 2 ** i + 100); } return h.view(); },
    up: () => { main().readyState = 1; main().onopen(); return h.view(); },
    down: () => { main().readyState = 0; main().onerror(); return h.view(); },
    press: async () => { const v = h.view(); await (kind === 'choice' ? v.choose({'Which stone?': 'slate'}) : v.answer('allow')); return h.view(); },
    /** The bot's computer has an answer. */
    over: () => say('control_completed', {native: {kind: 'control_completed', operation: 'answer_approval'}}),
    open: () => { const a = h.view().ask; return a && [a.id, a.answering]; },
  });
  p.up(); h.fleet('blocked'); say('turn_started'); ask('ask-1');
  assert.deepEqual(p.open(), ['ask-1', null], 'control: the bot asks');
  return p;
}

// Drain the call's promise reactions without waiting on a press that might never settle.
const flushed = () => new Promise((done) => setImmediate(done));
for (const kind of ['leave', 'choice']) {
  const lock = kind === 'choice' ? 'choice' : 'allow';
  const row = (approval_status) => ({seq: 1, role: kind === 'choice' ? 'question' : 'approval', inserted_at: AT,
    metadata: {request_id: 'ask-1', approval_status, tool_name: kind === 'choice' ? 'AskUserQuestion' : 'Bash',
      input: kind === 'choice' ? STONE : {command: 'ls'}, answers: {'Which stone?': 'flint'}}});
  const cards = (p) => p.h.view().bubbles.filter((b) => b.answered).map(({answered: a}) => a.decision ?? a.label);
  const stored = kind === 'choice' ? 'flint' : 'deny';
  const final = row(kind === 'choice' ? 'allowed' : 'denied');
  test(`${kind}: a silent call unlocks at 80 s, only a new press sends again and only the row tells which answer won`, async (t) => {
    const p = await asked(t, kind);
    p.say = () => new Promise(() => {});
    void p.press();
    p.h.stored(row('pending'));
    t.mock.timers.tick(79_980); await flushed();
    assert.deepEqual([p.open(), p.line(), p.got.length], [['ask-1', lock], null, 1]);
    void p.press();
    t.mock.timers.tick(40); await flushed();
    assert.deepEqual([p.open(), p.line(), p.got.length], [['ask-1', null], LOST, 1]);
    assert.equal(p.got[0][2].aborted, true);
    p.say = async () => ({answered: true});
    await p.press(); await p.press();
    t.mock.timers.tick(80_020); await flushed();
    assert.deepEqual([p.open(), p.line(), p.got.length], [['ask-1', lock], null, 2]);
    const reads = p.h.streams.length;
    p.over();
    assert.deepEqual([p.open(), cards(p), p.h.streams.length], [null, [], reads + 1]);
    p.h.streams.at(-1).dispatchEvent(p.h.row(final));
    assert.deepEqual([cards(p), p.line(), p.got.length], [[stored], null, 2]);
  });
  test(`${kind}: a late response cannot replace the lost line`, async (t) => {
    const p = await asked(t, kind), held = Promise.withResolvers();
    p.say = () => held.promise;
    void p.press(); p.h.view();
    t.mock.timers.tick(80_020); await flushed();
    assert.deepEqual([p.open(), p.line()], [['ask-1', null], LOST]);
    held.resolve({unsure: 'late'}); await flushed();
    assert.deepEqual([p.open(), p.line(), p.got.length], [['ask-1', null], LOST, 1]);
  });
  test(`${kind}: a new bot waiting on the same id keeps its own lock when the first call expires`, async (t) => {
    const p = await asked(t, kind);
    p.say = () => new Promise(() => {});
    void p.press(); t.mock.timers.tick(1000);
    p.h.pick('another'); p.up(); p.tell('turn_started'); p.ask('ask-1');
    void p.press(); t.mock.timers.tick(79_020); await flushed();
    assert.deepEqual([p.open(), p.line(), p.got.length], [['ask-1', lock], null, 2]);
  });
  for (const when of ['confirmed', 'stored', 'ended', 'next ask', 'switched']) test(`${kind}: no stale warning at the deadline once ${when}`, async (t) => {
    const p = await asked(t, kind);
    p.say = () => new Promise(() => {});
    void p.press();
    assert.deepEqual(p.open(), ['ask-1', lock]);
    if (when === 'confirmed') p.h.say('control_completed', {native: {operation: 'answer_approval'}}); // no render before expiry
    if (when === 'stored') p.h.stored(final);
    if (when === 'ended') p.tell('turn_completed');
    if (when === 'next ask') { p.ask('ask-2'); p.over(); }
    if (when === 'switched') p.h.pick('another');
    t.mock.timers.tick(80_020); await flushed();
    assert.deepEqual([p.open(), p.line(), p.got.length], [when === 'next ask' ? ['ask-2', null] : null, null, 1]);
    const own = kind === 'choice' ? 'slate' : 'allow';
    assert.deepEqual(cards(p), when === 'confirmed' || when === 'next ask' ? [own] : when === 'stored' ? [stored] : []);
  });

  for (const [when, before] of [['is known to be away', 5000], ['is just lost, and the page does not know it yet', 0]]) test(`${kind}: answered while the connection ${when}: the line says so till it is back, the card stands, and the answer goes once`, async (t) => {
    const p = await asked(t, kind);
    if (before) p.down(), assert.match(p.pass(before).error, RECONNECTING, 'control');
    p.say = lost;
    await p.press();
    assert.equal(p.line(), LOST);
    if (!before) p.down();
    assert.equal(p.pass(5000).error, LOST, 'it is not written over by the one that it reconnects');
    assert.deepEqual(p.open(), ['ask-1', null], 'the card stands, and can be pressed');
    p.up();
    assert.equal(p.line(), null, 'back: the line goes by itself');
    assert.equal(p.pass(5000).error, null);
    assert.deepEqual(p.open(), ['ask-1', null], 'and the card still stands');
    p.say = async () => ({answered: true}); p.got.length = 0;
    await p.press(); await p.press();
    assert.equal(p.got.length, 1, 'answered again, it goes once');
    p.over(); assert.deepEqual([p.open(), p.line()], [null, null]);
  });
  test(`${kind}: the answer was lost on its way back, and the bot has it: the line goes with the card`, async (t) => {
    const p = await asked(t, kind); p.say = lost;
    await p.press(); assert.equal(p.line(), LOST);
    p.over(); assert.deepEqual([p.open(), p.line(), p.pass(1000).error], [null, null, null]);
  });
  test(`${kind}: the bot has the answer before the page hears that its call was lost: nothing is said`, async (t) => {
    const p = await asked(t, kind);
    let no; p.say = () => new Promise((_, n) => { no = n; });
    const sent = p.press(); await null; p.over();
    no(new TypeError('Failed to fetch')); await sent;
    assert.deepEqual([p.open(), p.line()], [null, null]);
  });
  test(`${kind}: one that may have reached the bot: that is said while its card stands, also after a drop, and goes with it`, async (t) => {
    const p = await asked(t, kind); p.say = async () => ({unsure: 'Bad Gateway'});
    await p.press(); assert.match(p.line(), MAY);
    p.down(); assert.match(p.pass(3000).error, RECONNECTING); p.up(); assert.match(p.line(), MAY);
    p.over(); assert.deepEqual([p.open(), p.line()], [null, null]);
  });
  test(`${kind}: the card goes while the connection is away: the line about it is not back with the connection`, async (t) => {
    const p = await asked(t, kind); p.say = async () => ({unsure: 'Bad Gateway'});
    await p.press(); p.down(); p.pass(3000); p.h.fleet('working'); p.h.fleet('idle'); p.up(); p.over();
    assert.deepEqual([p.open(), p.line()], [null, null]);
  });
  test(`${kind}: another card comes behind it: the line stays with its own card, and goes when the other stands`, async (t) => {
    const p = await asked(t, kind); p.say = lost;
    await p.press(); assert.equal(p.line(), LOST);
    p.ask('ask-2'); assert.deepEqual([p.open(), p.line()], [['ask-1', null], LOST]);
    // Answered in another tab: the bot's computer does not say which of the two, so the page reads the rows.
    p.over(); assert.equal(p.open()?.[0], 'ask-1');
    p.h.streams.at(-1).dispatchEvent(new MessageEvent('message', {data: JSON.stringify({seq: 1, role: kind === 'choice' ? 'question' : 'approval', source_markdown: '', inserted_at: AT, metadata: {request_id: 'ask-1', approval_status: 'allowed'}})}));
    assert.deepEqual([p.open(), p.line()], [['ask-2', null], null]);
  });
  test(`${kind}: refused for sure: that it did not reach the bot, and why, stays, also after a drop`, async (t) => {
    const p = await asked(t, kind); p.say = async () => { throw new Error('this ask is not yours'); };
    await p.press();
    const line = 'Your answer did not reach the bot: this ask is not yours';
    assert.equal(p.line(), line);
    p.down(); p.pass(3000); p.up(); assert.equal(p.line(), line);
    assert.deepEqual(p.open(), ['ask-1', null]);
  });
}

// The conversation has stopped listening: only Listen again (beside that line), the tab shown again or a reload hears more.
const STOPPED = 'The conversation stopped listening for replies. Listen again, or reload the page to hear them.';
for (const kind of ['leave', 'choice']) for (const [what, answer, own] of [['is lost', lost, LOST], ['may have reached the bot', async () => ({unsure: 'Bad Gateway'}), MAY], ['is taken', async () => ({answered: true}), null]]) {
  const stopped = async (t) => {
    const p = await asked(t, kind), says = (line) => { const v = p.h.view(); assert.deepEqual([v.error, v.stopped, typeof v.listen], [line, true, 'function']); };
    p.stop(); says(STOPPED);
    p.say = answer; await p.press();
    if (!own) says(STOPPED); else assert.match(p.line(), own === LOST ? /^The connection was lost/ : own), assert.equal(typeof p.h.view().listen, 'function');
    p.h.fleet('working'); p.h.fleet('idle'); p.pass(1000);
    assert.equal(p.open(), null, 'control: the card is gone');
    says(STOPPED);
    return {p, says};
  };
  test(`${kind}: the conversation has stopped listening, the answer ${what}, and the card goes: that it has stopped stands, with Listen again, and nothing once it listens`, async (t) => {
    const {p} = await stopped(t);
    p.h.view().listen(); assert.equal(p.line(), 'Listening for replies again…');
    p.up(); const v = p.pass(3000);
    assert.deepEqual([v.error, v.stopped, v.listen], [null, false, undefined]);
  });
  test(`${kind}: the same, and the tab is shown again: nothing old stands once it listens`, async (t) => {
    const {p} = await stopped(t);
    document.dispatchEvent(new Event('visibilitychange')); p.up();
    const v = p.pass(3000); assert.deepEqual([v.error, v.stopped, v.listen], [null, false, undefined]);
  });
  test(`${kind}: the same, and Listen again fails: it says so, and is there still`, async (t) => {
    const {p} = await stopped(t);
    p.h.view().listen(); p.h.view(); p.shut();
    const v = p.pass(1000); assert.match(v.error, /still not listening/); assert.equal(typeof v.listen, 'function');
  });
}
for (const kind of ['leave', 'choice']) test(`${kind}: answered while Listen again's try is under way, and taken: it says that it tries, and then nothing`, async (t) => {
  const p = await asked(t, kind); p.stop(); p.h.view().listen(); p.h.view();
  await p.press(); assert.equal(p.line(), 'Listening for replies again…');
  p.up(); assert.equal(p.pass(1000).error, null);
});

test('each question gives its choices shortcuts starting at A and stopping at Z', async (t) => {
  const p = await pages(t, {readPicks: () => ({}), keepPicks: () => {}});
  const card = await p.mount('components/Cards.tsx');
  const questions = [
    {question: 'Which tree?', multi: false, options: ['oak', 'elm', 'ash'].map((label) => ({label}))},
    {question: 'Which number?', multi: false, options: Array.from({length: 27}, (_, i) => ({label: String(i + 1)}))},
  ];
  const v = card.draw({id: 'ask-1', sessionId: 's', bot: 'Ada', questions, locked: false});
  const keys = v.all.filter((x) => x.props?.className === 'ask-choice').map((x) => x.props['aria-keyshortcuts']);
  assert.deepEqual(keys, ['A', 'B', 'C', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', undefined]);
});

for (const detail of [1, 0]) for (const multi of [false, true]) test(`${multi ? 'Send' : 'direct choice'} by ${detail ? 'pointer leaves text fields alone' : 'keyboard returns focus once'}`, async (t) => {
  let focused = 0;
  const p = await pages(t, {readPicks: () => ({}), keepPicks: () => {}, toBox: () => focused++});
  const card = await p.mount('components/Cards.tsx'), said = [];
  const questions = [{...STONE.questions[0], multi}];
  const view = card.draw({id: 'ask-1', sessionId: 's', bot: 'Ada', questions, locked: false, onChoose: (a) => said.push(a)});
  view.all.filter((x) => x.props?.className === 'ask-choice')[1].props.onClick({detail});
  if (multi) {
    assert.deepEqual([said, focused], [[], 0], 'picking alone leaves the focus on the card');
    const send = card.draw().all.find((x) => x.props?.className === 'ask-allow');
    assert.equal(send.props.disabled, false);
    send.props.onClick({detail});
  }
  assert.deepEqual(said, [{'Which stone?': multi ? ['slate'] : 'slate'}]);
  assert.equal(focused, detail === 0 ? 1 : 0);
});

test('picks sent with Send that did not go are kept for a reload again; while they are on their way they are not', async (t) => {
  const p = await pages(t, {keepPicks, readPicks, toBox: () => {}}), kept = new Map();
  globalThis.window.sessionStorage = {getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k)};
  const questions = ['Which bag?', 'Which shoes?'].map((question) => ({question, header: null, multi: false, options: [{label: 'red'}, {label: 'blue'}]}));
  const said = [], props = {id: 'ask-1', sessionId: 's', bot: 'Ada', questions, locked: false, onChoose: (a) => said.push(a)};
  const of = (v, name) => v.all.filter((x) => x.props?.className === name);
  const on = (v) => of(v, 'ask-choice').map((x) => x.props['aria-pressed']);
  let card = await p.mount('components/Cards.tsx');
  of(card.draw(props), 'ask-choice')[1].props.onClick({detail: 1}); of(card.draw(), 'ask-choice')[2].props.onClick({detail: 1});
  const PICKED = {'Which bag?': ['blue'], 'Which shoes?': ['red']};
  card.draw(); assert.deepEqual(readPicks('ask-1', 's'), PICKED, 'control');
  of(card.draw(), 'ask-allow')[0].props.onClick({detail: 1}); card.draw({locked: true});
  assert.deepEqual([said, readPicks('ask-1', 's')], [[{'Which bag?': 'blue', 'Which shoes?': 'red'}], {}]);
  card.draw({locked: false}); // it did not go: the card opens again
  assert.deepEqual(readPicks('ask-1', 's'), PICKED);
  (await import('react')).reset(); card = await p.mount('components/Cards.tsx');
  assert.deepEqual(on(card.draw(props)), [false, true, true, false], 'loaded again, they stand there');
});
