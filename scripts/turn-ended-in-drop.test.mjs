// A turn that ends while the conversation's stream is down (app/src/chat/useConversation.ts unseen).
// Barkpark says a turn's events only to the streams open at the time and never replays them: a
// turn_completed said during a drop is heard by no one. Before, the page that opened again kept the
// turn running: the working line stayed up for good (Activity said Working too), and the next turn's
// text was taken for a tail, so none of it landed until that turn's own end. Now the bot's state
// says it: Working in this turn, then idle with nothing of the turn heard since the drop. The turn
// ends there, as turn_completed would, and its stored rows land the reply once.
// It ends only when that reply is there: with the stream still down the line stays (from «The stream is still down» on).
// Node only: no browser, no Barkpark, no model. The real hook runs with stand-in React.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {statusLine} from '../app/src/chat/status-line.ts';

import {AT, harness, pause} from './lib/conversation-hook.mjs';

// One turn: Working, a tool, then the drop with the line up. `there`: the replies before it.
const turnThenDrop = (h) => turnThenDropAfter(h, []);
function turnThenDropAfter(h, there) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'ls', description: 'Listing the folder'}}}}});
  const before = h.view();
  assert.equal(h.line(before), 'Listing the folder', 'the working line says the tool before the drop');
  assert.deepEqual(h.replies(before), there);
  h.drop();
}

// The next turn, heard live from its start: its text lands as each message ends, not at the turn's end.
function nextTurnLive(h) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'text'}}}});
  h.say('text_delta', {native: {delta: 'Hello again.'}});
  h.textEnds();
  return h.replies(h.view());
}

test('a turn that ends while the stream is down, the fleet saying idle first: the line goes when the stream opens again, and the next turn is heard live', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  // While the stream is down the turn ends: turn_completed is said to no stream, the reply is stored, the bot goes idle.
  h.fleet('idle');
  h.reopen();
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Done: three files.', inserted_at: AT, metadata: {}});
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null, 'the working line is gone once the stream is open again and the bot is idle');
  assert.deepEqual(h.replies(after), ['Done: three files.@2'], 'the stored row is the reply, once');
  assert.deepEqual(nextTurnLive(h), ['Done: three files.@2', 'Hello again.'], 'the next turn\'s first message lands live');
});

test('a turn that ends while the stream is down, the stream opening first: the fleet\'s idle then ends it', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.reopen();
  // Still Working as far as the page knows: the turn may run on, so the line stays.
  assert.equal(h.line(h.view()), 'Listing the folder', 'the line stays while the bot is still said Working');
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Done: three files.', inserted_at: AT, metadata: {}});
  const asked = h.streams.length;
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null, 'the bot going idle with nothing of the turn heard since the drop ends it');
  assert.equal(h.streams.length, asked + 1, 'the stored rows are asked for once more, as at a tail\'s end');
  assert.deepEqual(nextTurnLive(h), ['Done: three files.@2', 'Hello again.'], 'the next turn\'s first message lands live');
});

test('control: a turn that goes on after the drop keeps its line, and ends as before', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.reopen();
  h.say('text_delta', {native: {delta: 'Still going.'}});
  // Heard again: an idle now is the usual race with turn_completed, not a missed end.
  h.fleet('idle');
  assert.notEqual(h.view().working, null, 'the line stays: the stream heard the turn after the drop');
  h.say('turn_completed');
  await pause(300);
  assert.equal(h.view().working, null, 'turn_completed ends it');
});

test('control: a bot never said Working is not judged, so a stand-in fleet that stays idle leaves the line and the ask up', async (t) => {
  const h = await harness(t);
  h.fleet('idle');
  h.say('turn_started');
  h.say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'pwd'}}});
  h.drop();
  h.reopen();
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.notEqual(after.working, null, 'the line stays');
  assert.equal(after.ask?.id, 'ap-1', 'the ask stays');
});

// ── The stream is still down when the bot goes idle: the turn is over, but its answer has not come. ──
// Before, the page ended the turn there and then: the line went, and with a first message of the turn on the
// page the status said "Ada replied", up to half a minute before the answer could come.

const says = (h) => statusLine('Ada', {ask: h.ask, working: h.working, bubbles: h.bubbles, live: true, openedAt: 0, turned: true, awaited: h.awaited}).words;
const answer = (h, seq, text) => h.stored({seq, role: 'assistant', source_markdown: text, inserted_at: AT, metadata: {}});
// A turn that says a first message, then drops.
function saidThenDrop(h) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'text'}}}});
  h.say('text_delta', {native: {delta: 'Let me look.'}});
  h.textEnds();
  h.drop();
}

test('the bot goes idle while the stream is down: nothing says it replied until the answer is there', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.fleet('idle');
  await pause(300);
  const down = h.view();
  assert.notEqual(h.line(down), null, 'the line stays while the answer has not come');
  assert.equal(says(down), 'Ada is working');
  h.reopen();
  await pause(300);
  assert.equal(says(h.view()), 'Ada is working', 'open again, the rows still on their way');
  answer(h, 2, 'Done: three files.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.equal(h.replies(after).at(-1), 'Done: three files.@2');
  assert.equal(says(after), 'Ada replied');
});

test('two drops in the same turn, the bot idle in the second', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.reopen();
  h.say('text_delta', {native: {delta: 'Half'}});
  h.drop();
  h.fleet('idle');
  await pause(300);
  assert.notEqual(h.line(h.view()), null, 'the line stays through the second drop');
  h.reopen();
  answer(h, 1, 'an old row'); // the wait is under way: 2 s from here
  await pause(1500);
  h.drop();
  await pause(1500);
  assert.notEqual(h.line(h.view()), null, 'the third drop stops that clock');
  h.reopen();
  answer(h, 2, 'Half and whole.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['Half and whole.@2']);
  assert.deepEqual(nextTurnLive(h), ['Half and whole.@2', 'Hello again.']);
});

test('a drop that never comes back: after five tries the line goes, nothing says it replied, and Listen again brings the answer', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  t.mock.timers.enable({apis: ['setTimeout']});
  h.fleet('idle');
  h.shut();
  for (const s of [1, 2, 4, 8, 16]) { t.mock.timers.tick(s * 1000); h.shut(); }
  t.mock.timers.tick(100);
  t.mock.timers.tick(140);
  const gone = h.view();
  assert.equal(gone.stopped, true, 'five tries, then it stops');
  assert.equal(gone.working, null, 'no working line for a bot that is idle');
  assert.equal(says(gone), '', 'and nobody says it replied');
  gone.listen();
  h.reopen();
  answer(h, 2, 'Done: three files.');
  h.view();
  for (const ms of [20, 100, 140]) { t.mock.timers.tick(ms); if (says(h.view()) === 'Ada replied') assert.equal(h.replies(h.view()).at(-1), 'Done: three files.@2'); }
  const after = h.view();
  assert.equal(after.working, null);
  assert.equal(h.replies(after).at(-1), 'Done: three files.@2');
  assert.equal(says(after), 'Ada replied');
});

test('a drop that never comes back, and the bot starts anew after the stop: the line is there again', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  t.mock.timers.enable({apis: ['setTimeout']});
  h.shut();
  for (const s of [1, 2, 4, 8, 16]) { t.mock.timers.tick(s * 1000); h.shut(); }
  assert.notEqual(h.line(h.view()), null, 'still Working: the line stays');
  h.fleet('idle');
  assert.equal(says(h.view()), '');
  h.fleet('working');
  const on = h.view();
  assert.equal(on.working.held, false);
  assert.equal(says(on), 'Ada is working');
});

// The clock in the test's hands: `ms` passes in steps, the page drawn after each.
function clock(t, h) {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  return (ms, each = () => {}) => { for (let left = ms; left > 0; left -= 20) { t.mock.timers.tick(Math.min(20, left)); each(h.view()); } return h.view(); };
}
const userRow = (seq, text) => ({seq, role: 'user', source_markdown: text, inserted_at: AT, metadata: {}});

test('the turn is stopped during the drop, with no answer: the line goes 2 s after the last row, and nobody says it replied', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.fleet('idle');
  const pass = clock(t, h);
  h.reopen();
  pass(1000);
  h.stored(userRow(2, 'And that one'));
  assert.notEqual(h.line(pass(1900)), null, 'the wait starts anew with each row');
  const after = pass(400);
  assert.equal(after.working, null);
  assert.equal(says(after), '');
  assert.equal(says(pass(20_000)), '');
  assert.deepEqual(nextTurnLive(h), ['Let me look.', 'Hello again.']);
});

test('a slow connection: the stream is open long before the first row, and the rows come far apart', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.fleet('idle');
  const pass = clock(t, h);
  h.reopen();
  const still = (v) => assert.equal(says(v), 'Ada is working');
  pass(8000, still);
  for (let k = 0; k < 6; k++) { h.stored(userRow(2 + k, `earlier ${k}`)); pass(1500, still); }
  answer(h, 9, 'Let me look.\n\nDone: three files.'); // the whole turn, as Barkpark stores it
  const after = pass(300, (v) => says(v) === 'Ada is working' || assert.equal(h.replies(v).at(-1), 'Done: three files.@9'));
  assert.equal(after.working, null);
  assert.equal(says(after), 'Ada replied');
});

test('the answer has come and no frame is drawn yet: nobody says it replied before it is on the page', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.fleet('idle');
  h.view();
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  h.reopen();
  answer(h, 2, 'Done: three files.');
  assert.deepEqual(h.replies(h.view({frames: false})), ['Let me look.'], 'the row waits for the frame');
  let said = 0;
  for (let k = 0; k < 30; k++) {
    t.mock.timers.tick(20);
    const v = h.view({frames: false});
    if (says(v) === 'Ada replied') said++, assert.equal(h.replies(v).at(-1), 'Done: three files.@2');
  }
  assert.ok(said > 0, 'and then it is said');
});

test('no row ever comes: the line goes after 10 s and nobody says it replied; the answer, when it comes, is said', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.fleet('idle');
  const pass = clock(t, h);
  h.reopen();
  assert.notEqual(h.line(pass(9900)), null);
  assert.equal(pass(500).working, null);
  assert.equal(says(pass(60_000)), '');
  answer(h, 2, 'Done: three files.');
  assert.equal(says(pass(100)), 'Ada replied');
});

test('rows without end: the line goes after 30 s all the same', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  const pass = clock(t, h);
  h.reopen();
  for (let k = 0; k < 29; k++) { h.stored(userRow(2 + k, `row ${k}`)); pass(1000); }
  assert.notEqual(h.line(h.view()), null);
  for (let k = 0; k < 3; k++) { h.stored(userRow(40 + k, `more ${k}`)); pass(1000); }
  assert.equal(h.view().working, null);
});

test('a message sent while the answer is still awaited: its turn is heard live, and the late answer lands too', async (t) => {
  const h = await harness(t, {send: async () => ({accepted: true})});
  turnThenDrop(h);
  h.fleet('idle');
  h.reopen();
  await h.view().send('And now?');
  h.fleet('working');
  h.say('turn_started');
  assert.equal(h.line(h.view()), '', 'a line of its own');
  h.say('item_started', {native: {params: {item: {type: 'text'}}}});
  h.say('text_delta', {native: {delta: 'Now this.'}});
  h.textEnds();
  assert.deepEqual(h.replies(h.view()), ['Now this.'], 'live');
  answer(h, 2, 'Done: three files.');
  await pause(2300);
  assert.equal(says(h.view()), 'Ada is working', 'the old turn\'s wait does not end the new one');
  h.say('turn_completed');
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['Done: three files.@2', 'Now this.'], 'the late answer above the message sent after it');
});

test('another conversation picked while the answer is awaited: the wait ends with it, and the other\'s turn is left alone', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  const pass = clock(t, h);
  h.reopen();
  answer(h, 1, 'an old row'); // the wait is 2 s from here
  h.pick('other');
  h.db.length = 0;
  h.fleet('working');
  h.reopen();
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'pwd', description: 'Looking about'}}}}});
  const asked = h.streams.length;
  const after = pass(12_000, (v) => assert.equal(h.line(v), 'Looking about'));
  assert.equal(h.streams.length, asked, 'no stream is opened for the conversation that was left');
  assert.deepEqual(after.bubbles, []);
});

// Keep the actual callback as if already queued when the old conversation
// closed. Even that last call must neither open a stream nor set another timer.
for (const [which, delay] of [
  ['history silence', 10_000], ['history retry', 1000], ['reconnect', 1000],
  ['missing reply', 10_000], ['stored reply', 20],
]) test(`leaving a conversation with a queued ${which} callback stops its reads`, async (t) => {
  const h = await harness(t, {auto: false});
  t.mock.timers.enable({apis: ['setTimeout']});
  h.reopen();
  const timers = [], later = globalThis.setTimeout;
  try {
    globalThis.setTimeout = (run, ms, ...args) => {
      timers.push({run, ms});
      return later(run, ms, ...args);
    };
    if (which === 'reconnect') h.shut();
    else if (which.startsWith('history')) {
      h.say('turn_completed'); // only the end was heard: ask for the rows
      assert.equal(h.streams.length, 2);
      if (which === 'history retry') {
        const read = h.streams[1];
        read.close();
        read.onerror();
      }
    } else {
      h.stored(userRow(1, 'How many?'));
      assert.equal(h.streams.length, 1);
      turnThenDrop(h);
      assert.equal(h.streams.length, 2);
      assert.equal(timers.filter(({ms}) => ms === 10_000).length, 1, 'only the question lookup so far');
      timers.length = 0; // count the reply timers from here, not the earlier question lookup
      h.fleet('idle');
      h.reopen();
      if (which === 'stored reply') answer(h, 2, 'Three.');
    }
    const queued = timers.filter(({ms}) => ms === delay);
    assert.equal(queued.length, 1, `one ${which} callback was scheduled`);
    h.pick(null);
    assert.ok(h.streams.length > 0);
    assert.ok(h.streams.every((s) => s.readyState === EventSource.CLOSED));
    const before = [h.streams.length, timers.length];
    queued[0].run();
    assert.deepEqual([h.streams.length, timers.length], before);
  } finally {
    globalThis.setTimeout = later;
  }
});

for (const [what, first, up] of [
  ['the bot\'s own words for the turn', (h) => h.say('status', {native: {label: 'Tidying the folder'}}), (v) => v.working?.label === 'Tidying the folder'],
  ['an ask', (h) => h.say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'pwd'}}}), (v) => v.ask?.id === 'ap-1'],
  ['a tool', (h) => h.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'ls', description: 'Listing the folder'}}}}}), (v) => v.working?.label === 'Listing the folder'],
  ['a message\'s end', (h) => h.textEnds(), (v) => v.working !== null],
  ['an older host\'s first frame', (h) => h.main().dispatchEvent(new MessageEvent('chat', {data: JSON.stringify({type: 'system', subtype: 'init'})})), (v) => v.working !== null],
  ['an older host\'s tool', (h) => h.main().dispatchEvent(new MessageEvent('chat', {data: JSON.stringify({type: 'assistant', message: {content: [{type: 'tool_use', name: 'LS', id: 'x'}]}})})), (v) => v.working?.label === 'Listing files'],
]) for (const known of ['working', null]) test(`a page opened mid-turn hears ${what} first${known ? '' : ', the bot\'s state not known yet'}, then a drop in which the turn ends: nothing of it stays up`, async (t) => {
  const h = await harness(t);
  if (known) h.fleet(known);
  first(h);
  assert.ok(up(h.view()), 'it is up');
  h.drop();
  h.fleet('idle');
  h.reopen();
  answer(h, 2, 'Done: three files.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.equal(after.ask, null);
  assert.deepEqual(h.replies(after), ['Done: three files.@2']);
});

test('the bot\'s state a little behind: a drop just as a turn starts does not end it', async (t) => {
  const h = await harness(t);
  const pass = clock(t, h); // one clock from the drop through cancellation of the reply timer
  h.fleet('working'); h.fleet('idle'); // an earlier turn
  h.say('turn_started');
  h.view();
  h.drop();
  h.reopen();
  h.stored(userRow(2, 'And now?'));
  h.fleet('working');
  assert.notEqual(h.line(pass(5000)), null, 'the bot is thinking: the line stays');
  h.fleet('idle');
  answer(h, 3, 'Now this.');
  assert.equal(says(pass(300)), 'Ada replied');
});

// Behind by both words: the turn's start is heard before the idle that was so before it, and its own Working after that. That
// Working was counted as one more turn, whose question never came, so "replied" was never said (until the next turn's end).
for (const [when, before] of [
  ['the page has just opened, its bot\'s state not told yet', () => {}],
  ['the turn before has just ended', (h) => { h.fleet('working'); h.say('turn_started'); h.say('turn_completed'); h.stored(userRow(2, 'And now?')); }],
]) for (const down of [false, true]) test(`${when}: idle and Working come ${down ? 'in the drop' : 'after the turn\'s start'}, and the answer is still said`, async (t) => {
  const h = await harness(t);
  const pass = clock(t, h);
  before(h);
  pass(20);
  h.say('turn_started');
  const late = () => { h.fleet('idle'); h.fleet('working'); };
  if (!down) late();
  h.view();
  h.drop();
  if (down) late();
  h.fleet('idle');
  assert.equal(says(pass(300)), 'Ada is working');
  h.reopen();
  answer(h, 3, 'Done: three files.');
  assert.equal(says(pass(300)), 'Ada replied');
});

test('control: a turn the bot was said to work in, then another in the same drop: nobody says it replied before the second answer', async (t) => {
  const h = await harness(t);
  const pass = clock(t, h);
  h.fleet('idle'); h.fleet('working');
  h.say('turn_started');
  h.view();
  h.drop();
  for (const s of ['idle', 'working', 'idle']) h.fleet(s), pass(100);
  h.reopen();
  answer(h, 2, 'The first.');
  assert.notEqual(says(pass(300)), 'Ada replied', 'one more turn is on its way');
  h.stored(userRow(3, 'And now?'));
  answer(h, 4, 'The second.');
  assert.equal(says(pass(300)), 'Ada replied');
});

test('a message on its way that fails for good does not hold back a turn that began meanwhile', async (t) => {
  let fail;
  const h = await harness(t, {send: () => new Promise((ok) => (fail = () => ok({failed: 'The computer is not there.'})))});
  const sent = h.view().send('One more'); // before the page hears that the bot works: after, it would not go (bot-busy.ts)
  await null; await null;
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'text'}}}});
  h.say('text_delta', {native: {delta: 'Let me look.'}});
  h.textEnds();
  h.view();
  h.view();
  h.drop();
  h.fleet('idle');
  h.reopen();
  answer(h, 2, 'Let me look.\n\nDone.');
  fail();
  await sent;
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.equal(says(after), 'Ada replied');
});

test('the same words sent twice, the first of them failing for good after its twin was stored: nothing is awaited once the answer is there', async (t) => {
  const ends = [];
  const h = await harness(t, {send: () => new Promise((ok) => ends.push(ok))});
  h.view();
  const first = h.view().send('ok');
  await null; await null; h.view();
  void h.view().send('ok');
  await null; await null; h.view();
  h.fleet('working');
  h.say('turn_started');
  h.drop();
  h.fleet('idle');
  h.reopen();
  h.stored(userRow(2, 'ok'));
  ends[0]({failed: 'The computer is not there.'}); ends[1]({accepted: true});
  await first;
  answer(h, 3, 'Done.');
  await pause(300);
  assert.equal(h.view().awaited, false);
  assert.equal(h.view().working, null);
});

test('a page that shows only the bot\'s question, then a drop in which it is over: nobody says it replied before the answer is there', async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Earlier.', inserted_at: AT, metadata: {}});
  h.say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'pwd'}}});
  h.view();
  h.drop();
  h.fleet('idle');
  assert.equal(h.view().ask, null);
  assert.equal(says(h.view()), '');
  h.reopen();
  h.stored(userRow(3, 'And that?'));
  answer(h, 4, 'Done.');
  await pause(300);
  assert.equal(says(h.view()), 'Ada replied');
});

test('your message and the turn\'s end come in one frame after a drop: the answer is still said', async (t) => {
  const h = await harness(t, {send: async () => ({accepted: true})});
  h.view();
  await h.view().send('And that one?');
  h.fleet('working');
  h.say('turn_started');
  h.view();
  h.drop();
  h.reopen();
  h.stored(userRow(2, 'And that one?'));
  h.say('turn_completed'); // no frame between
  h.fleet('idle');
  answer(h, 3, 'Done: three files.');
  await pause(300);
  assert.equal(says(h.view()), 'Ada replied');
  assert.equal(h.view().awaited, false);
});

for (const end of ['turn_completed', 'turn_failed']) test(`only the end of a turn is heard (${end}): its answer is asked for`, async (t) => {
  const h = await harness(t);
  h.keep({seq: 2, role: 'assistant', source_markdown: 'Done: three files.', inserted_at: AT, metadata: {}});
  h.say(end, {native: {}});
  await pause(300);
  assert.deepEqual(h.replies(h.view()), ['Done: three files.@2']);
});

test('a frame that is no part of the turn does not call the wait off', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  h.reopen();
  h.say('minmacs_advisory', {native: {}});
  h.say('control_completed', {native: {}});
  answer(h, 2, 'Done: three files.');
  await pause(300);
  assert.equal(h.view().working, null);
});

test('the end of a turn heard from its middle: nobody says it replied before the stored answer is there', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.reopen();
  h.say('text_delta', {native: {delta: 'the rest'}});
  const pass = clock(t, h);
  h.say('turn_completed');
  h.fleet('idle');
  const gone = pass(400);
  assert.equal(gone.working, null);
  assert.equal(says(gone), '');
  answer(h, 2, 'Done: three files.');
  assert.equal(says(pass(100)), 'Ada replied');
});

test('a question waiting through the drop stays, and one the bot no longer waits for goes', async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.say('turn_started');
  h.say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'pwd'}}});
  h.fleet('blocked');
  h.drop();
  await pause(50);
  assert.equal(h.view().ask?.id, 'ap-1', 'it stays through the drop');
  h.reopen();
  await pause(300);
  const back = h.view();
  assert.equal(back.ask?.id, 'ap-1', 'and after it');
  assert.notEqual(back.working, null);
  h.drop();
  h.fleet('idle');
  assert.equal(h.view().ask, null, 'the bot is idle: there is nothing to answer');
});

test('a new turn begun during the drop: both answers land whole, once each, and the line goes with the second', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  h.fleet('working');
  h.reopen();
  answer(h, 2, 'The first.');
  await pause(300);
  assert.notEqual(h.line(h.view()), null, 'the second turn goes on');
  h.say('text_delta', {native: {delta: 'nd.'}});
  h.textEnds();
  h.say('turn_completed');
  answer(h, 4, 'The second.');
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['The first.@2', 'The second.@4']);
});

test('a page opened in the middle of an answer, then a drop in which it ends: the line goes and the answer is there', async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.say('text_delta', {native: {delta: 'the rest'}});
  h.view();
  assert.equal(h.line(h.view()), 'Typing…');
  h.drop();
  h.fleet('idle');
  h.reopen();
  answer(h, 2, 'The start and the rest.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['The start and the rest.@2']);
});

test('the turn before it was heard live and is stored first: the line waits for this turn\'s own answer', async (t) => {
  const h = await harness(t);
  assert.deepEqual(nextTurnLive(h), ['Hello again.']);
  h.say('turn_completed');
  await pause(300);
  turnThenDropAfter(h, ['Hello again.']);
  h.fleet('idle');
  h.reopen();
  answer(h, 2, 'Hello again.');
  h.stored({seq: 3, role: 'user', source_markdown: 'And now?', inserted_at: AT, metadata: {}});
  await pause(300);
  assert.equal(says(h.view()), 'Ada is working');
  answer(h, 4, 'Now this.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['Hello again.@2', 'Now this.@4']);
});

// ── What was heard before the drop is not shown again with the stored answer (stored-row.ts unheard). ──
const TOOL = {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'ls', description: 'Listing the folder'}}}}};
const message = (h, words) => { h.say('item_started', {native: {params: {item: {type: 'text'}}}}); h.say('text_delta', {native: {delta: words}}); h.textEnds(); };

for (const [what, before, whole, shows] of [
  ['one message', (h) => message(h, 'Let me look.'), 'Let me look.\n\nDone.', ['Let me look.@2', 'Done.@2']],
  ['two messages', (h) => (message(h, 'Let me look.'), message(h, 'Found it.')), 'Let me look.\n\nFound it.\n\nDone.', ['Let me look.@2', 'Found it.@2', 'Done.@2']],
  ['two messages with a tool between them', (h) => (message(h, 'Let me look.'), h.say('item_started', TOOL), message(h, 'Found it.'), h.say('item_started', TOOL)), 'Let me look.\n\nFound it.\n\nDone.', ['Let me look.@2', 'Found it.@2', 'Done.@2']],
  ['a message and half of the next', (h) => (message(h, 'Let me look.'), h.say('item_started', {native: {params: {item: {type: 'text'}}}}), h.say('text_delta', {native: {delta: 'Found'}})), 'Let me look.\n\nFound it.', ['Let me look.@2', 'Found it.@2']],
]) for (const back of ['the stream is back', 'Listen again']) test(`${what} before the drop, ${back}: each part stands there once, in order`, async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.say('turn_started');
  before(h);
  if (back === 'Listen again') {
    t.mock.timers.enable({apis: ['setTimeout']});
    h.shut();
    for (const s of [1, 2, 4, 8, 16]) { t.mock.timers.tick(s * 1000); h.shut(); }
    h.view().listen();
  } else h.drop();
  h.fleet('idle');
  h.reopen();
  answer(h, 2, whole);
  h.view();
  if (back === 'Listen again') for (const ms of [20, 100, 140]) t.mock.timers.tick(ms);
  else await pause(300);
  const after = h.view();
  assert.deepEqual(h.replies(after), shows);
  assert.equal(after.working, null);
  assert.deepEqual(nextTurnLive(h), [...shows, 'Hello again.']);
});

test('the same on the older stream format: the turn after one whose end was missed is heard live', async (t) => {
  const h = await harness(t);
  const chat = (f) => h.main().dispatchEvent(new MessageEvent('chat', {data: JSON.stringify(f)}));
  const words = (w) => { for (const event of [{type: 'content_block_start', content_block: {type: 'text'}}, {type: 'content_block_delta', delta: {type: 'text_delta', text: w}}, {type: 'content_block_stop'}]) chat({type: 'stream_event', event}); };
  h.fleet('working');
  chat({type: 'system', subtype: 'init'});
  h.drop();
  h.fleet('idle');
  h.reopen();
  await pause(2100); // no answer comes: the page stops waiting
  h.fleet('working');
  chat({type: 'system', subtype: 'init'});
  words('Hello again.');
  assert.deepEqual(h.replies(h.view()), ['Hello again.']);
});
