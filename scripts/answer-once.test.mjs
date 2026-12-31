// An answer stands on the page once (app/src/chat/stored-row.ts, useConversation.ts), whatever a person sends and whenever
// the connection goes: first the cases that doubled it, one by one, then many random stories of the same things together.
// In the stories the stand-in Barkpark keeps a queue of messages, answers one at a time, stores an answer as one row when its
// turn is over, says a turn's events only to the streams open at the time, and sends stored rows only as a stream opens.
// Told too: what a screen reader hears of it. STORIES=<n> runs more, SEED=<n> one alone with its story.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {once, remember, statusLine} from '../app/src/chat/status-line.ts';
import {NO_TURN} from '../app/src/chat/run-failure.ts';
import {closed, withCards, withHeard, withRow} from '../app/src/chat/stored-row.ts';
import {findText, foldText} from '../app/src/components/findText.ts';
import {AT, harness} from './lib/conversation-hook.mjs';

const text = {native: {params: {item: {type: 'text'}}}};
const paragraphs = (s) => s.split('\n\n').map((p) => p.trim()).filter(Boolean);

const cardRow = (seq, id, command, status = 'allowed') => ({seq, role: 'approval', source_markdown: 'Bash', inserted_at: AT, metadata: {request_id: id, tool_name: 'Bash', input: {command}, approval_status: status}});
const said1 = (b) => (b.answered ? `[${b.answered.detail ?? b.answered.label}]` : b.role === 'user' ? `> ${b.text}` : b.text);

// ── One case at a time ──
const page = async (t, {crosses = true} = {}) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const h = await harness(t, {crosses, auto: false, send: async () => ({accepted: true}), answer: async () => ({}), choose: async () => ({})});
  const rows = [], main = () => h.streams.findLast((s) => s.onopen);
  let heard = 0;
  const feed = (s, r) => s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  const say = (kind, more = {}) => main().dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})}));
  const p = {
    h, say, rows,
    keep: (role, words, at = AT) => { rows.push({seq: rows.length + 1, role, source_markdown: words, inserted_at: at, metadata: {}}); },
    open: () => { const s = main(); s.readyState = 1; s.onopen(); },
    replay: () => { for (const r of rows.slice(heard)) feed(main(), r); heard = rows.length; h.view(); },
    drop: () => { const s = main(); s.readyState = 0; s.onerror(); h.view(); },
    begin: () => { h.fleet('working'); say('turn_started'); h.view(); },
    part: (w) => { say('item_started', text); say('text_delta', {native: {delta: w}}); say('item_completed', text); h.view(); },
    end: (words) => { p.keep('assistant', words); h.fleet('idle'); say('turn_completed'); p.pass(500); },
    // Stopped by the person: what it had said is stored, as an answer is.
    stop: (words) => { if (words) p.keep('assistant', words); h.fleet('idle'); say('turn_interrupted'); p.pass(500); },
    // Time passes; the page's own ask for the rows is answered with all of them, but for the next `refuse`, which are refused.
    refuse: 0, refused: 0,
    pass: (ms) => { for (let k = 0; k < ms; k += 20) { t.mock.timers.tick(20); for (const s of h.streams) if (!s.onopen && s.readyState === 0) { if (p.refuse > 0) { p.refuse--; p.refused++; s.readyState = 2; s.onerror?.(); } else { s.readyState = 1; for (const r of rows) feed(s, r); } } h.view(); } },
    send: async (w) => { await h.view().send(w); p.keep('user', w); h.view(); },
    card: (id, command) => { rows.push(cardRow(rows.length + 1, id, command)); },
    // An Allow given here, and taken by the bot's computer.
    allow: async (id, command) => { say('approval_requested', {approval_id: id, native: {tool_name: 'Bash', input: {command}}}); await h.view().answer('allow'); h.view(); say('control_completed', {native: {operation: 'answer_approval'}}); h.view(); h.view(); },
    shown: () => h.view().bubbles.map(said1),
  };
  return p;
};
const again = (p) => { p.drop(); p.pass(500); p.open(); p.replay(); p.pass(20_000); return p.shown(); };

test('a message sent while the bot answers: the answer around it stays as it was heard, also after the next reconnect', async (t) => {
  const p = await page(t); p.open();
  await p.send('Tidy my folder'); p.begin(); p.part('Let me look.');
  await p.send('And be careful'); p.part('Three files, all tidy.'); p.end('Let me look.\n\nThree files, all tidy.');
  p.begin(); p.part('I was.'); p.end('I was.');
  const live = ['> Tidy my folder', 'Let me look.', '> And be careful', 'Three files, all tidy.', 'I was.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('two messages sent while the bot answers, and a drop before it is done: each answer once, in order', async (t) => {
  const p = await page(t); p.open();
  await p.send('one'); p.begin(); p.part('First.');
  await p.send('two'); await p.send('three'); p.drop();
  p.keep('assistant', 'First.\n\nThe rest of it.'); p.keep('assistant', 'Second.'); p.pass(2000); p.open(); p.replay();
  p.part('Third.'); p.end('Third.'); p.pass(20_000);
  const live = ['> one', 'First.', 'The rest of it.', '> two', '> three', 'Second.', 'Third.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('words that wait for the stream go as it opens, before its rows: the cut answer gets only its rest, above them', async (t) => {
  const p = await page(t); p.open();
  await p.send('Tidy my folder'); p.begin(); p.part('Let me look.'); p.drop();
  p.keep('assistant', 'Let me look.\n\nAll tidy.'); p.h.fleet('idle'); p.pass(3000); p.open();
  await p.h.view().send('Thanks'); p.replay(); p.keep('user', 'Thanks'); p.pass(3000);
  const live = ['> Tidy my folder', 'Let me look.', 'All tidy.', '> Thanks'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('a message sent just as a cut turn ends: the same', async (t) => {
  const p = await page(t); p.open();
  await p.send('Tidy my folder'); p.begin(); p.part('Let me look.'); p.drop(); p.pass(500); p.open(); p.replay();
  p.part('All tidy.'); p.keep('assistant', 'Let me look.\n\nAll tidy.'); p.h.fleet('idle'); p.say('turn_completed');
  await p.send('Thanks'); p.pass(3000);
  assert.deepEqual(p.shown(), ['> Tidy my folder', 'Let me look.', 'All tidy.', '> Thanks']);
});

// turns.ts imports the regular conversation module. Load it without the crossing-send stub used by the other cases.
const readFile = {native: {params: {item: {type: 'tool_use', id: 'read', name: 'Read', input: {file_path: 'notes.txt'}}}}};

test('Turns: a question from the phone gets its own time and gives no tools to the previous question', async (t) => {
  const p = await page(t, {crosses: false});
  const {turns} = await import('../app/src/chat/turns.ts');
  const activity = () => {
    const {bubbles, tools, working} = p.h.view();
    return turns(bubbles, tools, new Date(), !!working && !working.ended).shown.map(({words, took, tools}) => [words, took, tools]);
  };
  const at = (minutes) => new Date(Date.parse(AT) + minutes * 60_000).toISOString();
  const earlier = ['Here', 'replied in 1m 0s', null];
  p.keep('user', 'Here'); p.keep('assistant', 'Hello.', at(1)); p.open(); p.replay();
  t.mock.timers.tick(60 * 60_000);
  p.keep('user', 'From the phone', at(60)); p.begin(); p.say('item_started', readFile);
  p.pass(500);
  assert.deepEqual(activity(), [['From the phone', 'Working', null], earlier]);
  t.mock.timers.tick(59_500);
  p.part('There.'); p.keep('assistant', 'There.', at(61)); p.h.fleet('idle'); p.say('turn_completed'); p.pass(500);
  assert.deepEqual(activity(), [['From the phone', 'replied in 1m 0s', null], earlier]);
  const all = ['> Here', 'Hello.', '> From the phone', 'There.'];
  assert.deepEqual(p.shown(), all);
  assert.deepEqual(again(p), all);
});

test('a phone question cannot be read but the whole reply is heard: one try and no error after 40 s', async (t) => {
  const p = await page(t); p.open(); p.refuse = Infinity;
  p.keep('user', 'From the phone'); p.begin(); p.pass(100);
  p.part('Here.'); p.end('Here.'); p.pass(40_000);
  assert.deepEqual([p.shown(), p.refused, p.h.view().error], [['Here.'], 1, null]);
});

test('a phone question lookup leaves the retry for an earlier missing reply alive', async (t) => {
  const p = await page(t); p.keep('user', 'First'); p.open(); p.replay();
  p.part('the end.'); p.keep('assistant', 'Beginning and the end.'); p.h.fleet('idle');
  p.refuse = 2; p.say('turn_completed'); p.pass(400);
  assert.equal(p.refused, 1, 'the earlier reply was heard only in part and its first read failed');
  p.keep('user', 'From the phone'); p.begin(); p.pass(100);
  p.part('Here.'); p.end('Here.'); p.pass(200); // 1.2 s since the first read, only 0.8 s since the second
  assert.equal(p.refused, 2);
  assert.deepEqual(p.shown(), ['> First', 'Beginning and the end.', '> From the phone', 'Here.']);
  assert.equal(p.h.view().error, null);
});

test('a phone question read after the live reply ends does not hold back “replied” while the fleet still says working', async (t) => {
  const p = await page(t); p.open(); p.keep('user', 'From the phone'); p.begin();
  p.part('Here.'); p.keep('assistant', 'Here.'); p.say('turn_completed'); p.pass(500);
  const v = p.h.view();
  assert.deepEqual(p.shown(), ['> From the phone', 'Here.']);
  assert.equal(statusLine('Ada', {...v, live: true, openedAt: 0, turned: true}).words, 'Ada replied');
  const streams = p.h.streams.length;
  p.h.fleet('idle'); p.pass(500);
  assert.equal(p.h.streams.length, streams);
});

// Seeing the same bubbles after a replay proves little unless the rows really came.
const checkRows = (stream, expected, read) => {
  const seen = [];
  const record = (e) => seen.push(JSON.parse(e.data).seq);
  stream.addEventListener('message', record);
  try {
    read();
    assert.ok(seen.length);
    assert.deepEqual(seen, expected);
  } finally {
    stream.removeEventListener('message', record);
  }
};
const phoneRows = (p, expected) => {
  const lookup = p.h.streams.at(-1);
  assert.equal(lookup.readyState, 0);
  checkRows(lookup, expected, () => p.pass(20)); // one tick feeds the pending stream and draws its frame
  assert.equal(lookup.readyState, 1);
};

for (const phone of [false, true]) test(`phone lookup: a live reply to the ${phone ? 'phone' : 'laptop'} stays above the next phone question`, async (t) => {
  const p = await page(t); p.open();
  assert.equal(p.h.view().ready, true);
  assert.deepEqual(p.shown(), []);
  if (phone) p.keep('user', 'one');
  else await p.send('one');
  assert.deepEqual(p.shown(), phone ? [] : ['> one']);
  p.begin();
  if (phone) phoneRows(p, [1]);
  assert.deepEqual(p.shown(), ['> one']);
  p.part('First.'); p.end('First.');
  assert.deepEqual(p.shown(), ['> one', 'First.']);
  const first = p.h.view().bubbles[1];
  assert.equal(first.seq, undefined);
  const streams = p.h.streams.length;
  p.keep('user', 'phone'); p.begin(); p.part('Second.');
  assert.equal(p.h.streams.length, streams + 1);
  assert.deepEqual(p.shown(), ['> one', 'First.', 'Second.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['First.', 'Second.']);
  phoneRows(p, [1, 2, 3]);
  const all = ['> one', 'First.', '> phone', 'Second.'];
  assert.equal(p.h.view().working.ended, undefined);
  assert.deepEqual(p.shown(), all);
  assert.equal(p.h.view().bubbles[1].key, first.key);
  assert.deepEqual(p.h.replies(p.h.view()), ['First.@2', 'Second.']);
  p.end('Second.');
  assert.deepEqual(p.shown(), all);
  assert.equal(p.h.streams.length, streams + 1);
  checkRows(p.h.main(), [1, 2, 3, 4], () => assert.deepEqual(again(p), all));
  assert.deepEqual(p.h.replies(p.h.view()), ['First.@2', 'Second.@4']);
});

for (const early of [true, false]) test(`phone lookup: a row arriving ${early ? 'before' : 'after'} exit without a result supplies just the missing text`, async (t) => {
  const p = await page(t); p.open();
  const main = p.h.main();
  const chat = (frame) => main.dispatchEvent(new MessageEvent('chat', {data: JSON.stringify(frame)}));
  assert.deepEqual(p.shown(), []);
  p.keep('user', 'Ready?'); p.h.fleet('working');
  chat({type: 'system', subtype: 'init'});
  chat({type: 'stream_event', event: {type: 'content_block_start', content_block: {type: 'text'}}});
  chat({type: 'stream_event', event: {type: 'content_block_delta', delta: {type: 'text_delta', text: 'Checking.'}}});
  chat({type: 'stream_event', event: {type: 'content_block_stop'}});
  assert.deepEqual(p.shown(), ['Checking.']);
  p.keep('assistant', 'Checking.\n\nAll set.');
  if (early) phoneRows(p, [1, 2]);
  assert.deepEqual(p.shown(), early ? ['> Ready?', 'Checking.'] : ['Checking.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['Checking.']);
  assert.equal(p.h.view().working.ended, undefined);
  main.dispatchEvent(new Event('exit'));
  assert.equal(p.h.view().working.ended, true);
  if (!early) phoneRows(p, [1, 2]);
  assert.deepEqual(p.shown(), ['> Ready?', 'Checking.', 'All set.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['Checking.@2', 'All set.@2']);
  assert.equal(p.h.streams.length, 2);
});

for (const early of [true, false]) test(`phone lookup: the stored reply comes ${early ? 'before' : 'after'} the live end and Find counts it once`, async (t) => {
  const p = await page(t); p.open();
  const streams = () => p.h.streams.map((s) => s.readyState);
  const hits = () => p.h.view().bubbles.flatMap((b) => [...findText(foldText(b.text), foldText('All set').text)]).length;
  assert.deepEqual(streams(), [1]);
  assert.deepEqual(p.shown(), []);
  assert.equal(hits(), 0);
  p.keep('user', 'Ready?'); p.begin(); p.part('All set.');
  assert.deepEqual(p.shown(), ['All set.']);
  assert.equal(hits(), 1);
  const live = p.h.view().bubbles[0];
  assert.equal(live.seq, undefined);
  assert.deepEqual(streams(), [1, 0]);
  p.keep('assistant', 'All set.');
  const lookup = () => {
    phoneRows(p, [1, 2]);
    assert.deepEqual(streams(), [1, 1]);
    assert.equal(p.shown()[0], '> Ready?');
  };
  if (early) lookup();
  assert.equal(p.h.view().working.ended, undefined);
  const during = p.h.replies(p.h.view());
  p.h.fleet('idle');
  assert.deepEqual(p.h.replies(p.h.view()), ['All set.']);
  p.say('turn_completed');
  assert.equal(p.h.view().working.ended, true);
  if (!early) {
    assert.deepEqual(p.shown(), ['All set.']);
    assert.deepEqual(p.h.replies(p.h.view()), ['All set.']);
    lookup();
  }
  const both = ['> Ready?', 'All set.'];
  assert.equal(hits(), 1);
  assert.deepEqual(p.shown(), both);
  assert.deepEqual(during, ['All set.'], 'the live bubble still had no stored number before the end');
  assert.deepEqual(p.h.view().bubbles.map((b) => [b.key, b.seq]), [['seq-1', 1], [live.key, 2]]);
  assert.deepEqual(streams(), [1, 1]);
  checkRows(p.h.main(), [1, 2], () => assert.deepEqual(again(p), both));
  assert.equal(hits(), 1);
});

test('phone lookup: a late row claims its reply while the next turn is still running', async (t) => {
  const p = await page(t); p.open(); p.keep('user', 'Ready?'); p.begin(); p.part('All set.');
  p.keep('assistant', 'All set.'); p.h.fleet('idle'); p.say('turn_completed');
  assert.deepEqual(p.shown(), ['All set.']);
  assert.equal(p.h.view().working.ended, true);
  assert.deepEqual(p.h.streams.map((s) => s.readyState), [1, 0]);
  assert.equal(p.h.view().ready, true);
  await p.send('Next?'); p.begin(); p.part('Checking.');
  assert.deepEqual(p.shown(), ['All set.', '> Next?', 'Checking.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['All set.', 'Checking.']);
  phoneRows(p, [1, 2, 3]);
  assert.equal(p.h.line(p.h.view()), '');
  assert.deepEqual(p.shown(), ['> Ready?', 'All set.', '> Next?', 'Checking.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['All set.@2', 'Checking.']);
  assert.equal(p.h.streams.length, 2);
});

test('phone lookup: earlier stored replies stay in order, even when one says the same as the live reply', async (t) => {
  const p = await page(t); p.open();
  p.keep('user', 'First?'); p.keep('assistant', 'One.');
  p.keep('user', 'Second?'); p.keep('assistant', 'Done.');
  p.keep('user', 'Third?'); p.begin(); p.part('Done.');
  assert.deepEqual(p.shown(), ['Done.']);
  const live = p.h.view().bubbles[0];
  assert.equal(live.seq, undefined);
  phoneRows(p, [1, 2, 3, 4, 5]);
  assert.ok(p.shown().includes('> Third?'));
  const all = ['> First?', 'One.', '> Second?', 'Done.', '> Third?', 'Done.'];
  assert.deepEqual(p.shown(), all);
  assert.deepEqual(p.h.replies(p.h.view()), ['One.@2', 'Done.@4', 'Done.']);
  assert.equal(p.h.view().bubbles[5].key, live.key);
  p.end('Done.');
  assert.deepEqual(p.shown(), all);
  assert.deepEqual(p.h.view().bubbles.map((b) => b.seq), [1, 2, 3, 4, 5, undefined]);
  checkRows(p.h.main(), [1, 2, 3, 4, 5, 6], () => assert.deepEqual(again(p), all));
  assert.deepEqual(p.h.replies(p.h.view()), ['One.@2', 'Done.@4', 'Done.@6']);
  assert.equal(p.h.view().bubbles[5].key, live.key);
});

for (const reload of [false, true]) test(`phone lookup: a missed older reply shows at once while the next turn runs${reload ? ', also after a reload in it' : ''}`, async (t) => {
  const p = await page(t); p.h.fleet('idle');
  // The first question was stopped before a word. Once the bot has been idle for a while, it waits for no answer.
  p.keep('user', 'Stopped?'); p.keep('user', 'First?'); p.keep('assistant', 'One.');
  p.open(); p.replay(); p.pass(3100);
  const before = ['> Stopped?', '> First?', 'One.'], all = [...before, 'Missed.'];
  assert.deepEqual(p.shown(), before);
  p.keep('assistant', 'Missed.'); p.begin();
  assert.deepEqual(p.shown(), before);
  phoneRows(p, [1, 2, 3, 4]);
  assert.equal(p.h.line(p.h.view()), '', 'the next turn still runs');
  assert.deepEqual(p.shown(), all);
  p.part('Next.');
  assert.deepEqual(p.shown(), [...all, 'Next.']);
  if (reload) {
    p.h.pick('other'); p.h.pick('session');
    assert.deepEqual(p.shown(), []);
    p.open();
    const anew = p.h.streams.at(-1);
    checkRows(anew, [1, 2, 3, 4], () => p.rows.forEach((r) => anew.dispatchEvent(p.h.row(r))));
    assert.equal(p.h.view().botState, 'working');
    assert.deepEqual(p.shown(), all);
    p.part('And more.'); p.end('Next.\n\nAnd more.');
    assert.deepEqual(p.shown(), [...all, 'Next.\n\nAnd more.']);
    return;
  }
  p.end('Next.');
  assert.deepEqual(p.shown(), [...all, 'Next.']);
  checkRows(p.h.main(), [4, 5], () => assert.deepEqual(again(p), [...all, 'Next.']));
  assert.deepEqual(p.h.replies(p.h.view()), ['One.@3', 'Missed.@4', 'Next.@5']);
});

test('phone lookup: a missed older reply shows at once, and the running turn\'s own waits for its end', async (t) => {
  const p = await page(t); p.open();
  await p.send('First?'); p.begin(); p.part('One.'); p.end('One.');
  p.keep('assistant', 'Missed.'); p.begin(); p.part('Checking.'); p.keep('assistant', 'Checking.\n\nAll set.');
  assert.deepEqual(p.shown(), ['> First?', 'One.', 'Checking.']);
  phoneRows(p, [1, 2, 3, 4]);
  assert.equal(p.h.line(p.h.view()), '', 'the turn still runs');
  assert.deepEqual(p.h.replies(p.h.view()), ['One.@2', 'Missed.@3', 'Checking.']);
  p.part('All set.'); p.h.fleet('idle'); p.say('turn_completed');
  assert.deepEqual(p.shown(), ['> First?', 'One.', 'Missed.', 'Checking.', 'All set.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['One.@2', 'Missed.@3', 'Checking.@4', 'All set.@4']);
});

test('phone lookup: the reply to a question read in an earlier turn waits for its own words', async (t) => {
  const p = await page(t); p.open(); p.keep('user', 'one'); p.begin(); phoneRows(p, [1]);
  p.part('First.'); p.keep('user', 'two'); p.keep('user', 'three'); p.end('First.');
  p.begin(); phoneRows(p, [1, 2, 3, 4]); p.part('Second.'); p.end('Second.');
  const all = ['> one', '> two', '> three', 'First.', 'Second.'];
  assert.deepEqual(p.shown(), all);
  p.begin(); p.keep('assistant', 'Third.');
  phoneRows(p, [1, 2, 3, 4, 5, 6]); // before a word of it is heard
  assert.deepEqual(p.shown(), all);
  p.part('Third.'); p.h.fleet('idle'); p.say('turn_completed');
  assert.deepEqual(p.shown(), [...all, 'Third.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['First.@4', 'Second.@5', 'Third.@6']);
});

test('phone lookup: a drop recovers the stored tail before any reconnect', async (t) => {
  const p = await page(t); p.open(); p.keep('user', 'Ready?'); p.begin(); p.part('Checking.');
  assert.deepEqual(p.shown(), ['Checking.']);
  p.keep('assistant', 'Checking.\n\nAll set.'); phoneRows(p, [1, 2]);
  assert.deepEqual(p.shown(), ['> Ready?', 'Checking.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['Checking.']);
  assert.equal(p.h.view().ready, true);
  p.drop();
  assert.equal(p.h.view().ready, false);
  assert.deepEqual(p.shown(), ['> Ready?', 'Checking.', 'All set.']);
  assert.deepEqual(p.h.replies(p.h.view()), ['Checking.@2', 'All set.@2']);
  assert.equal(p.h.streams.length, 2);
});

test('phone lookup: changing bots closes both streams and leaves pending replies behind', async (t) => {
  const p = await page(t); p.open(); p.keep('user', 'Ready?'); p.begin();
  assert.deepEqual(p.shown(), []);
  p.keep('assistant', 'Only on the first bot.'); phoneRows(p, [1, 2]);
  assert.equal(p.shown()[0], '> Ready?');
  assert.deepEqual(p.shown(), ['> Ready?']);
  assert.deepEqual(p.h.streams.map((s) => s.readyState), [1, 1]);
  p.h.pick('other'); p.open();
  assert.deepEqual(p.h.streams.map((s) => s.readyState), [2, 2, 1]);
  assert.deepEqual(p.shown(), []);
  p.begin(); p.part('Second bot.');
  assert.deepEqual(p.shown(), ['Second bot.']);
  assert.equal(p.h.view().working.ended, undefined);
  p.say('turn_completed');
  assert.equal(p.h.view().working.ended, true);
  assert.deepEqual(p.shown(), ['Second bot.']);
});

test('Turns: a question sent here keeps its tool and needs no extra stream', async (t) => {
  const p = await page(t, {crosses: false}); p.open(); p.h.fleet('idle'); p.pass(100);
  const {turns} = await import('../app/src/chat/turns.ts');
  const streams = p.h.streams.length;
  await p.send('Read the notes'); p.begin(); p.say('item_started', readFile); p.pass(500);
  const {bubbles, tools} = p.h.view();
  assert.deepEqual(turns(bubbles, tools).shown.map((x) => [x.words, x.tools]), [['Read the notes', 'Read 1 file']]);
  assert.equal(p.h.streams.length, streams);
});

for (const cut of [false, true]) test(`asked from another device${cut ? ', and a drop in the answer' : ''}: the question stands above its answer, once its row has come`, async (t) => {
  const p = await page(t); p.keep('user', 'Q1'); p.keep('assistant', 'A1'); p.open(); p.replay(); p.pass(1000);
  p.keep('user', 'From the phone'); p.begin(); p.part('Let me look.');
  if (cut) p.drop(), p.keep('assistant', 'Let me look.\n\nAll tidy.'), p.h.fleet('idle'), p.pass(3000), p.open(), p.replay(), p.pass(3000);
  else p.part('All tidy.'), p.end('Let me look.\n\nAll tidy.');
  assert.deepEqual(again(p), ['> Q1', 'A1', '> From the phone', 'Let me look.', 'All tidy.']);
});

test('a message sent as the page opens, before its history has come, stands under it', async (t) => {
  const p = await page(t);
  for (const [q, a] of [['Q1', 'A1'], ['Q2', 'A2']]) p.keep('user', q), p.keep('assistant', a);
  p.h.fleet('idle'); p.open(); await p.h.view().send('Q3'); p.h.view(); p.replay(); p.keep('user', 'Q3'); p.pass(500);
  p.begin(); p.part('A3'); p.end('A3');
  const live = ['> Q1', 'A1', '> Q2', 'A2', '> Q3', 'A3'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('the same sentence in two turns stands twice: a row is one turn\'s by its number, never by its words alone', async (t) => {
  const p = await page(t); p.open();
  // The first answer is lost in a drop; the second says the same, and is on the page before the first one's row comes.
  await p.send('one'); p.begin(); p.drop(); p.keep('assistant', 'Done.'); p.h.fleet('idle'); p.pass(500); p.open();
  await p.h.view().send('two'); p.h.view(); p.begin(); p.part('Done.');
  p.replay(); p.keep('user', 'two'); p.end('Done.');
  const live = ['> one', 'Done.', '> two', 'Done.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('an answer\'s row that comes before its own words are heard: they may stand twice, never less', async (t) => {
  // The page opens in the middle of an answer, so it asks for the rows when that ends; they come late, in the next turn.
  // Nothing says whether the row is this turn's or an older one with the same words, so none is taken away.
  const p = await page(t); p.keep('user', 'one'); p.h.fleet('working'); p.open(); p.replay(); p.part('the end of it.');
  p.keep('assistant', 'First, and the end of it.'); p.h.fleet('idle'); p.say('turn_completed');
  await p.send('two'); p.begin(); p.part('Second.'); p.keep('assistant', 'Second.\n\nAll of it.'); p.pass(100);
  p.part('All of it.'); p.h.fleet('idle'); p.say('turn_completed'); p.pass(6000);
  assert.deepEqual(p.shown(), ['> one', 'First, and the end of it.', '> two', 'Second.\n\nAll of it.', 'Second.', 'All of it.']);
});

test('answered cards, a page opened anew: each stands where it was asked, in the order they came', async (t) => {
  const p = await page(t);
  p.keep('user', 'Paint it'); p.card('c1', 'ls'); p.card('c2', 'pwd'); p.keep('assistant', 'Blue it is.');
  p.keep('user', 'And that'); p.card('c3', 'id'); p.keep('assistant', 'Done.');
  p.h.fleet('idle'); p.open(); p.replay(); p.pass(500);
  assert.deepEqual(p.shown(), ['> Paint it', '[ls]', '[pwd]', 'Blue it is.', '> And that', '[id]', 'Done.']);
});

test('an Allow before any words, then a drop in that turn: the card stays above the answer', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin();
  await p.allow('c1', 'ls'); p.drop(); p.card('c1', 'ls'); p.keep('assistant', 'Tidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  const live = ['> Tidy', '[ls]', 'Tidied.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('the first answer lost in a drop, the second heard whole with the same words, and the rows after both: each under its own question', async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); p.drop(); p.keep('assistant', 'Done.'); p.h.fleet('idle'); p.pass(500); p.open();
  await p.send('two'); p.begin(); p.part('Done.'); p.end('Done.'); p.replay(); p.pass(3000);
  const live = ['> one', 'Done.', '> two', 'Done.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('a choice made elsewhere while the stream was away, and a message sent as it opens: the card stands above the message', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin(); p.part('Which one?'); p.drop();
  p.rows.push({seq: 2, role: 'question', source_markdown: 'q', inserted_at: AT, metadata: {request_id: 'c1', tool_name: 'AskUserQuestion', input: {questions: [{question: 'Which?', options: ['ls', 'pwd']}]}, answers: {'Which?': 'ls'}, approval_status: 'allowed'}});
  p.keep('assistant', 'Which one?\n\nTidied.'); p.h.fleet('idle'); p.pass(500); p.open(); await p.h.view().send('Thanks'); p.replay(); p.keep('user', 'Thanks'); p.pass(3000);
  const live = ['> Tidy', 'Which one?', '[ls]', 'Tidied.', '> Thanks'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('a card of a cut turn, its row come when the next turn has words already: it stands under what was said before it was asked', async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); p.part('Let me look.'); p.drop();
  p.card('c1', 'ls'); p.keep('assistant', 'Let me look.\n\nTidied.'); p.h.fleet('idle'); p.pass(500); p.open();
  await p.h.view().send('two'); p.h.view(); p.begin(); p.part('Second.'); p.replay(); p.keep('user', 'two'); p.end('Second.');
  const live = ['> one', 'Let me look.', '[ls]', 'Tidied.', '> two', 'Second.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('an Allow given here just before its waiting row came, and the next one given elsewhere in a drop: the cards stand in the order they were asked', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin(); p.drop(); p.pass(500); p.open(); p.replay();
  p.say('approval_requested', {approval_id: 'c1', native: {tool_name: 'Bash', input: {command: 'ls'}}}); await p.h.view().answer('allow'); p.h.view();
  p.rows.push(cardRow(2, 'c1', 'ls', 'pending')); p.replay(); p.rows[1] = cardRow(2, 'c1', 'ls');
  p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.h.view(); p.drop();
  p.card('c2', 'pwd'); p.keep('assistant', 'Tidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  const live = ['> Tidy', '[ls]', '[pwd]', 'Tidied.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('words that were never stored, then a card of the next turn: it stands under what was said before it was asked', async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); p.part('Half of'); p.stop();
  await p.send('two'); p.begin(); p.part('Let me look.'); p.drop();
  p.card('c1', 'ls'); p.keep('assistant', 'Let me look.\n\nTidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), ['> one', 'Half of', '> two', 'Let me look.', '[ls]', 'Tidied.']);
});

test('a card answered elsewhere while the stream was away stands between what was heard and the rest', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin(); p.part('Let me look.'); p.drop();
  p.card('c1', 'ls'); p.keep('assistant', 'Let me look.\n\nTidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), ['> Tidy', 'Let me look.', '[ls]', 'Tidied.']);
});

for (const [what, tool, input, give, row] of [
  ['an Allow', 'Bash', {command: 'ls'}, (v) => v.answer('allow'), {role: 'approval'}],
  ['a choice', 'AskUserQuestion', {questions: [{question: 'Which?', options: ['ls', 'pwd']}]}, (v) => v.choose({'Which?': 'ls'}), {role: 'question'}],
]) test(`${what} asked before any words, its row heard while it waited, given here, and the rest lost in a drop: the card stays above the answer`, async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin();
  p.say('approval_requested', {approval_id: 'c1', native: {tool_name: tool, input}});
  p.rows.push({seq: 2, ...row, source_markdown: tool, inserted_at: AT, metadata: {request_id: 'c1', tool_name: tool, input, approval_status: 'pending'}});
  p.drop(); p.pass(500); p.open(); p.replay();
  await give(p.h.view()); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.h.view();
  assert.deepEqual(p.shown(), ['> Tidy', '[ls]']);
  p.drop(); p.keep('assistant', 'Tidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), ['> Tidy', '[ls]', 'Tidied.']);
});

for (const [what, tool, input, give, role] of [
  ['an Allow', 'Bash', {command: 'ls'}, (v) => v.answer('allow'), 'approval'],
  ['a choice', 'AskUserQuestion', {questions: [{question: 'Which?', options: ['ls', 'pwd']}]}, (v) => v.choose({'Which?': 'ls'}), 'question'],
]) test(`asked from another device, and ${what} given here before any words: the question stands above both`, async (t) => {
  const p = await page(t); p.open(); p.keep('user', 'From the phone'); p.begin();
  p.say('approval_requested', {approval_id: 'c1', native: {tool_name: tool, input}}); await give(p.h.view()); p.h.view();
  p.rows.push({seq: 2, role, source_markdown: tool, inserted_at: AT, metadata: {request_id: 'c1', tool_name: tool, input, approval_status: 'allowed', answers: {'Which?': 'ls'}}});
  p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.h.view(); p.part('Here.'); p.end('Here.');
  assert.deepEqual(again(p), ['> From the phone', '[ls]', 'Here.']);
});

test('the end of a cut turn is said twice before its row comes: only what was not heard is added', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin(); p.part('Let me look.'); p.drop(); p.pass(500); p.open(); p.h.view();
  p.keep('assistant', 'Let me look.\n\nAll tidy.'); p.h.fleet('idle'); p.say('turn_completed'); p.say('turn_completed'); p.h.view(); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), ['> Tidy', 'Let me look.', 'All tidy.']);
});

for (const [what, tool, input, give, role] of [
  ['an Allow', 'Bash', {command: 'ls'}, (v) => v.answer('allow'), 'approval'],
  ['a choice', 'AskUserQuestion', {questions: [{question: 'Which?', options: ['ls', 'pwd']}]}, (v) => v.choose({'Which?': 'ls'}), 'question'],
]) for (const before of [[], ['> one', 'Done.']]) test(`${what} whose waiting row is ${before.length ? 'first read after a drop, with an earlier turn on the page' : 'read as the page opens'}, then given here, and the rest lost in a drop: the card stands above the answer`, async (t) => {
  const p = await page(t); p.open();
  if (before.length) await p.send('one'), p.begin(), p.part('Done.'), p.end('Done.');
  p.drop(); p.keep('user', 'Tidy'); p.h.fleet('blocked');
  p.rows.push({seq: p.rows.length + 1, role, source_markdown: tool, inserted_at: AT, metadata: {request_id: 'c1', tool_name: tool, input, approval_status: 'pending'}});
  p.pass(500); p.open(); p.replay(); p.pass(500);
  await give(p.h.view()); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.fleet('working'); p.h.view(); p.h.view();
  assert.deepEqual(p.shown(), [...before, '> Tidy', '[ls]']);
  p.drop(); p.keep('assistant', 'Tidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), [...before, '> Tidy', '[ls]', 'Tidied.']);
});

for (const [what, tool, input, give, role] of [
  ['an Allow', 'Bash', {command: 'ls'}, (v) => v.answer('allow'), 'approval'],
  ['a Deny', 'Bash', {command: 'ls'}, (v) => v.answer('deny'), 'approval'],
  ['a choice', 'AskUserQuestion', {questions: [{question: 'Which?', options: ['ls', 'pwd']}]}, (v) => v.choose({'Which?': 'ls'}), 'question'],
]) for (const [then, before] of [['an earlier question and its answer', ['> Hi', 'Hello.']], ['an earlier message that got no answer', ['> Hi']]]) test(`a page opened with ${then}: ${what} asked live, a drop while it waits, and one before the reply: the card stands above the answer`, async (t) => {
  const p = await page(t); for (const w of before) p.keep(w.startsWith('> ') ? 'user' : 'assistant', w.replace('> ', ''));
  p.open(); p.replay(); p.pass(500); await p.send('Tidy'); p.begin();
  p.say('approval_requested', {approval_id: 'c1', native: {tool_name: tool, input}}); p.h.fleet('blocked');
  p.rows.push({seq: p.rows.length + 1, role, source_markdown: tool, inserted_at: AT, metadata: {request_id: 'c1', tool_name: tool, input, approval_status: 'pending'}});
  p.drop(); p.pass(500); p.open(); p.replay(); p.pass(500);
  await give(p.h.view()); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.fleet('working'); p.h.view(); p.h.view();
  p.drop(); p.keep('assistant', 'Looking.\n\nTidied.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  const live = [...before, '> Tidy', '[ls]', 'Looking.\n\nTidied.'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(again(p), live);
});

test('an old ask that was stopped, read again while a new one waits: the new card keeps its own number', async (t) => {
  const p = await page(t), ask = (id, status) => ({role: 'approval', source_markdown: 'Bash', inserted_at: AT, metadata: {request_id: id, tool_name: 'Bash', input: {command: id}, approval_status: status}});
  p.keep('user', 'one'); p.rows.push({seq: 2, ...ask('old', 'pending')}); p.keep('user', 'two'); p.h.fleet('idle'); p.open(); p.replay(); p.pass(500);
  await p.send('three'); p.begin(); p.say('approval_requested', {approval_id: 'new', native: {tool_name: 'Bash', input: {command: 'new'}}});
  p.rows.push({seq: 5, ...ask('new', 'pending')}); p.h.fleet('blocked'); p.h.view();
  for (const r of [p.rows[4], p.rows[1]]) p.h.streams.findLast((s) => s.onopen).dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  await p.h.view().answer('allow'); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.h.view();
  assert.equal(p.h.view().bubbles.find((b) => b.answered)?.seq, 5);
});

// No press here. Only the stored row will tell what was answered, and it can still
// be pending when the completion arrives.
const elsewhere = (p, id, command) => {
  p.say('approval_requested', {approval_id: id, native: {tool_name: 'Bash', input: {command}}});
  assert.equal(p.h.view().ask?.id, id);
  const before = p.shown(), streams = p.h.streams.length;
  p.say('control_completed', {native: {operation: 'answer_approval'}});
  assert.deepEqual([p.h.view().ask, p.shown(), p.h.streams.length], [null, before, streams]);
  p.card(id, command);
};

test('an Allow in another tab stands between the live words after one quiet read, before any reconnect', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin(); p.part('Before');
  const streams = p.h.streams.length;
  elsewhere(p, 'c1', 'ls');
  p.part('After'); p.end('Before\n\nAfter');
  const live = ['> Tidy', 'Before', '[ls]', 'After'];
  assert.deepEqual(p.shown(), live);
  assert.deepEqual(p.h.view().bubbles.map((b) => b.seq), [undefined, undefined, 2, undefined], 'only the card row was taken');
  assert.deepEqual([p.h.streams.length, p.h.main().readyState, p.h.view().awaited], [streams + 1, 1, false]);
  assert.deepEqual(again(p), live);
});

for (const last of [false, true]) test(`two successive remote answers share one read and stay in order ${last ? 'at the end' : 'before another bubble'}`, async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin(); p.part('Before');
  const streams = p.h.streams.length;
  elsewhere(p, 'c1', 'ls'); elsewhere(p, 'c2', 'pwd');
  if (!last) p.part('After');
  p.end(last ? 'Before' : 'Before\n\nAfter');
  const live = ['> Tidy', 'Before', '[ls]', '[pwd]', ...(last ? [] : ['After'])];
  assert.deepEqual([p.shown(), p.h.streams.length], [live, streams + 1]);
  assert.deepEqual(again(p), live);
});

test('two cards of one turn, the first answered elsewhere and the second here: they stand in the order they were asked', async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin();
  p.say('approval_requested', {approval_id: 'c1', native: {tool_name: 'Bash', input: {command: 'ls'}}}); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.card('c1', 'ls');
  await p.allow('c2', 'pwd'); p.card('c2', 'pwd'); p.part('Tidied.'); p.end('Tidied.');
  assert.deepEqual(p.shown(), ['> Tidy', '[ls]', '[pwd]', 'Tidied.']);
  assert.deepEqual(again(p), ['> Tidy', '[ls]', '[pwd]', 'Tidied.']);
});

// ── Two asks at once: Barkpark sends each as it comes, and its word that an answer was taken does not say which ──
const twoAsks = async (t) => {
  const p = await page(t), tool = (command) => ({tool_name: 'Bash', input: {command}});
  const done = (id, status) => { p.rows.find((r) => r.metadata.request_id === id).metadata.approval_status = status; };
  return Object.assign(p, {
    asks: (id, command) => { p.card(id, command); done(id, 'pending'); p.h.fleet('blocked'); p.say('approval_requested', {approval_id: id, native: tool(command)}); p.h.view(); },
    stands: () => { const a = p.h.view().ask; return a && [a.id, a.detail, a.answering]; },
    // Answered, here or in another tab: its row says so, and the bot's computer has it.
    taken: (id, left) => { done(id, 'allowed'); if (!left) p.h.fleet('working'); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.h.view(); },
  });
};

test('two asks at once: the first stays where it is, the second comes once that is answered, and each has its own answer', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin();
  p.asks('c1', 'ls'); p.asks('c2', 'rm');
  assert.deepEqual(p.stands(), ['c1', 'ls', null], 'a press on its way to the first is not for the second');
  await p.h.view().answer('allow'); assert.deepEqual(p.stands(), ['c1', 'ls', 'allow']);
  p.taken('c1', 1); assert.deepEqual(p.stands(), ['c2', 'rm', null]);
  // The second press of a double one lands where the first card stood.
  await p.h.view().answer('allow'); assert.deepEqual(p.stands(), ['c2', 'rm', null]);
  p.pass(500); await p.h.view().answer('deny'); assert.deepEqual(p.stands(), ['c2', 'rm', 'deny']);
  p.taken('c2'); assert.equal(p.stands(), null);
  assert.deepEqual(p.h.view().bubbles.filter((b) => b.answered).map((b) => [b.answered.detail, b.answered.decision]), [['ls', 'allow'], ['rm', 'deny']]);
});

for (const [first, left] of [['c1', 'c2'], ['c2', 'c1']]) test(`two asks at once, ${first} answered in another tab: ${left} is the one that waits here, and goes when it is answered there too`, async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin();
  p.asks('c1', 'ls'); p.asks('c2', 'rm');
  p.taken(first, 1); p.pass(500); assert.equal(p.stands()?.[0], left);
  p.taken(left); p.pass(500); assert.equal(p.stands(), null);
});

test('two asks that wait as the page opens: both can be answered, one after the other', async (t) => {
  const p = await twoAsks(t); p.keep('user', 'Read both');
  for (const [id, command] of [['c1', 'ls'], ['c2', 'rm']]) p.card(id, command), (p.rows.at(-1).metadata.approval_status = 'pending');
  p.h.fleet('blocked'); p.open(); p.replay(); p.pass(500);
  const one = p.stands()?.[0]; assert.ok(one);
  await p.h.view().answer('allow'); p.taken(one, 1); p.pass(500);
  assert.equal(p.stands()?.[0], one === 'c1' ? 'c2' : 'c1');
  await p.h.view().answer('allow'); p.taken(p.stands()[0]); assert.equal(p.stands(), null);
});

for (const start of ['live', 'reopened', 'reopened with a repeated confirmation']) test(`two decisions keep their places through reload: ${start}`, async (t) => {
  const p = await twoAsks(t);
  p.keep('user', 'Read both'); p.h.fleet('blocked'); p.open();
  if (start === 'live') {
    p.asks('c1', 'ls'); p.asks('c2', 'pwd');
  } else {
    p.rows.push(cardRow(2, 'c1', 'ls', 'pending'), cardRow(3, 'c2', 'pwd', 'pending'));
  }
  p.replay(); p.pass(20); // feed the extra read made when two stored asks wait
  const cards = () => p.h.view().bubbles.filter((b) => b.answered).map((b) => [b.seq, b.key, b.answered.detail, b.answered.decision]);
  const ls = [2, 'decided-c1', 'ls', 'deny'], pwd = [3, 'decided-c2', 'pwd', 'allow'];
  const confirm = () => { p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); };
  const give = async ([seq, key, command, decision], before) => {
    const id = p.rows[seq - 1].metadata.request_id;
    assert.equal(`decided-${id}`, key);
    assert.deepEqual([p.stands(), p.h.view().ask?.seq, cards()], [[id, command, null], seq, before]);
    const post = t.mock.method(p.h.transport, 'answer');
    try {
      assert.equal(post.mock.callCount(), 0);
      await p.h.view().answer(decision);
      assert.deepEqual(post.mock.calls.map((c) => c.arguments.slice(0, 3)), [['session', id, decision]]);
    } finally { post.mock.restore(); }
    assert.deepEqual([p.stands(), cards()], [[id, command, decision], before]);
    p.rows[seq - 1] = cardRow(seq, id, command, decision === 'allow' ? 'allowed' : 'denied');
    confirm();
  };
  const [first, second] = start === 'live' ? [ls, pwd] : [pwd, ls];
  await give(first, []);
  assert.deepEqual(cards(), [first]);
  const kept = p.h.view().bubbles.find((b) => b.answered);
  if (start === 'reopened with a repeated confirmation') {
    const count = p.h.streams.length;
    confirm();
    assert.equal(p.h.streams.length, count + 1);
    const lookup = p.h.streams[count], seen = [];
    const note = (e) => seen.push(JSON.parse(e.data).metadata.approval_status);
    lookup.addEventListener('message', note);
    try { p.pass(20); } finally { lookup.removeEventListener('message', note); }
    assert.deepEqual(seen, [undefined, 'pending', 'allowed']);
    assert.deepEqual(cards(), [pwd]);
  }
  p.pass(500); // advance the mock clock past the double-press guard
  await give(second, [first]);
  assert.equal(p.stands(), null);
  const live = cards(), shown = p.shown();
  assert.equal(p.h.view().bubbles.find((b) => b.key === first[1]), kept);

  // Mount from scratch. A reconnect alone could leave both numbered cards in the old order.
  (await import('react')).reset();
  assert.deepEqual(p.shown(), []);
  p.open();
  const fresh = p.h.streams.findLast((s) => s.onopen);
  assert.notEqual(fresh, p.h.main());
  for (const row of p.rows) fresh.dispatchEvent(p.h.row(row));
  assert.deepEqual(p.shown(), ['> Read both', '[ls]', '[pwd]']);
  assert.deepEqual(cards(), [ls, pwd]);
  assert.deepEqual(live, [ls, pwd], 'each decision already stood in its stored place before reload');
  assert.deepEqual(shown, p.shown());
});

test('a card answered on the phone in a drop, its row not read again, and the bot asks for another live: that one stands', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin(); p.asks('c1', 'ls'); p.replay(); p.drop();
  p.rows.at(-1).metadata.approval_status = 'allowed'; p.pass(500); p.open(); p.replay();
  p.asks('c2', 'rm'); p.pass(500); assert.deepEqual(p.stands(), ['c2', 'rm', null]);
});

test('two asks at once, their rows read, and the first answered on the phone in a drop: the second stands', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin(); p.asks('c1', 'ls'); p.asks('c2', 'rm');
  p.drop(); p.pass(500); p.open(); p.replay(); p.pass(500); assert.equal(p.stands()?.[0], 'c1', 'both wait still, and none has taken the place of the other');
  p.drop(); p.rows.find((r) => r.metadata.request_id === 'c1').metadata.approval_status = 'allowed'; p.pass(500); p.open(); p.replay();
  p.pass(500); assert.deepEqual(p.stands(), ['c2', 'rm', null]);
});

test('… and that the rows are refused as the stream opens again takes nothing away: they are asked for once more, and the second stands', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin(); p.asks('c1', 'ls'); p.asks('c2', 'rm');
  p.drop(); p.pass(500); p.open(); p.replay(); p.pass(5000);
  // Both wait still: refused or not, none goes.
  p.drop(); p.pass(500); p.refuse = 1; p.open(); p.pass(5000); assert.deepEqual([p.stands(), p.refused], [['c1', 'ls', null], 1]);
  p.drop(); p.rows.find((r) => r.metadata.request_id === 'c1').metadata.approval_status = 'allowed'; p.pass(500); p.refuse = 2; p.open(); p.replay();
  p.pass(500); assert.deepEqual([p.stands()?.[0], p.refused], ['c1', 2], 'not read yet');
  p.pass(5000); assert.deepEqual([p.stands(), p.refused], [['c2', 'rm', null], 3]);
});

test('the rows are refused every time while two asks wait: five more tries, no line of an answer that could not be read, and then no more', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin(); p.asks('c1', 'ls'); p.asks('c2', 'rm'); p.pass(5000);
  p.drop(); p.pass(500); p.refuse = 100; p.open(); p.pass(60_000);
  assert.deepEqual([p.refused, p.h.view().error, p.stands()?.[0]], [6, null, 'c1']);
  p.pass(60_000); assert.equal(p.refused, 6);
});

test('two asks at once, an answer here that may not have reached the bot, and the other answered on the phone: the first waits still, and is not said to be allowed', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin(); p.asks('c1', 'ls'); p.asks('c2', 'rm');
  const decided = () => p.h.view().bubbles.filter((b) => b.answered).map((b) => b.answered.detail);
  p.h.transport.answer = async () => ({unsure: '502'});
  await p.h.view().answer('allow'); assert.deepEqual(p.stands(), ['c1', 'ls', null]);
  p.taken('c2', 1); p.pass(500); assert.deepEqual([p.stands(), decided()], [['c1', 'ls', null], ['rm']]);
  p.taken('c1'); p.pass(500); assert.deepEqual([p.stands(), decided().sort()], [null, ['ls', 'rm']], 'it had reached the bot after all: its row says so');
});

test('an ask answered elsewhere stays gone while its row still says pending and the bot is blocked', async (t) => {
  const p = await page(t); p.keep('user', 'Read this'); p.rows.push(cardRow(2, 'c1', 'ls', 'pending'));
  p.h.fleet('blocked'); p.open(); p.replay();
  assert.equal(p.h.view().ask?.id, 'c1');
  const streams = p.h.streams.length;
  p.say('control_completed', {native: {operation: 'answer_approval'}});
  assert.equal(p.h.view().ask, null);
  p.pass(500);
  assert.deepEqual([p.h.view().ask, p.shown(), p.h.streams.length], [null, ['> Read this'], streams]);
});

// A completion names neither the card nor the answer. The row may disagree with the last press here.
const oneAsk = async (t, choice = false) => {
  const p = await page(t); p.open(); await p.send('Which stone?'); p.begin();
  const tool = choice ? 'AskUserQuestion' : 'Bash';
  const input = choice ? {questions: [{question: 'Stone?', options: ['slate', 'flint']}]} : {command: 'ls'};
  p.h.fleet('blocked'); p.say('approval_requested', {approval_id: 'c1', native: {tool_name: tool, input}});
  return Object.assign(p, {
    press: () => choice ? p.h.view().choose({'Stone?': 'slate'}) : p.h.view().answer('allow'),
    cards: () => p.h.view().bubbles.filter((b) => b.answered).map((b) => b.answered.decision ?? b.answered.label),
    taken: (status = 'denied') => {
      p.rows.push(choice
        ? {seq: 2, role: 'question', inserted_at: AT, metadata: {request_id: 'c1', tool_name: tool, input, approval_status: 'allowed', answers: {'Stone?': 'flint'}}}
        : cardRow(2, 'c1', 'ls', status));
      p.h.fleet('working'); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view(); p.h.view();
    },
  });
};

test('the other tab chose flint: only that row shows above the live reply, once before and after reconnect', async (t) => {
  const p = await oneAsk(t, true), streams = p.h.streams.length;
  assert.equal(p.h.view().ask?.id, 'c1');
  p.taken();
  assert.deepEqual([p.h.view().ask, p.cards(), p.h.streams.length], [null, [], streams]);
  p.part('Chosen.'); p.end('Chosen.');
  const live = ['> Which stone?', '[flint]', 'Chosen.'];
  assert.deepEqual([p.shown(), p.cards(), p.h.streams.length], [live, ['flint'], streams + 1]);
  assert.deepEqual(again(p), live);
  assert.deepEqual(p.cards(), ['flint']);
});

for (const why of ['pending', 'canceled', 'missing', 'refused', 'unmatched']) test(`a remote choice with a ${why} row stays quiet without retry or another ask`, async (t) => {
  const p = await oneAsk(t, true), streams = p.h.streams.length;
  p.taken();
  if (why === 'missing') p.rows.pop();
  if (why === 'refused') p.refuse = 1;
  if (why === 'unmatched') p.rows[1].metadata.answers['Stone?'] = 'sand';
  if (why === 'pending' || why === 'canceled') p.rows[1].metadata.approval_status = why;
  p.card('other', 'unrelated'); p.rows.push(cardRow(p.rows.length + 1, 'waiting', 'pwd', 'pending'));
  p.part('Chosen.'); p.end('Chosen.'); p.pass(60_000);
  const v = p.h.view();
  assert.deepEqual([p.shown(), v.ask, v.error, v.awaited, p.h.streams.length, p.refused], [['> Which stone?', 'Chosen.'], null, null, false, streams + 1, why === 'refused' ? 1 : 0]);
  assert.equal(p.h.streams.at(-1).readyState, 2);
});

test('a new turn asks for its question before the card read answers: its replay keeps the earlier card in place', async (t) => {
  const p = await oneAsk(t, true);
  p.taken(); p.part('Chosen.'); p.keep('assistant', 'Chosen.'); p.say('turn_completed');
  const lookup = p.h.streams.at(-1);
  assert.equal(lookup.readyState, 0);
  p.keep('user', 'Next'); p.begin(); p.pass(100);
  assert.equal(lookup.readyState, 2);
  p.part('Done.'); p.end('Done.');
  assert.deepEqual(p.shown(), ['> Which stone?', '[flint]', 'Chosen.', '> Next', 'Done.']);
});

test('switching bots closes the card read and leaves its answer behind', async (t) => {
  const p = await oneAsk(t, true);
  p.taken(); p.part('Chosen.'); p.say('turn_completed');
  const lookup = p.h.streams.at(-1);
  assert.equal(lookup.readyState, 0);
  p.h.pick('another');
  assert.equal(lookup.readyState, 2);
  lookup.dispatchEvent(p.h.row(p.rows[1])); p.pass(500);
  assert.deepEqual([p.shown(), p.h.view().ask, p.h.view().error], [[], null, null]);
});

test('a tail still reads the whole reply along with the remote card', async (t) => {
  const p = await page(t); p.keep('user', 'Tidy'); p.open(); p.replay();
  elsewhere(p, 'c1', 'ls'); p.part('After'); p.end('Before\n\nAfter');
  assert.deepEqual([p.shown(), p.h.streams.length], [['> Tidy', '[ls]', 'Before\n\nAfter'], 2]);
});

for (const own of [false, true]) test(`${own ? 'a local answer' : 'an empty completion'} needs no card read at the end`, async (t) => {
  const p = await page(t); p.open(); await p.send('Tidy'); p.begin();
  const streams = p.h.streams.length;
  if (own) await p.allow('c1', 'ls');
  else p.say('control_completed', {native: {operation: 'answer_approval'}});
  p.part('Done.'); p.end('Done.');
  assert.equal(p.h.streams.length, streams);
  assert.deepEqual(p.shown(), ['> Tidy', ...(own ? ['[ls]'] : []), 'Done.']);
});

for (const [method, here, stored] of [['answer', 'allow', 'deny'], ['choose', 'slate', 'flint']]) {
  test(`an uncertain ${here}: the ask and its line go at once, only ${stored} from the row stands, also after a drop`, async (t) => {
    const p = await oneAsk(t, method === 'choose');
    p.h.transport[method] = async () => ({unsure: '502'});
    await p.press(); assert.match(p.h.view().error, /may have reached/);
    p.taken();
    assert.deepEqual([p.h.view().ask, p.h.view().error, p.cards()], [null, null, []]);
    p.pass(500); assert.deepEqual(p.cards(), [stored]);
    again(p); assert.deepEqual(p.cards(), [stored]);
  });

  test(`a plain ${here} stands as soon as the bot confirms it, before any read`, async (t) => {
    const p = await oneAsk(t, method === 'choose'), streams = p.h.streams.length;
    await p.press(); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view();
    assert.deepEqual([p.cards(), p.h.streams.length], [[here], streams]);
  });
}

test('a lost call still counts as a local attempt when the bot confirms an answer', async (t) => {
  const p = await oneAsk(t);
  p.h.transport.answer = async () => { throw new TypeError('Failed to fetch'); };
  await p.press(); assert.match(p.h.view().error, /connection was lost/);
  p.taken(); p.pass(500);
  assert.deepEqual([p.h.view().ask, p.h.view().error, p.cards()], [null, null, ['deny']]);
});

test('an uncertain Allow, then a Deny on its way: only the row can say which reached the bot', async (t) => {
  const p = await oneAsk(t);
  p.h.transport.answer = async () => ({unsure: '502'});
  await p.press();
  const retry = Promise.withResolvers();
  p.h.transport.answer = () => retry.promise;
  const sent = p.h.view().answer('deny'); assert.equal(p.h.view().ask.answering, 'deny');
  p.taken('allowed'); assert.deepEqual(p.cards(), []);
  retry.reject(new Error('already answered')); await sent; p.pass(500);
  assert.deepEqual(p.cards(), ['allow']);
  assert.match(p.h.view().error, /did not reach the bot: already answered/);
});

test('an uncertain choice and a refused read: no card until the stream opens again', async (t) => {
  const p = await oneAsk(t, true);
  p.h.transport.choose = async () => ({unsure: '502'});
  await p.press(); p.refuse = 1; p.taken(); p.pass(500);
  assert.deepEqual([p.refused, p.cards()], [1, []]);
  again(p); assert.deepEqual(p.cards(), ['flint']);
});

test('an uncertain choice: the end of a turn alone does not confirm it', async (t) => {
  const p = await oneAsk(t, true);
  p.h.transport.choose = async () => ({unsure: '502'});
  await p.press(); p.stop();
  assert.deepEqual(p.cards(), []);
});

test('two asks at once, and the turn ends: neither is left', async (t) => {
  const p = await twoAsks(t); p.open(); await p.send('Read both'); p.begin(); p.asks('c1', 'ls'); p.asks('c2', 'rm');
  p.stop(); assert.equal(p.stands(), null);
});

for (const half of [[], ['Half of']]) test(`a turn stopped ${half.length ? 'in the middle of its words' : 'before any words'}, then a question from another device: that one stands under it, above its own answer`, async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); half.forEach(p.part); p.stop(half[0]);
  p.keep('user', 'From the phone'); p.begin(); p.part('Here.'); p.end('Here.');
  assert.deepEqual(again(p), ['> one', ...half, '> From the phone', 'Here.']);
});

test('a turn stopped in the middle, and the next one\'s answer lost in a drop: that answer stands under its own question', async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); p.part('Half of'); p.stop('Half of');
  await p.send('two'); p.begin(); p.drop(); p.keep('assistant', 'Whole.'); p.h.fleet('idle'); p.pass(500); p.open(); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), ['> one', 'Half of', '> two', 'Whole.']);
});

test('a lost answer that begins as the next one, heard whole before its row comes: each keeps its own words', async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); await p.send('two'); p.drop();
  p.keep('assistant', 'Done.\n\nAnd more.'); p.h.fleet('idle'); p.pass(500); p.open();
  p.begin(); p.part('Done.'); p.end('Done.'); p.replay(); p.pass(3000);
  assert.deepEqual(p.shown(), ['> one', '> two', 'Done.\n\nAnd more.', 'Done.']);
});

test('a turn stored as two rows, as an older host\'s can be: each row claims its own words', async (t) => {
  const p = await page(t); p.open(); await p.send('one'); p.begin(); p.part('First.'); p.keep('assistant', 'First.');
  await p.send('two'); p.part('Second.'); p.end('Second.');
  assert.deepEqual(again(p), ['> one', 'First.', '> two', 'Second.']);
});

// ── The rule itself, where a turn's number is not known ──
const user = (key, words, more = {}) => ({key, role: 'user', text: words, at: AT, ...more});
const said = (key, words, more = {}) => ({key, role: 'assistant', text: words, at: AT, ...more});
const row = (seq, role, words) => ({seq, role, text: words, at: AT});
const texts = (all) => all.map((b) => b.text);

test('an answer whose turn has no number is shown: heard live, and as a row nothing on the page is', () => {
  const live = [user('seq-1', 'one', {seq: 1}), said('a', 'Heard.')];
  assert.deepEqual(texts(withRow(live, row(2, 'assistant', 'Another.'))), ['one', 'Heard.', 'Another.']);
  assert.deepEqual(texts(withRow([], row(2, 'assistant', 'Alone.'))), ['Alone.']);
  assert.deepEqual(texts(withHeard(live, said('b', 'Heard.'), 7)), ['one', 'Heard.', 'Heard.'], 'heard twice is said twice');
});

test('a row that comes in the middle of a turn is not taken for that turn\'s, whatever it says', () => {
  const live = [user('q', 'one', {seq: 1, turn: 1}), said('a', 'Done.', {turn: 1})];
  assert.deepEqual(texts(withRow(live, row(2, 'assistant', 'Done.'), 1)), ['one', 'Done.', 'Done.']);
});

test('an answer heard whole is not the beginning of a longer row: that one is an older turn\'s, and stands above it', () => {
  const live = [user('p', 'one', {seq: 1, turn: 1}), user('q', 'two', {seq: 2, turn: 2}), said('a', 'Done.', {turn: 2, whole: true})];
  const after = withRow(live, row(3, 'assistant', 'Done.\n\nAnd more.'));
  assert.deepEqual(after.map((b) => [b.text, b.seq]), [['one', 1], ['two', 2], ['Done.\n\nAnd more.', 3], ['Done.', undefined]]);
});

test('a turn that ended and said nothing leaves its question with no answer to come: the next row is the next turn\'s', () => {
  const live = closed([user('p', 'one', {seq: 1, turn: 1}), user('q', 'two', {seq: 2, turn: 2})], 1);
  assert.equal(withRow(live, row(3, 'assistant', 'Done.')).at(-1).turn, 2);
});

test('a message sent here and never answered, then another device\'s question: that one stands above the answer heard to it', () => {
  // `mine` got no turn of its own. The page took the next turn to answer it, which only the rows can tell.
  let all = [user('q', 'mine', {seq: 1, turn: 1}), said('a', 'Here.', {turn: 1, whole: true})];
  for (const r of [row(2, 'user', 'theirs'), row(3, 'assistant', 'Here.')]) all = withRow(all, r);
  assert.deepEqual(all.map((b) => [b.text, b.seq]), [['mine', 1], ['theirs', 2], ['Here.', 3]]);
});

test('a question answered in the stored rows waits for no other answer: the next one is the question\'s it was asked by', () => {
  let all = [row(1, 'user', 'Hi'), row(2, 'assistant', 'Hello.')].reduce((l, r) => withRow(l, r), []);
  all = [...all, user('q', 'Tidy', {seq: 3, turn: 1}), {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT, turn: 1}];
  assert.deepEqual(withRow(all, row(5, 'assistant', 'Tidied.')).map((b) => b.key), ['seq-1', 'seq-2', 'q', 'decided-c', 'seq-5']);
});

test('the next answer has begun when the whole one before it comes in: that one stands above it, and a card answered elsewhere in it too', () => {
  // `theirs` was sent from another device while the first answer went on, and a card was asked after it: which answer the card
  // is of, only that answer's own row can say.
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT};
  let all = [user('q', 'mine', {seq: 1, turn: 1}), said('b', 'Second.', {turn: 2})];
  all = withCards(withRow(all, row(2, 'user', 'theirs')), [card], 3);
  all = withRow(all, row(4, 'assistant', 'First.'));
  const now = [['mine', 1], ['theirs', 2], ['', 3], ['First.', 4], ['Second.', undefined]];
  assert.deepEqual(all.map((b) => [b.text, b.seq]), now);
  // Its own row finds it there.
  all = withRow(all, row(6, 'assistant', 'Second.'));
  assert.deepEqual(all.map((b) => [b.text, b.seq]), [...now.slice(0, 4), ['Second.', 6]]);
});

test('two answers heard, and the row of a card come with the first one\'s: the card stands above the second', () => {
  // The card was asked after `theirs`, in the first answer still; until that one's row comes it is taken for the second's.
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT};
  const heard = [user('q', 'mine', {seq: 1, turn: 1}), said('a', 'First.', {turn: 1, whole: true}), user('seq-2', 'theirs', {seq: 2}), said('b', 'Second.', {turn: 2, whole: true})];
  const all = withRow(withCards(heard, [card], 3), row(4, 'assistant', 'First.'));
  assert.deepEqual(all.map((b) => [b.text, b.seq]), [['mine', 1], ['First.', 4], ['theirs', 2], ['', 3], ['Second.', undefined]]);
});

test('a turn that failed without a word leaves its question waiting: the row taken for its answer lifts no card above an answer stored before', () => {
  // `one` waits still, so the third answer's row is taken for its. The cards are of the answers they stand in.
  const card = (seq) => ({key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT, seq});
  const one = user('a', 'one', {seq: 1, turn: 1}), two = user('b', 'two', {seq: 2, turn: 2});
  const inTwo = [one, two, said('c', 'Look.', {turn: 2, seq: 4}), card(3), said('d', 'Did it.', {turn: 2, seq: 4}), user('e', 'three', {seq: 5})];
  assert.deepEqual(withRow(inTwo, row(6, 'assistant', 'Third.')).map((b) => b.text || '[card]'), ['one', 'two', 'Look.', '[card]', 'Did it.', 'three', 'Third.']);
  const inThree = [one, two, said('c', 'Two.', {turn: 2, seq: 3}), user('e', 'three', {seq: 4}), card(5)];
  assert.deepEqual(withRow(inThree, row(6, 'assistant', 'Third.')).map((b) => b.text || '[card]'), ['one', 'two', 'Two.', 'three', '[card]', 'Third.']);
});

// The order of the stored rows says which answer a card is of: the first one stored after it. Told as the page heard it.
const asked = (id, more = {}) => ({key: `decided-${id}`, role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', detail: id, decision: 'allow'}, at: AT, ...more});
const stands = (all) => all.map((b) => b.answered ? `[${b.answered.detail}]` : b.text);

test('a card whose answer nothing was heard of goes above that answer as it comes, though the next one\'s words stand there', () => {
  let all = [user('a', 'one', {seq: 1}), user('b', 'two', {seq: 2}), said('c', 'Second.', {turn: 2}), asked('card', {seq: 3})];
  all = withRow(all, row(4, 'assistant', 'First.'), 2);
  assert.deepEqual(stands(all), ['one', 'two', '[card]', 'First.', 'Second.']);
});

test('… also when no message waits for it, or when an answer heard whole stands above its question', () => {
  // The message is taken for the next answer's, which is being heard.
  let all = [user('a', 'one', {seq: 1, turn: 2}), said('b', 'Second.', {turn: 2}), asked('card', {seq: 2})];
  assert.deepEqual(stands(withRow(all, row(3, 'assistant', 'First.'), 2)), ['one', '[card]', 'First.', 'Second.']);
  all = [user('a', 'one', {seq: 1, turn: 1}), said('b', 'First.', {turn: 1, whole: true}), user('c', 'two', {seq: 2, turn: 2}), asked('card', {seq: 3})];
  assert.deepEqual(stands(withRow(all, row(4, 'assistant', 'Second.'))), ['one', 'First.', 'two', '[card]', 'Second.']);
});

test('a turn stored as two rows, and a card of the first of them come after all its words: it goes above the words of the second', () => {
  let all = [user('a', 'one', {seq: 1, turn: 1}), said('b', 'Look.', {turn: 1}), said('c', 'Did it.', {turn: 1}), said('d', 'More.', {turn: 1})];
  all = withCards(withRow(all, row(2, 'assistant', 'Look.')), [asked('card')], 3);
  all = withRow(all, row(4, 'assistant', 'Did it.'));
  assert.deepEqual(stands(all), ['one', 'Look.', 'Did it.', 'More.', '[card]'], 'only the next row can say whose the last words are');
  assert.deepEqual(stands(withRow(all, row(5, 'assistant', 'More.'))), ['one', 'Look.', 'Did it.', '[card]', 'More.']);
});

test('a card answered here, and the answer before it read only after: it goes under that answer as its number comes, and one answered elsewhere before it too', () => {
  const here = [user('a', 'one', {seq: 1, turn: 1}), user('b', 'two', {seq: 2}), asked('here', {turn: 1}), said('c', 'First.', {seq: 3, turn: 1})];
  assert.deepEqual(stands(withCards(here, [asked('here')], 4)), ['one', 'two', 'First.', '[here]']);
  const both = withCards(withCards(here, [asked('there')], 4), [asked('here')], 5);
  assert.deepEqual(stands(both), ['one', 'two', 'First.', '[there]', '[here]']);
  assert.deepEqual(both.slice(-2).map((b) => b.seq), [4, 5]);
  // What was heard after it stays under it.
  const more = [...here, said('d', 'Second.', {turn: 1})];
  assert.deepEqual(stands(withCards(more, [asked('here')], 4)), ['one', 'two', 'First.', '[here]', 'Second.']);
});

test('a whole turn passed that the page never heard, with cards in it: the last of them stands with the others, above that turn\'s answer', () => {
  // The turn being heard is counted as the next one after `First.`, and is not: nothing but the rows tells of the one between.
  let all = [user('a', 'one', {seq: 1, turn: 3}), user('b', 'two', {seq: 2}), said('c', 'First.', {seq: 3, turn: 3}), asked('x', {seq: 4}), asked('y', {seq: 5}), said('d', 'Third.', {turn: 4})];
  all = withCards(all, [asked('z')], 6);
  assert.deepEqual(stands(all), ['one', 'two', 'First.', '[x]', '[y]', '[z]', 'Third.']);
  all = withRow(withRow(all, row(7, 'assistant', 'Second.'), 4), row(8, 'assistant', 'Third.'));
  assert.deepEqual(stands(all), ['one', 'two', 'First.', '[x]', '[y]', '[z]', 'Second.', 'Third.']);
});

// KNOWN, and not reached by the page, which holds a second message back while the bot works. Two sent here with no row yet, and
// the turn that answers another device's message is taken to be the second's: the row of that answer is then not known as what
// was heard, and it stands twice until a reload. Only the rows can tell whose the turn was, and the second one's comes too late.
test('two messages sent here above one card, the second stored only after another device\'s answer: that answer may stand twice, never less', () => {
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT, seq: 1};
  let all = [user('a', 'one'), user('b', 'two', {turn: 1}), card, said('x', 'Theirs.', {turn: 1, whole: true})];
  for (const r of [row(2, 'user', 'theirs'), row(3, 'user', 'one'), row(4, 'assistant', 'Theirs.'), row(5, 'user', 'two')]) all = withRow(all, r);
  const times = all.filter((b) => b.text === 'Theirs.').length;
  assert.ok(times === 1 || times === 2, `${times} times`);
});

test('a card on the page gets its row\'s number, and is not added again', () => {
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT};
  const live = [user('q', 'one', {seq: 1, turn: 1}), {...card, turn: 1}];
  assert.deepEqual(withCards(live, [card], 2).map((b) => [b.key, b.seq]), [['q', 1], ['decided-c', 2]]);
});

test('an answer whose question another turn seems to have answered stands above the newer one all the same', () => {
  const live = [user('p', 'one', {seq: 1, turn: 0}), user('q', 'two', {seq: 2, turn: 2}), said('b', 'Second.', {turn: 2, whole: true})];
  assert.deepEqual(texts(withRow(live, row(3, 'assistant', 'First.'))), ['one', 'two', 'First.', 'Second.']);
});

test('another device\'s answer, heard under a message just sent here: its row finds it, though that message has no row yet', () => {
  let all = [user('mine', 'mine'), said('a', 'Here.', {turn: 1, whole: true})];
  for (const r of [row(1, 'user', 'theirs'), row(2, 'assistant', 'Here.'), row(3, 'user', 'mine')]) all = withRow(all, r);
  assert.deepEqual(all.map((b) => [b.text, b.seq]), [['theirs', 1], ['mine', 3], ['Here.', 2]]);
});

test('a message sent here while a card waited, and two from another device stored before it: it stands under both, as it is stored', () => {
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT, seq: 2, turn: 1};
  let all = [user('p', 'one', {seq: 1, turn: 1}), user('mine', 'mine'), card, said('a', 'Done.', {turn: 1, whole: true})];
  for (const r of [row(3, 'user', 'theirs'), row(4, 'user', 'theirs too'), row(5, 'user', 'mine'), row(6, 'assistant', 'Done.')]) all = withRow(all, r);
  assert.deepEqual(all.map((b) => [b.key, b.seq]), [['p', 1], ['decided-c', 2], ['seq-3', 3], ['seq-4', 4], ['mine', 5], ['a', 6]]);
  // And under the answer the other device's got.
  all = [user('mine', 'mine'), {...card, seq: 2}, user('seq-3', 'theirs', {seq: 3}), said('seq-4', 'Theirs.', {seq: 4})];
  assert.deepEqual(withRow(all, row(5, 'user', 'mine')).map((b) => b.key), ['decided-c', 'seq-3', 'seq-4', 'mine']);
  // Only a person's message moves: a picture the bot sent stands where it was heard.
  const picture = said('a', '', {images: ['p']});
  assert.deepEqual(withRow([picture, user('seq-3', 'theirs', {seq: 3})], {...row(5, 'assistant', ''), images: ['p']}).map((b) => b.key), ['a', 'seq-3']);
});

test('… but with only the card under it, it stays where it was sent; and it never goes under its own answer', () => {
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT, seq: 2, turn: 1};
  const keys = (live) => withRow(live, row(4, 'user', 'mine')).map((b) => b.key);
  assert.deepEqual(keys([user('p', 'one', {seq: 1, turn: 1}), user('mine', 'mine'), card]), ['p', 'mine', 'decided-c']);
  assert.deepEqual(keys([user('mine', 'mine', {turn: 1}), said('a', 'Here.', {turn: 1}), card, user('seq-3', 'theirs', {seq: 3})]), ['mine', 'a', 'decided-c', 'seq-3']);
});

test('a message sent here in a turn this page joined in its middle: a card stored before it does not hold it above another device\'s older one', () => {
  // The page takes the message for the one that turn answers, so the card of that turn has its number. But it was stored before the message.
  const card = {key: 'decided-c', role: 'assistant', text: '', answered: {question: 'run', letter: '', label: '', decision: 'allow'}, at: AT, seq: 2, turn: 1};
  let all = [user('p', 'one', {seq: 1}), user('mine', 'mine', {turn: 1}), card];
  for (const r of [row(3, 'user', 'theirs'), row(4, 'user', 'mine')]) all = withRow(all, r);
  assert.deepEqual(all.map((b) => [b.key, b.seq]), [['p', 1], ['decided-c', 2], ['seq-3', 3], ['mine', 4]]);
});

test('a row never goes under a newer row', () => {
  const live = [user('p', 'one', {seq: 1}), said('a', 'Heard.'), said('seq-5', 'five', {seq: 5})];
  assert.deepEqual(texts(withRow(live, row(3, 'user', 'three'))), ['one', 'Heard.', 'three', 'five']);
});

test('a day\'s messages with no row yet: 3,000 rows find them in a few seconds', () => {
  let all = Array.from({length: 3000}, (_, i) => (i % 2 ? said(`a${i}`, `Answer ${i}, some words of it.`, {turn: (i + 1) / 2, whole: true}) : user(`q${i}`, `Question ${i}`, {turn: i / 2 + 1})));
  const start = performance.now();
  for (let i = 0; i < 3000; i++) all = withRow(all, i % 2 ? row(i + 1, 'assistant', `Answer ${i}, some words of it.`) : row(i + 1, 'user', `Question ${i}`));
  const took = performance.now() - start;
  assert.ok(all.length === 3000 && all.every((b, i) => b.seq === i + 1));
  assert.ok(took < 10_000, `${Math.round(took)} ms (1 s on a quiet machine; 21 s when each turn was looked for from the top)`);
});

// ── Many stories ──
const RUNS = Number(process.env.STORIES ?? 300), ONE = process.env.SEED === undefined ? null : Number(process.env.SEED);
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const tally = {stories: 0, 'cards answered': 0, 'with no turn of its own': 0, 'told before their own words (these may stand twice)': 0, 'left standing twice until a reload': 0, 'sent in mid-answer': 0, 'sent as the stream opened': 0, 'sent from another device': 0, 'failed in a drop': 0};

async function story(t, seed, crosses) {
  const roll = dice(seed * 7919), any = (n) => Math.floor(roll() * n), one = (l) => l[any(l.length)];
  const slow = one([20, 60, 400]), log = [], skips = !any(3); // a message sent in mid-answer gets no turn of its own, or waits for one
  let now = 0, n = 0, net = true, turn = null, state = 'idle';
  const say = (x) => log.push(`${String(now).padStart(6)}  ${x}`);
  const rows = [], conns = [], steps = [], fleet = [], queue = [], turns = [], waiting = [], skipped = [], early = new Set();
  const of = new Map(); // which turn an answer's row is of
  const store = (role, words, x) => { rows.push({seq: rows.length + 1, role, source_markdown: words, inserted_at: AT, metadata: {}}); if (x) of.set(rows.length, x); };
  const emit = (kind, more = {}) => { say(`          Barkpark: ${kind} ${(more.native?.delta ?? '').trim()}`); for (const c of conns) if (c.open) c.queue.push({at: (c.last = Math.max(c.last, now + any(slow))), kind, more, x: turns.at(-1)}); };
  const bot = (s) => { if (s !== state) fleet.push({at: now + any(slow), s: (state = s)}); };
  const later = (ms, f) => steps.push({at: now + ms, f});
  // One turn: one to four messages, each said in two pieces; then its end, or its failure.
  const begin = (asked) => {
    const x = (turn = {asked});
    turns.push(x);
    const fails = any(5) === 0;
    let left = 1 + any(4), told = ''; // told: what Barkpark has of it and has not stored
    const delta = (d) => { told += d; bot('working'); emit('text_delta', {native: {delta: d}}); };
    const over = () => {
      if (told.trim()) store('assistant', told, x);
      x.failed = fails; x.over = true; x.has = rows.some((r) => of.get(r.seq) === x);
      if (fails && !conns.some((c) => c.open && c.s.onopen)) tally['failed in a drop']++;
      turn = null; bot(fails ? 'unknown' : 'idle'); emit(fails ? one(['error', 'turn_failed']) : 'turn_completed', fails ? {native: {kind: 'error', error: {message: 'it broke'}}} : {});
    };
    const next = () => {
      if (left && any(6) === 0) return leave();
      if (!left--) return over();
      const m = any(3) ? `m${++n} is said.` : 'Done.', cut = 1 + any(m.length - 1);
      emit('item_started', text); delta((told ? '\n\n' : '') + m.slice(0, cut));
      if (fails && !left) return later(any(400), over); // in the middle of a message: what there is is stored
      later(20 + any(900), () => { delta(m.slice(cut)); emit('item_completed', text); later(any(1200), next); });
    };
    // It asks leave, and gets it: here, or on another device.
    const leave = () => {
      const id = `c${++n}`, here = any(2), at = rows.length;
      rows.push(cardRow(at + 1, id, id, 'pending')); bot('blocked'); emit('approval_requested', {approval_id: id, native: {tool_name: 'Bash', input: {command: id}}});
      later(400 + any(3000), async () => {
        if (here && h.view().ask?.id === id) void h.view().answer('allow'), h.view();
        rows[at] = cardRow(at + 1, id, id); tally['cards answered']++; bot('working'); emit('control_completed', {native: {operation: 'answer_approval'}}); later(20 + any(400), next);
      });
    };
    x.split = () => { // stored as two rows, with a failure said between them
      tally['with no turn of its own']++; if (told.trim()) store('assistant', told, x); told = ''; bot('unknown'); emit('error', {native: {kind: 'error', error: {message: NO_TURN}}});
    };
    bot('working'); emit('turn_started'); later(50 + any(900), next);
  };
  const ask = (words, own) => {
    store('user', words);
    if (skips && turn && turn.asked.words !== words) { skipped.push({words, own}); const x = turn; return later(any(300), () => { if (turn === x) x.split(); }); }
    queue.push({words, own});
  };
  const h = await harness(t, {crosses, auto: false, answer: async () => ({}), send: async (_, words) => (say(`the page sends ${words}`), ask(words, true), {accepted: true})});
  // What a screen reader hears (status-line.ts, as Transcript.tsx asks it): each time the words become «replied», or are
  // said anew. It is early while a turn the page knows of runs, or with no new answer whole on the page within a second (rows
  // come one by one); doubled with nothing new at all; and missing if the last answer is there, in the end, and was never told of.
  const heard = [];
  let mark = {at: Date.parse(AT), turned: false}, was = '', by = '', due = null, saidAt = -Infinity, shown;
  const partsOf = (some) => rows.filter((r) => some(of.get(r.seq))).flatMap((r) => paragraphs(r.source_markdown));
  const count = (list, m) => list.filter((x) => x === m).length;
  const whole = (x) => {
    if (!x.over || !x.has) return false;
    const on = shown.filter((b) => b.role === 'assistant' && !b.answered).flatMap((b) => paragraphs(b.text)), upto = turns.slice(0, turns.indexOf(x) + 1), all = partsOf((y) => upto.includes(y));
    return partsOf((y) => y === x).every((m) => count(on, m) >= count(all, m));
  };
  const fault = (what) => { heard.push(what); say(`                    ^^ ${what}`); };
  const listen = (v) => {
    const bubbles = v.resting ? [...(shown = v.bubbles), v.resting] : (shown = v.bubbles);
    remember(mark, {ask: v.ask, working: v.working, bubbles});
    const {words: s, reply: its} = once(mark, statusLine('Ada', {ask: v.ask, working: v.working, bubbles, live: true, openedAt: mark.at, turned: mark.turned, awaited: v.awaited, old: mark.old}));
    if (s !== was) say(`                    status: ${s || '(nothing)'}`);
    const fresh = turns.filter((x) => !x.told && whole(x));
    if ((s !== was || its !== by) && s === 'Ada replied') {
      if (mark.anew) fault('doubled: after a reload');
      else if (turn?.known) fault(`early: while ${turn.asked.words} is being answered`);
      else if (!fresh.length) due = {by: now + 1000, what: turns.some((x) => x.known && !whole(x) && (!x.over || x.has)) ? 'early: its answer is not whole' : 'doubled: nothing is new'};
      saidAt = now;
    }
    if (fresh.length && s === 'Ada replied' && now - saidAt <= 1000) due = null, fresh.forEach((x) => (x.told = true));
    if (due && now > due.by) fault(due.what), (due = null);
    [was, by] = [s, its];
    return v;
  };
  // And what the page says of how the last answer ended: something, where it failed and what there is of it stands there; and
  // never that one which came whole may have stopped or could not be read.
  const {STOPPED_AWAY, NOT_READ} = await import('../app/src/chat/useConversation.ts');
  const ended = (x, when) => {
    const line = h.view().error;
    if (x?.failed && whole(x) && !line) fault(`silent: ${when}, of ${x.asked.words}, which failed`);
    if (x && !x.failed && whole(x) && [STOPPED_AWAY, NOT_READ].includes(line)) fault(`untrue: ${when}, of ${x.asked.words}: ${line}`);
  };
  const untold = (when) => { const x = turns.at(-1); if (x && !x.failed && !x.told && whole(x)) x.told = true, fault(`missing: ${when}, of ${x.asked.words}`); ended(x, when); };
  const view = h.view;
  h.view = (o) => listen(view(o));
  const pass = async (ms) => {
    for (const end = now + ms; now < end;) {
      now += 20; t.mock.timers.tick(20);
      for (let i = 0; i < steps.length;) if (steps[i].at <= now) { const [x] = steps.splice(i, 1); x.f(); i = 0; } else i++;
      if (!turn && queue.length && !steps.length) { const x = queue.shift(); later(any(300), () => begin(x)); }
      for (const s of h.streams) if (!conns.some((c) => c.s === s)) conns.push({s, at: now + any(slow * 2), open: false, queue: [], heard: 0, last: 0});
      for (const c of conns) {
        if (c.s.readyState === 2) { c.open = false; c.queue = []; continue; }
        if (!c.open && c.at <= now) {
          if (!net) { c.s.readyState = any(3) ? 0 : 2; c.at = now + 1000; c.s.onerror?.(); continue; }
          c.open = true; c.s.readyState = 1; say(`          a stream opens, from row ${c.heard}`); c.s.onopen?.();
          c.last = now + any(slow); c.queue = rows.filter((r) => r.seq > c.heard).map((r) => ({at: (c.last += any(slow / 4)), r}));
          if (c.s.onopen && waiting.length) { tally['sent as the stream opened']++; void h.view().send(waiting.shift()); }
        }
        while (c.open && c.queue[0]?.at <= now) {
          const x = c.queue.shift();
          if (x.kind && c.s.onopen) x.x.known = true;
          // The extra stream brings an answer while words of its turn are still on their way to the page.
          if (x.r?.role === 'assistant' && !c.s.onopen) for (const d of conns) if (d.s.onopen && d.open && d.queue.some((y) => y.kind && y.x === of.get(x.r.seq)) && !early.has(x.r.seq)) early.add(x.r.seq), tally['told before their own words (these may stand twice)']++;
          if (x.r) { c.heard = Math.max(c.heard, x.r.seq); say(`          heard: row ${x.r.seq} ${x.r.source_markdown.replaceAll('\n\n', ' / ')}`); c.s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(x.r)})); }
          else { say(`          heard: ${x.kind}`); c.s.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind: x.kind, ...x.more})})); }
        }
      }
      while (net && fleet[0]?.at <= now) h.fleet(fleet.shift().s);
      h.view(); await null; await null;
    }
  };
  const drop = () => { say('drop'); for (const c of conns) if (c.open && c.s.readyState !== 2) { c.open = false; c.queue = []; c.s.readyState = any(3) ? 0 : 2; c.at = now + 300 + any(1500); c.s.onerror?.(); } };
  const act = async () => {
    const v = h.view(), busy = turn || queue.length || steps.length;
    const what = one(['send', 'send', 'other', 'drop', 'drop', 'net', 'wait']);
    if (what === 'drop') return drop();
    if (what === 'net') { net = !net; say(`net ${net}`); if (!net) drop(); return; }
    if (what === 'wait' || queue.length > 1 || (skips && !turn && busy)) return pass(any(6000));
    const words = `q${++n}`;
    if (what === 'other') { tally['sent from another device']++; say(`another device sends ${words}`); return ask(words, false); }
    if (!v.ready) return void (waiting.length || waiting.push(words));
    if (busy) tally['sent in mid-answer']++;
    void v.send(words); await null; h.view();
  };
  // What stands on the page against what is stored. `rest`: before a last reconnect, a question asked elsewhere may not have
  // come.
  const check = (when, rest) => {
    const got = h.view().bubbles.flatMap((b, i) => (b.role === 'user' ? [{q: b.text, i}] : b.answered ? [{card: b.answered.detail, i}] : paragraphs(b.text).map((m) => ({m, i}))));
    const parts = got.filter((x) => x.m), want = rows.filter((r) => r.role === 'assistant').flatMap((r) => paragraphs(r.source_markdown).map((m) => ({m, x: of.get(r.seq)})));
    const list = (l) => l.map((x) => x.m).join(' | ');
    for (const {source_markdown: q} of rows.filter((r) => r.role === 'user')) {
      const times = got.filter((x) => x.q === q).length, own = [...turns.map((x) => x.asked), ...skipped].some((x) => x.words === q && x.own);
      assert.ok(times === 1 || (rest && !own && !times), `${when}: ${q} stands ${times} times`);
    }
    if (early.size) { // the row of an answer came before its own words: twice is better than lost
      const count = (l, m) => l.filter((x) => x.m === m).length;
      for (const {m} of want) assert.ok(count(parts, m) >= count(want, m) && count(parts, m) <= 2 * count(want, m), `${when}: ${m} stands ${count(parts, m)} times for ${count(want, m)}`);
      assert.ok(parts.every((x) => count(want, x.m)), `${when}: nothing that was never said`);
      if (!rest && want.some((x) => count(parts, x.m) > count(want, x.m))) tally['left standing twice until a reload']++;
      return;
    }
    assert.equal(list(parts), list(want), `${when}: every part of every answer once, in order`);
    const v = h.view();
    assert.equal(v.working, null, `${when}: the line is gone`);
    assert.equal(v.ask, null, `${when}: no ask is left`);
    const asked = got.filter((x) => x.q).map((x) => x.q);
    assert.deepEqual(asked, rows.filter((r) => r.role === 'user' && asked.includes(r.source_markdown)).map((r) => r.source_markdown), `${when}: the questions in order`);
    for (const [k, {x}] of want.entries()) {
      const q = got.find((g) => g.q === x.asked.words);
      assert.ok(!q || q.i < parts[k].i, `${when}: ${x.asked.words} stands above its answer`);
    }
    // A card stands with the answer it was asked in: under every answer stored before it, above every one stored after its own.
    const l = v.bubbles;
    for (const [i, c] of l.entries()) if (c.answered && c.seq !== undefined) {
      const its = rows.find((r) => r.role === 'assistant' && r.seq > c.seq)?.seq ?? Infinity;
      assert.ok(l.every((b, j) => b.role !== 'assistant' || b.answered || b.seq === undefined || (j > i ? b.seq > c.seq : b.seq <= its)), `${when}: ${c.answered.detail} stands with its own answer`);
    }
    const cards = rows.filter((r) => r.role === 'approval').map((r) => r.metadata.input.command), shown = got.filter((x) => x.card).map((x) => x.card);
    assert.deepEqual(shown, cards.filter((c) => shown.includes(c)), `${when}: the cards in order, once`);
  };
  try {
    if (!any(3)) ask(`q${++n}`, false), begin(queue.shift()), await pass(any(1500));
    else bot('idle');
    await pass(any(3) ? 2000 : any(200));
    for (let k = 4 + any(10); k; k--) { await act(); await pass(any(4) ? any(1200) : any(5000)); }
    net = true;
    for (let k = 0; k < 6 || turn || queue.length || steps.length; k++) { await pass(12_000); if (h.view().stopped) h.view().listen?.(); }
    say('— at rest —'); check('at rest', true); untold('at rest');
    drop(); await pass(20_000);
    say('— after one more reconnect —'); check('after one more reconnect', false); untold('after one more reconnect');
    // A page opened anew (it shows a card that was answered while this one was away, too) is the stored rows, as they are.
    say('— a reload —'); h.pick('another'); mark = {at: Date.now(), turned: false, anew: true}; was = by = ''; h.pick('session'); await pass(15_000);
    assert.deepEqual(h.view().bubbles.map((b) => said1(b).trim()), rows.map((r) => (r.role === 'approval' ? `[${r.metadata.input.command}]` : `${r.role === 'user' ? '> ' : ''}${r.source_markdown.trim()}`)), 'a reload: every row where it is stored');
    assert.ok(!heard.length, `a screen reader hears it once, and when it is there: ${heard.join('; ')}`);
    if (seed === ONE) t.diagnostic(`${log.join('\n')}\n${heard.join('; ')}`);
    tally.stories++;
  } catch (e) {
    e.message = `SEED=${seed} (slow ${slow}): ${e.message}\n${ONE === null ? '' : `${log.join('\n')}\n${h.view().bubbles.map((b) => `${b.role === 'user' ? '> ' : ''}${b.text.replaceAll('\n\n', ' / ')} @${b.seq ?? '-'} t${b.turn ?? '-'}`).join('\n')}`}`;
    throw e;
  }
}

// 357 is always told: it alone shows that a turn answers no message of another device's. 478 is one where an answer's row
// comes before its own words, and 2951 one where a whole answer comes in when the next has begun. In 689 and 2276 the rest of
// an answer is read late, in 1167 its two parts come just apart, and in 1866 a message stands under it. In 3244, 3692, 3727,
// 6874 and 7558 a card is put among another answer's words, and in 6376 a whole turn with cards in it is never heard. In 3380
// the row of an answer heard long before comes in the drop of the next, and in 3475 a turn is joined in its middle, before its
// first word. In 3676 a message is sent into such a turn, just after another device's. In 4456 and 5099 a message gets no turn
// of its own, and the turn that runs fails in the next drop. Each story is told twice: with messages held while the bot works,
// as the page does, and with every one sent at once, as one does that crosses the beginning of a turn.
const seeds = ONE === null ? [...new Set([...Array.from({length: RUNS}, (_, i) => i + 1), 357, 478, 689, 1167, 1866, 2276, 2951, 3244, 3380, 3475, 3676, 3692, 3727, 4456, 5099, 6376, 6874, 7558])] : [ONE];
for (const crosses of [false, true]) for (const seed of seeds) test(`story ${seed}${crosses ? ', with messages that cross' : ''}`, async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  await story(t, seed, crosses);
});

test('the stories had all of it in them', (t) => {
  t.diagnostic(JSON.stringify(tally));
  if (ONE !== null || RUNS < 100) return t.skip('too few stories to say');
  for (const [what, times] of Object.entries(tally)) if (!/^left/.test(what)) assert.ok(times > 0, what);
});
