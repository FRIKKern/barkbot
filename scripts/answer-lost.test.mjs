// An answer the page cannot confirm (app/src/chat/useConversation.ts). The card can be answered again.
// Only the stored row tells which answer won. Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {rest} from '../app/src/chat/bot-busy.ts';
import {keepPicks, readPicks} from '../app/src/chat/askPicks.ts';
import {AT, harness, REACT} from './lib/conversation-hook.mjs';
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

for (const pick of ['choice', 'allow', 'deny']) {
  const choice = pick === 'choice', firstPick = choice ? 'slate' : pick;
  const other = choice ? 'flint' : pick === 'allow' ? 'deny' : 'allow';
  const payload = (value) => choice ? {'Which stone?': value} : value;
  const press = (p, value = firstPick) => choice ? p.h.view().choose(payload(value)) : p.h.view().answer(value);
  const state = (p) => [p.open(), p.line(), p.got.length];
  const cards = (p) => p.h.view().bubbles.flatMap((b) => b.answered ? [b.answered.decision ?? b.answered.label] : []);
  const retryLine = 'Barkpark could not confirm your answer. If the card is still here, answer again.';
  const unconfirmed = async (t) => {
    const p = await asked(t, pick), accepted = p.say;
    try {
      p.say = async () => ({notDelivered: true});
      assert.deepEqual(state(p), [['ask-1', null], null, 0]);
      assert.deepEqual(cards(p), []);
      const first = press(p);
      assert.deepEqual(state(p), [['ask-1', pick], null, 1]);
      assert.deepEqual(p.got[0].slice(0, 2), ['ask-1', payload(firstPick)]);
      await first;
      assert.deepEqual(cards(p), []);
      assert.match(p.line(), /\bagain\b/);
      assert.deepEqual([p.open(), p.got.length], [['ask-1', null], 1]);
      return p;
    } finally { p.say = accepted; }
  };
  const confirm = (p, winner) => {
    const reads = p.h.streams.length;
    assert.deepEqual(cards(p), []);
    p.over();
    assert.deepEqual(state(p), [null, null, 2]);
    assert.deepEqual(cards(p), [], 'completion alone cannot identify the answer');
    assert.equal(p.h.streams.length, reads + 1);
    const metadata = choice
      ? {approval_status: 'allowed', tool_name: 'AskUserQuestion', input: STONE, answers: payload(winner)}
      : {approval_status: winner === 'allow' ? 'allowed' : 'denied', tool_name: 'Bash', input: {command: 'ls'}};
    p.h.streams[reads].dispatchEvent(p.h.row({seq: 1, role: choice ? 'question' : 'approval', inserted_at: AT,
      metadata: {request_id: 'ask-1', ...metadata}}));
    assert.deepEqual(cards(p), [winner]);
    assert.deepEqual(state(p), [null, null, 2]);
  };
  test(`${pick}: one retry line goes on the next press and the row confirms the answer`, async (t) => {
    const p = await unconfirmed(t);
    assert.deepEqual(state(p), [['ask-1', null], retryLine, 1]);
    const retry = press(p);
    assert.deepEqual(state(p), [['ask-1', pick], null, 2]);
    assert.deepEqual(p.got[1].slice(0, 2), ['ask-1', payload(firstPick)]);
    await retry;
    assert.deepEqual(state(p), [['ask-1', pick], null, 2]);
    confirm(p, firstPick);
  });
  for (const winner of [firstPick, other]) test(`${pick}: after a different second press only the row can confirm ${winner}`, async (t) => {
    const p = await unconfirmed(t);
    const retry = press(p, other);
    assert.deepEqual(state(p), [['ask-1', choice ? 'choice' : other], null, 2]);
    assert.deepEqual(p.got[1].slice(0, 2), ['ask-1', payload(other)]);
    confirm(p, winner);
    await retry;
    assert.deepEqual(cards(p), [winner]);
    assert.deepEqual(state(p), [null, null, 2]);
  });
  test(`${pick}: Listen again cannot restore a retry line after the card was pressed again`, async (t) => {
    const p = await unconfirmed(t);
    p.down();
    assert.match(p.pass(2000).error, RECONNECTING);
    assert.deepEqual([p.open(), p.got.length, cards(p)], [['ask-1', null], 1, []]);
    const retry = press(p);
    assert.deepEqual(state(p), [['ask-1', pick], null, 2]);
    await retry;
    assert.deepEqual(state(p), [['ask-1', pick], null, 2]);
    const stopped = p.stop();
    assert.deepEqual(state(p), [['ask-1', pick], STOPPED, 2]);
    assert.deepEqual([stopped.stopped, stopped.ready, stopped.relistened], [true, false, 0]);
    const reads = p.h.streams.length;
    stopped.listen();
    assert.equal(p.h.streams.length, reads + 1);
    assert.equal(p.line(), 'Listening for replies again…');
    const back = p.up();
    assert.deepEqual([back.stopped, back.ready, back.relistened], [false, true, 1]);
    assert.deepEqual(state(p), [['ask-1', pick], null, 2]);
    assert.deepEqual(cards(p), []);
  });
  test(`${pick}: without a second press the line returns on reconnect and goes with the card`, async (t) => {
    const p = await unconfirmed(t);
    assert.equal(p.line(), retryLine);
    p.down();
    assert.match(p.pass(2000).error, RECONNECTING);
    p.up();
    assert.deepEqual(state(p), [['ask-1', null], retryLine, 1]);
    p.over();
    assert.deepEqual(state(p), [null, null, 1]);
    assert.deepEqual(cards(p), []);
  });
  test(`${pick}: a late 503 after confirmation cannot reopen the card or ask for a retry`, async (t) => {
    const p = await asked(t, pick), accepted = p.say;
    try {
      p.say = async () => ({notDelivered: true});
      assert.deepEqual(state(p), [['ask-1', null], null, 0]);
      assert.deepEqual(cards(p), []);
      const first = press(p);
      assert.deepEqual(state(p), [['ask-1', pick], null, 1]);
      assert.deepEqual(cards(p), []);
      p.over();
      assert.deepEqual(state(p), [null, null, 1]);
      assert.deepEqual(cards(p), [firstPick]);
      await first;
      assert.deepEqual(state(p), [null, null, 1]);
      assert.deepEqual(cards(p), [firstPick]);
    } finally { p.say = accepted; }
  });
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

for (const prior of [false, true]) test(`another tab's Allow is confirmed before our Deny is refused${prior ? ' after a previous run failed' : ''}`, async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const held = Promise.withResolvers(), answers = [], sent = [];
  const h = await harness(t, {
    auto: false,
    send: async (session, words) => { sent.push([session, words]); return {accepted: true}; },
    answer: async (session, id, pick) => {
      answers.push([session, id, pick]);
      await held.promise;
      if (h.db.some((r) => r.metadata.request_id === id && r.metadata.approval_status === 'allowed')) throw new Error('already answered');
      return {answered: true};
    },
  });
  const state = () => {
    const v = h.view();
    return [v.ask && [v.ask.id, v.ask.answering], v.error, typeof v.retry, v.ready, v.turn().going];
  };
  h.reopen(); h.fleet('idle');
  assert.deepEqual(state(), [null, null, 'undefined', true, false]);
  assert.deepEqual([sent, answers, h.db, h.view().bubbles], [[], [], [], []]);
  assert.equal(await h.view().send('List the folder'), null);
  assert.deepEqual(sent, [['session', 'List the folder']]);
  h.fleet('blocked');
  h.say('turn_started');
  const old = 'The previous process stopped';
  if (prior) {
    h.say('process_failed', {error: old});
    assert.deepEqual(state(), [null, old, 'function', true, false]);
    // The first event heard of the next run is its ask, without turn_started.
  }
  const tool = {tool_name: 'Bash', input: {command: 'ls'}};
  h.say('approval_requested', {approval_id: 'ask-1', native: tool});
  assert.deepEqual(state(), [['ask-1', null], prior ? old : null, prior ? 'function' : 'undefined', true, false]);
  assert.deepEqual([answers, h.db], [[], []]);
  const press = h.view().answer('deny');
  try {
    assert.deepEqual(state(), [['ask-1', 'deny'], null, 'undefined', true, false]);
    assert.deepEqual(answers, [['session', 'ask-1', 'deny']]);
    // The other tab wins. Only the stored row names the decision, not the live confirmation.
    h.keep({seq: 2, role: 'approval', inserted_at: AT, metadata: {...tool, request_id: 'ask-1', approval_status: 'allowed'}});
    h.fleet('working');
    h.say('control_completed', {native: {operation: 'answer_approval'}});
    assert.deepEqual(state(), [null, null, 'undefined', true, false]);
    assert.deepEqual(h.db.map((r) => [r.metadata.request_id, r.metadata.approval_status]), [['ask-1', 'allowed']]);
    held.resolve();
    await press;
    assert.deepEqual(state(), [null, 'Your answer did not reach the bot: already answered', 'undefined', true, false]);
    assert.deepEqual(answers, [['session', 'ask-1', 'deny']]);
    assert.deepEqual(sent, [['session', 'List the folder']]);
  } finally {
    held.resolve();
    h.db.length = 0;
    await press;
  }
});

test('a failed run without a message to send again still reports a refused Deny', async (t) => {
  const p = await asked(t, 'leave'), say = p.say, held = Promise.withResolvers();
  const state = () => [p.open(), p.line(), typeof p.h.view().retry, p.got.length];
  assert.deepEqual(state(), [['ask-1', null], null, 'undefined', 0]);
  assert.deepEqual(p.h.view().bubbles, []);
  let press;
  try {
    p.say = () => held.promise;
    press = p.h.view().answer('deny');
    assert.deepEqual(state(), [['ask-1', 'deny'], null, 'undefined', 1]);
    assert.deepEqual(p.got[0].slice(0, 2), ['ask-1', 'deny']);
    p.tell('process_failed', {error: 'The process stopped'});
    assert.deepEqual(state(), [null, 'The process stopped', 'undefined', 1]);
    held.reject(new Error('ask canceled'));
    await press;
    assert.deepEqual(state(), [null, 'Your answer did not reach the bot: ask canceled', 'undefined', 1]);
  } finally {
    p.say = say;
    held.resolve({answered: true});
    await press;
  }
});

for (const decision of ['deny', 'allow']) for (const when of ['before', 'after', 'just after']) {
  test(`${decision} refused ${when} the process fails: Send again keeps the words and files`, async (t) => {
    t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
    const held = Promise.withResolvers(), answers = [], sent = [];
    const h = await harness(t, {
      auto: false,
      send: async (session, words, files) => { sent.push([session, words, structuredClone(files)]); return {accepted: true}; },
      answer: (session, id, pick) => { answers.push([session, id, pick]); return held.promise; },
    });
    const words = 'Compare the picture with my notes', failure = 'The process stopped';
    const post = ['session', words, [{id: 'picture', name: 'tree.png'}, {id: 'notes', name: 'notes.txt'}]];
    const state = () => {
      const v = h.view();
      return [v.ask && [v.ask.id, v.ask.answering], v.error, typeof v.retry, v.ready, v.turn().going];
    };
    h.reopen(); h.fleet('idle');
    assert.deepEqual(state(), [null, null, 'undefined', true, false]);
    assert.deepEqual([sent, answers, h.view().bubbles], [[], [], []]);
    assert.equal(await h.view().send(words, [
      {id: 'picture', name: 'tree.png', data: ''}, {id: 'notes', name: 'notes.txt', file: true, size: '25B', data: ''},
    ]), null);
    assert.deepEqual(sent, [post]);
    h.fleet('blocked');
    h.say('turn_started');
    h.say('approval_requested', {approval_id: 'ask-1', native: {tool_name: 'Bash', input: {command: 'ls'}}});
    assert.deepEqual(state(), [['ask-1', null], null, 'undefined', true, false]);
    assert.deepEqual(answers, []);
    const press = h.view().answer(decision);
    const refuse = async () => { held.reject(new Error('ask canceled')); await press; };
    const failed = [null, failure, 'function', true, false];
    try {
      assert.deepEqual(state(), [['ask-1', decision], null, 'undefined', true, false]);
      assert.deepEqual(answers, [['session', 'ask-1', decision]]);
      if (when === 'before') {
        await refuse();
        assert.deepEqual(state(), [['ask-1', null], 'Your answer did not reach the bot: ask canceled', 'undefined', true, false]);
      }
      h.say('process_failed', {error: failure});
      if (when === 'just after') await refuse(); // no render between the two events
      assert.deepEqual(state(), failed, 'the card has gone and the failed run offers Send again');
      if (when === 'after') await refuse();
      assert.deepEqual(state(), failed, 'a late refusal cannot replace the failure or remove Send again');
      h.fleet('unknown');
      t.mock.timers.tick(rest(h.view().turn().endedAt));
      assert.equal(rest(h.view().turn().endedAt), 0);
      assert.deepEqual(state(), failed);
      assert.deepEqual(sent, [post], 'no automatic retry');
      await h.view().retry();
      assert.deepEqual(sent, [post, post]);
      assert.deepEqual(answers, [['session', 'ask-1', decision]]);
      assert.deepEqual(state(), [null, null, 'undefined', true, false]);
    } finally {
      held.resolve({answered: true});
      await press;
    }
  });
}

// The conversation has stopped listening: only Listen again (beside that line), the tab shown again or a reload hears more.
const STOPPED = 'The conversation stopped listening for replies. Listen again, or reload the page to hear them.';
const TRYING = 'Listening for replies again…';
const STILL = 'The conversation is still not listening for replies. Listen again, or reload the page to hear them.';

async function loseChoice(p, expected) {
  const say = p.say;
  assert.deepEqual([p.open(), p.got], [['ask-1', null], []]);
  try {
    p.say = lost;
    await p.press();
  } finally { p.say = say; }
  assert.deepEqual(p.got.map(call => call.slice(0, 2)), [['ask-1', {'Which stone?': 'slate'}]]);
  assert.deepEqual([p.open(), p.line()], [['ask-1', null], expected]);
}

function listenOnce(p) {
  const v = p.h.view(), before = p.h.streams.length;
  assert.deepEqual([v.stopped, v.ready, v.trying, typeof v.listen, v.relistened], [true, false, false, 'function', 0]);
  v.listen();
  const busy = p.h.view();
  assert.deepEqual(p.h.streams.slice(before).filter(s => s.onopen).map(s => s.readyState), [0], 'one new connection');
  assert.deepEqual([busy.trying, typeof busy.listen, busy.ready], [true, 'function', false]);
  return busy.error;
}

function refuseListen(p) {
  const v = p.shut();
  assert.deepEqual([v.stopped, v.ready, v.trying, typeof v.listen, v.relistened], [true, false, false, 'function', 0]);
  return v.error;
}

test('a failed Listen again keeps the lost answer and unlocked choice until the next try opens', async t => {
  const p = await asked(t, 'choice');
  assert.equal(p.stop().error, STOPPED);
  await loseChoice(p, `${LOST} ${STOPPED}`);
  const busy = listenOnce(p);
  assert.equal(refuseListen(p), `${LOST} ${STILL}`);
  assert.deepEqual([busy, p.open(), p.got.length], [`${LOST} ${TRYING}`, ['ask-1', null], 1]);
  assert.equal(listenOnce(p), `${LOST} ${TRYING}`);
  const back = p.up();
  assert.deepEqual([back.error, back.ready, back.stopped, back.trying, back.listen, back.relistened], [null, true, false, false, undefined, 1]);
  assert.deepEqual([p.open(), p.got.length], [['ask-1', null], 1]);
});

test('two failed Listen again presses keep one warning and never repeat the choice', async t => {
  const p = await asked(t, 'choice');
  assert.equal(p.stop().error, STOPPED);
  await loseChoice(p, `${LOST} ${STOPPED}`);
  const first = [listenOnce(p), refuseListen(p), p.open(), p.got.length];
  const second = [listenOnce(p), refuseListen(p), p.open(), p.got.length];
  const expected = [`${LOST} ${TRYING}`, `${LOST} ${STILL}`, ['ask-1', null], 1];
  assert.deepEqual([first, second], [expected, expected]);
  assert.equal(listenOnce(p), `${LOST} ${TRYING}`);
  assert.equal(p.up().error, null);
  assert.equal(p.got.length, 1);
});

test('the choice goes during Listen again and a refusal cannot bring its warning back', async t => {
  const p = await asked(t, 'choice');
  assert.equal(p.stop().error, STOPPED);
  await loseChoice(p, `${LOST} ${STOPPED}`);
  assert.equal(listenOnce(p), `${LOST} ${TRYING}`);
  assert.deepEqual(p.open(), ['ask-1', null]);
  p.h.fleet('working');
  p.h.fleet('idle');
  assert.equal(p.open(), null);
  assert.deepEqual([p.line(), p.h.view().trying], [TRYING, true]);
  assert.deepEqual([refuseListen(p), p.open(), p.got.length], [STILL, null, 1]);
});

test('giving up the five automatic tries also keeps an already lost answer', async t => {
  const p = await asked(t, 'choice');
  assert.equal(p.line(), null);
  await loseChoice(p, LOST);
  const v = p.stop();
  assert.deepEqual([v.error, v.stopped, p.open(), p.got.length], [`${LOST} ${STOPPED}`, true, ['ask-1', null], 1]);
  assert.equal(listenOnce(p), `${LOST} ${TRYING}`);
  assert.equal(p.up().error, null);
  assert.equal(p.got.length, 1);
});

test('control: without a lost answer Listen again reports a refusal and can be pressed again', async t => {
  const p = await asked(t, 'choice');
  assert.equal(p.stop().error, STOPPED);
  assert.equal(listenOnce(p), TRYING);
  assert.equal(refuseListen(p), STILL);
  assert.equal(listenOnce(p), TRYING);
  const back = p.up();
  assert.deepEqual([back.error, back.ready, back.relistened, back.listen, p.open(), p.got], [null, true, 1, undefined, ['ask-1', null], []]);
});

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

test('picks survive Send, failure on the same card and a reload', async (t) => {
  const p = await pages(t, {keepPicks, readPicks, toBox: () => {}});
  const questions = ['Which bag?', 'Which shoes?'].map((question) => ({question, header: null, multi: false, options: [{label: 'red'}, {label: 'blue'}]}));
  const said = [], props = {id: 'ask-1', sessionId: 's', bot: 'Ada', questions, locked: false, onChoose: (a) => said.push(a)};
  const of = (v, name) => v.all.filter((x) => x.props?.className === name);
  const check = (v, marks, locked, disabled) => {
    const choices = of(v, 'ask-choice'), send = of(v, 'ask-allow');
    assert.deepEqual(choices.map(x => x.props['aria-pressed']), marks);
    assert.deepEqual(of(v, 'ask-question').map(x => x.props.disabled), [locked, locked]);
    assert.deepEqual(send.map(x => x.props.disabled), [disabled]);
    return {choices, send: send[0]};
  };
  window.sessionStorage = storage();
  try {
    let card = await p.mount('components/Cards.tsx');
    check(card.draw(props), [false, false, false, false], false, true).choices[1].props.onClick({detail: 1});
    check(card.draw(), [false, true, false, false], false, true).choices[2].props.onClick({detail: 1});
    const PICKED = {'Which bag?': ['blue'], 'Which shoes?': ['red']}, both = [false, true, true, false];
    const {send} = check(card.draw(), both, false, false);
    assert.deepEqual([said, readPicks('ask-1', 's')], [[], PICKED], 'control');
    send.props.onClick({detail: 1});
    check(card.draw({locked: true}), both, true, true);
    const posted = [{'Which bag?': 'blue', 'Which shoes?': 'red'}];
    assert.deepEqual([said, readPicks('ask-1', 's')], [posted, PICKED]);
    check(card.draw({locked: false}), both, false, false); // it did not go
    assert.deepEqual(readPicks('ask-1', 's'), PICKED);
    (await import('react')).reset(); card = await p.mount('components/Cards.tsx');
    check(card.draw(props), both, false, false);
    assert.deepEqual(said, posted, 'no second Send on unlock or reload');
  } finally {
    delete window.sessionStorage;
  }
});

const colours = {'Which colours?': ['Blue', 'Green']};
const question = (id, status = 'pending') => ({
  seq: 1, role: 'question', inserted_at: AT,
  metadata: {request_id: id, approval_status: status, tool_name: 'AskUserQuestion',
    input: {questions: [{question: 'Which colours?', multiSelect: true, options: ['Blue', 'Red', 'Green']}]},
    ...(status === 'allowed' ? {answers: {'Which colours?': 'Red'}} : {})},
});
function storage() {
  const data = new Map();
  return {getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k)};
}
const confirm = h => h.say('control_completed', {native: {operation: 'answer_approval'}});
const live = (h, id, input = question(id).metadata.input) => h.say('approval_requested', {approval_id: id, native: {tool_name: 'AskUserQuestion', input}});
const blank = [false, false, false], both = [true, false, true], click = b => b.onClick({detail: 1});

async function withCard(t, run, questions) {
  const held = Promise.withResolvers(), calls = [], sent = [];
  // Separate hook slots: unmounting the card must not unmount the conversation.
  // crosses loads a separate copy of the hook, independent of the earlier tests' React.
  const h = await harness(t, {auto: false, crosses: true, react: REACT + '\n// conversation',
    choose: (...args) => { calls.push(args); return calls.length === 1 ? held.promise : Promise.resolve({answered: true}); }});
  const original = {window, document};
  try {
    const page = await pages(t, {keepPicks, readPicks});
    Object.assign(globalThis, original);
    window.sessionStorage = storage();
    const card = await page.mount('components/Cards.tsx'), {reset} = await import('react');
    const replay = id => {
      const row = question(id);
      if (questions) row.metadata.input = {questions};
      h.main().dispatchEvent(h.row(row));
    };
    const visit = (session, id) => {
      reset();
      h.pick(session); h.reopen();
      const v = h.view();
      assert.deepEqual([v.ask, v.botState], [null, 'blocked'], 'the last card has gone and a stored card can show');
      replay(id);
    };
    const see = (sessionId, id, pressed, locked, disabled, count, stored = true) => {
      const {ask, choose} = h.view();
      assert.deepEqual([ask?.id, ask?.stored, ask?.answering, calls.length, sent.length], [id, stored ? true : undefined, locked ? 'choice' : null, count, count]);
      const {all} = card.draw({sessionId, id, bot: sessionId, questions: ask.questions, locked: !!ask.answering,
        onChoose: a => { sent.push(choose(a)); }});
      const of = name => all.filter(x => x.props?.className === name).map(x => x.props);
      const choices = of('ask-choice'), send = of('ask-allow');
      assert.deepEqual(choices.map(b => b['aria-pressed']), pressed);
      assert.deepEqual(choices.map(b => b.children.props.picked), pressed);
      assert.deepEqual(of('ask-question').map(q => q.disabled), questions ? questions.map(() => locked) : [locked]);
      assert.deepEqual(send.map(b => b.disabled), [disabled]);
      assert.deepEqual([sent.length, calls.length], [count, count], 'drawing the card never sends');
      return {choices, send: send[0]};
    };
    h.fleet('blocked'); h.reopen();
    assert.deepEqual([h.view().ask, h.view().botState, calls], [null, 'blocked', []]);
    await run({h, see, visit, reset, replay, calls, held, sent});
  } finally {
    try {
      held.resolve({unsure: 'test ended'});
      await Promise.all(sent);
      // The hook module survives a failed test, including any unconfirmed second Send.
      if (calls.length > 1) {
        const [session, id] = calls.at(-1);
        h.pick(session); h.reopen();
        h.main().dispatchEvent(h.row(question(id, 'canceled')));
      }
    } finally {
      Object.assign(globalThis, original);
      delete window.sessionStorage;
    }
  }
}

test('Pickup and Return keep their own Express marks across a failed Send and a bot switch until confirmed', async t => {
  const questions = ['Pickup', 'Return'].map(header => ({header, question: 'Which service?', multiSelect: false,
    options: [{label: 'Express', description: '08:00'}, {label: 'Express', description: '18:00'}]}));
  await withCard(t, async ({h, see, visit, replay, calls, held, sent}) => {
    const ada = (...args) => see('session', 'trip', ...args);
    const empty = [false, false, false, false], ab = [true, false, false, true], ba = [false, true, true, false];
    const post = ['session', 'trip', {'Which service?': 'Express'}];
    replay('trip');
    click(ada(empty, false, true, 0).choices[0]);
    click(ada([true, false, false, false], false, true, 0).choices[3]);
    click(ada(ab, false, false, 0).send);
    ada(ab, true, true, 1);
    assert.deepEqual(calls, [post]);
    visit('Bea', 'trip');
    click(see('Bea', 'trip', empty, false, true, 1).choices[1]);
    click(see('Bea', 'trip', [false, true, false, false], false, true, 1).choices[2]);
    see('Bea', 'trip', ba, false, false, 1);
    held.reject(new TypeError('Failed to fetch'));
    await sent[0];
    visit('session', 'trip');
    click(ada(ab, false, false, 1).send);
    await sent[1];
    ada(ab, true, true, 2);
    assert.deepEqual(calls, [post, post]);
    visit('Bea', 'trip');
    see('Bea', 'trip', ba, false, false, 2);
    visit('session', 'trip');
    ada(ab, true, true, 2);
    confirm(h);
    assert.deepEqual([h.view().ask, readPicks('trip', 'session'), calls], [null, {}, [post, post]]);
    visit('Bea', 'trip');
    see('Bea', 'trip', ba, false, false, 2);
    visit('session', 'next');
    see('session', 'next', empty, false, true, 2);
  }, questions);
});

for (const early of [false, true]) test(`switch during Send, return ${early ? 'before' : 'after'} failure: only another press sends both picks again`, async t => {
  await withCard(t, async ({h, see, visit, replay, calls, held, sent}) => {
    const ada = (...args) => see('session', 'q', ...args);
    replay('q');
    click(ada(blank, false, true, 0).choices[0]);
    click(ada([true, false, false], false, false, 0).choices[2]);
    const ready = ada(both, false, false, 0);
    assert.deepEqual(readPicks('q', 'session'), colours);
    click(ready.send);
    ada(both, true, true, 1);
    const post = ['session', 'q', colours];
    assert.deepEqual(calls, [post]);
    visit('Bea', 'q');
    click(see('Bea', 'q', blank, false, true, 1).choices[1]);
    see('Bea', 'q', [false, true, false], false, false, 1);
    if (early) {
      visit('session', 'q');
      ada(both, true, true, 1);
    }
    held.reject(new TypeError('Failed to fetch'));
    await sent[0];
    assert.deepEqual(calls, [post], 'no retry on failure');
    if (!early) visit('session', 'q');
    const back = ada(both, false, false, 1);
    assert.deepEqual(readPicks('q', 'Bea'), {'Which colours?': ['Red']});
    click(back.send);
    assert.deepEqual([sent.length, calls], [2, [post, post]]);
    await sent[1];
    ada(both, true, true, 2);
    assert.deepEqual(calls, [post, post]);
    assert.deepEqual(readPicks('q', 'session'), colours, 'the call alone does not close the question');
    if (early) {
      visit('Bea', 'q');
      see('Bea', 'q', [false, true, false], false, false, 2);
      visit('session', 'q');
      ada(both, true, true, 2);
    }
    assert.deepEqual(readPicks('q', 'session'), colours);
    confirm(h);
    assert.deepEqual([h.view().ask, readPicks('q', 'session')], [null, {}]);
    replay('q');
    assert.equal(h.view().ask, null, 'a late pending row cannot reopen the confirmed question');
    assert.deepEqual(readPicks('q', 'Bea'), {'Which colours?': ['Red']});
    visit('Bea', 'next');
    see('Bea', 'next', blank, false, true, 2);
  });
});

for (const batched of [false, true]) test(`a live question reusing a closed id starts blank ${batched ? 'in the same render' : 'after a stale row'}`, async t => {
  await withCard(t, async ({h, see, visit, reset, replay, calls, held, sent}) => {
    const id = batched ? 'together' : 'again', red = [false, true, false];
    const card = (marks, locked, disabled, count) => see('session', id, marks, locked, disabled, count, false);
    live(h, id);
    click(card(blank, false, true, 0).choices[0]);
    click(card([true, false, false], false, false, 0).choices[2]);
    click(card(both, false, false, 0).send);
    card(both, true, true, 1);
    const first = ['session', id, colours];
    assert.deepEqual(calls, [first]);
    if (!batched) {
      visit('Bea', id);
      see('Bea', id, blank, false, true, 1);
      visit('session', id);
      see('session', id, both, true, true, 1);
    }
    assert.deepEqual([readPicks(id, 'session'), h.view().bubbles], [colours, []]);
    confirm(h);
    assert.deepEqual(readPicks(id, 'session'), {}, 'the first question closed before its call returned');
    if (!batched) {
      assert.equal(h.view().ask, null);
      reset();
      replay(id);
      assert.equal(h.view().ask, null, 'the stored copy stays closed');
    }
    live(h, id); // even the wording and options match
    const fresh = card(blank, false, true, 1);
    assert.deepEqual(readPicks(id, 'session'), {});
    if (batched) assert.deepEqual(h.view().bubbles.map(b => b.answered?.label), ['Blue, Green']);
    click(fresh.choices[1]);
    click(card(red, false, false, 1).send);
    const second = ['session', id, {'Which colours?': ['Red']}];
    assert.deepEqual([sent.length, calls], [2, [first, second]]);
    await sent[1];
    card(red, true, true, 2);
    held.reject(new TypeError('first response lost'));
    await sent[0];
    card(red, true, true, 2);
    visit('Bea', id);
    see('Bea', id, blank, false, true, 2);
    visit('session', id);
    see('session', id, red, true, true, 2);
    assert.deepEqual(readPicks(id, 'session'), second[2]);
    confirm(h);
    assert.deepEqual([h.view().ask, readPicks(id, 'session'), calls], [null, {}, [first, second]]);
  });
});

for (const same of [true, false]) test(`a separate history read beats a live ask with ${same ? 'the same' : 'different'} words`, async t => {
  const h = await harness(t, {auto: false});
  h.fleet('blocked'); h.reopen();
  const before = h.streams.length;
  h.say('turn_started'); // no user row here, so the hook opens a second stream
  const history = h.streams.at(-1);
  assert.equal(h.streams.length, before + 1);
  assert.notEqual(history, h.main());
  assert.deepEqual([h.view().ask, h.view().bubbles], [null, []]);
  history.dispatchEvent(h.row(question('late', 'allowed')));
  assert.deepEqual(h.view().bubbles.map(b => b.answered?.label), ['Red']);
  if (same) {
    live(h, 'late');
    assert.equal(h.view().ask, null, 'the overtaken live copy stays closed');
    confirm(h);
    assert.equal(h.view().ask, null);
  }
  live(h, 'late', same ? question('late').metadata.input : STONE);
  const ask = h.view().ask;
  assert.deepEqual([ask?.id, ask?.stored, ask?.answering, ask?.questions[0].question], ['late', undefined, null, same ? 'Which colours?' : 'Which stone?']);
});

for (const status of ['allowed', 'denied', 'canceled', 'other window']) test(`${status}: close only this question, even with no local Send`, async t => {
  const h = await harness(t, {auto: false});
  window.sessionStorage = storage();
  try {
    h.fleet('blocked'); h.reopen();
    keepPicks('q', colours, 'session');
    keepPicks('q', colours, 'Bea');
    keepPicks('other', colours, 'session');
    assert.deepEqual([readPicks('q', 'session'), readPicks('q', 'Bea'), readPicks('other', 'session')], [colours, colours, colours]);
    assert.deepEqual([h.view().ask, h.view().botState, h.view().bubbles], [null, 'blocked', []]);
    if (status === 'other window') {
      h.stored(question('q'));
      assert.deepEqual([h.view().ask?.id, readPicks('q', 'session')], ['q', colours]);
      confirm(h);
    } else h.stored(question('q', status)); // returned after the question closed
    assert.deepEqual([h.view().ask, readPicks('q', 'session')], [null, {}]);
    h.stored(question('q'));
    assert.equal(h.view().ask, null);
    assert.deepEqual(h.view().bubbles.filter(b => b.answered).map(b => b.answered.label), status === 'allowed' ? ['Red'] : []);
    assert.deepEqual([readPicks('q', 'Bea'), readPicks('other', 'session')], [colours, colours]);
    h.stored({...question('other'), seq: 2});
    assert.equal(h.view().ask?.id, 'other', 'control: a different pending row does show');
  } finally {
    delete window.sessionStorage;
  }
});

// The hook and the card need independent React slots: reloading the card must leave the
// conversation running. Use the harness's separate module for unqueued message sends.
const withSendCard = (questions, queued, run) => async (t) => {
  const said = [], targets = [], first = [], removed = [], kept = new Map();
  const h = await harness(t, {
    auto: false, crosses: true, react: REACT + '\n// conversation',
    answer: async (...args) => { first.push(args); return {answered: true}; },
    choose: async (session, id, answers) => {
      said.push(answers);
      targets.push([session, id]);
      if (!queued) throw new Error('refused');
      return {answered: true};
    },
  });
  const page = {window, document};
  let p;
  try {
    p = await pages(t, {keepPicks, readPicks, toBox: () => {}});
  } finally {
    Object.assign(globalThis, page);
  }
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: Date.parse(AT)});
  try {
    h.pick('s'); h.reopen(); h.fleet('blocked'); h.say('turn_started');
    const state = () => { const a = h.view().ask; return a && [a.id, a.answering]; };
    if (queued) h.say('approval_requested', {approval_id: 'first', native: {tool_name: 'Bash', input: {command: 'ls'}}});
    live(h, 'ask-1', {questions});
    if (queued) {
      assert.deepEqual([state(), first, said], [['first', null], [], []]);
      await h.view().answer('allow');
      assert.deepEqual([state(), first, said], [['first', 'allow'], [['s', 'first', 'allow']], []]);
      confirm(h);
    }
    assert.deepEqual([state(), said], [['ask-1', null], []]);
    const choices = [], props = {id: 'ask-1', sessionId: 's', bot: 'Ada', questions: h.view().ask.questions, locked: false,
      onChoose: (a) => choices.push(h.view().choose(a))};
    window.sessionStorage = {
      getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v),
      removeItem: (k) => { removed.push(k); kept.delete(k); },
    };
    await run({t, p, props, h, state, said, choices, removed});
    assert.deepEqual(targets, said.map(() => ['s', 'ask-1']));
  } finally {
    try {
      if (queued && said.length && h.view().ask) h.stored(question('ask-1', 'canceled'));
    } finally {
      delete window.sessionStorage;
      t.mock.timers.reset();
    }
  }
};
const of = (v, name) => v.all.filter((x) => x.props?.className === name);
const on = (v) => of(v, 'ask-choice').map((x) => x.props['aria-pressed']);
const send = (v) => {
  const buttons = of(v, 'ask-allow');
  assert.deepEqual(buttons.map((b) => b.props.disabled), [false]);
  buttons[0].props.onClick({detail: 1});
};
const bags = ['Which bag?', 'Which shoes?'].map((question) => ({question, multiSelect: false, options: [{label: 'red'}, {label: 'blue'}]}));
test('a refused Send keeps both picks in flight, on reopening and after reload', withSendCard(bags, false, async ({p, props, h, state, said, choices, removed}) => {
  let card = await p.mount('components/Cards.tsx');
  const blank = card.draw(props);
  assert.deepEqual([state(), on(blank), of(blank, 'ask-allow')[0].props.disabled, choices, said], [['ask-1', null], [false, false, false, false], true, [], []]);
  of(blank, 'ask-choice')[1].props.onClick({detail: 1});
  const one = card.draw();
  assert.deepEqual([state(), on(one), of(one, 'ask-allow')[0].props.disabled, choices, said], [['ask-1', null], [false, true, false, false], true, [], []]);
  of(one, 'ask-choice')[2].props.onClick({detail: 1});
  const PICKED = {'Which bag?': ['blue'], 'Which shoes?': ['red']};
  const ready = card.draw();
  assert.deepEqual(on(ready), [false, true, true, false]);
  assert.deepEqual(readPicks('ask-1', 's'), PICKED, 'control');
  assert.deepEqual([state(), choices, said], [['ask-1', null], [], []]);
  removed.length = 0;
  send(ready);
  assert.deepEqual([state(), choices.length, removed.length], [['ask-1', 'choice'], 1, 0]);
  card.draw({locked: true});
  assert.deepEqual([said, readPicks('ask-1', 's')], [[{'Which bag?': 'blue', 'Which shoes?': 'red'}], PICKED]);
  await choices[0];
  assert.deepEqual([state(), h.view().error, said.length, removed.length], [['ask-1', null], 'Your answer did not reach the bot: refused', 1, 0]);
  const reopened = card.draw({locked: false});
  assert.deepEqual([on(reopened), of(reopened, 'ask-allow')[0].props.disabled], [[false, true, true, false], false]);
  assert.deepEqual(readPicks('ask-1', 's'), PICKED);
  (await import('react')).reset(); card = await p.mount('components/Cards.tsx');
  const back = card.draw(props);
  assert.deepEqual(on(back), [false, true, true, false], 'loaded again, they stand there');
  assert.deepEqual([of(back, 'ask-allow')[0].props.disabled, removed, said.length, choices.length], [false, [], 1, 1]);
}));

const days = [{question: 'Which days?', multiSelect: true, options: ['Mon', 'Tue']}];
for (const ms of [499, 500]) test(`Send ${ms} ms after the next card appears: ${ms < 500 ? 'ignored, picks survive remount' : 'sent once and cleared'}`,
  withSendCard(days, true, async ({t, p, props, h, state, said, choices, removed}) => {
    const picked = {'Which days?': ['Mon']}, other = {'Which days?': ['Tue']};
    keepPicks('other', other, 's'); keepPicks('ask-1', other, 'another');
    const neighbours = () => [readPicks('other', 's'), readPicks('ask-1', 'another')];
    const card = await p.mount('components/Cards.tsx'), blank = card.draw(props);
    assert.deepEqual([state(), on(blank), of(blank, 'ask-allow')[0].props.disabled, choices, said], [['ask-1', null], [false, false], true, [], []]);
    of(blank, 'ask-choice')[0].props.onClick({detail: 1});
    t.mock.timers.tick(ms);
    const ready = card.draw();
    assert.deepEqual([state(), on(ready), choices, said, readPicks('ask-1', 's')], [['ask-1', null], [true, false], [], [], picked]);
    assert.deepEqual(neighbours(), [other, other]);
    removed.length = 0;
    send(ready);
    assert.equal(choices.length, 1, 'Send reached choose');
    await choices[0];
    if (ms < 500) {
      assert.deepEqual([state(), said, on(card.draw())], [['ask-1', null], [], [true, false]]);
      t.mock.timers.tick(1);
      (await import('react')).reset();
      const back = (await p.mount('components/Cards.tsx')).draw(props);
      assert.deepEqual(on(back), [true, false], 'an ignored Send keeps Mon after remount');
      assert.deepEqual([of(back, 'ask-allow')[0].props.disabled, removed, readPicks('ask-1', 's'), said], [false, [], picked, []]);
    } else {
      assert.deepEqual([state(), said, removed.length, readPicks('ask-1', 's')], [['ask-1', 'choice'], [picked], 0, picked]);
      confirm(h);
      assert.deepEqual([state(), said, removed.length, readPicks('ask-1', 's')], [null, [picked], 1, {}]);
    }
    assert.deepEqual(neighbours(), [other, other]);
  }));
