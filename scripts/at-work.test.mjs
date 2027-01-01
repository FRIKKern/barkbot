// What the page tells of a bot at work when it did not hear the turn begin (app/src/chat/useConversation.ts `line`): it opened in
// the middle of it (another bot was open, or a reload), or its stream was away. And what the page's panel says of the work
// (app/src/routes/index.tsx). Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, harness} from './lib/conversation-hook.mjs';
import {pages} from './lib/home-page.mjs';
import {NO_TURN} from '../app/src/chat/run-failure.ts';

const ASKED = Date.parse(AT), MIN = 60_000;
const text = {native: {params: {item: {type: 'text'}}}};
const tool = {native: {params: {item: {type: 'tool_use', id: 't', name: 'Bash', input: {description: 'Running the tests'}}}}};
const user = {seq: 1, role: 'user', source_markdown: 'Tidy the folder', inserted_at: AT, metadata: {}};

/** The conversation, opened `later` than the message in it was written. Its stream is not open yet. */
async function page(t, later = 5 * MIN, more = {}) {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: ASKED + later});
  t.mock.method(performance, 'now', () => Date.now()); // the clock of stored-known.ts
  const h = await harness(t, {auto: false, ...more});
  const see = () => (h.view(), h.view());
  return {
    ...h, see,
    state: (s) => (h.fleet(s), see()),
    hear: (...x) => (h.say(...x), see()),
    pass: (ms) => { for (let k = 0; k < ms; k += 20) t.mock.timers.tick(20), h.view(); return see(); },
  };
}

test('opened in the middle of a turn that says nothing: the line is there at once, and counts from the message', async (t) => {
  const p = await page(t);
  assert.equal(p.see().line, null, 'control: nothing is known of the bot yet');
  const at = p.state('working');
  assert.deepEqual([at.line?.label, at.line?.held, at.line?.leaving, at.working], ['', false, false, null]);
  assert.equal(at.line.since, Infinity, 'its message is not here yet: no time is shown, not a wrong one');
  p.reopen(); p.stored(user);
  const back = p.pass(1500);
  assert.equal(back.line.since, ASKED, 'five minutes, not since the page opened');
  assert.equal(p.see().line, back.line, 'the same object while nothing changes: the transcript does not pin again');
  const said = p.hear('item_started', tool);
  assert.deepEqual([said.line.label, said.line.since], ['Running the tests', ASKED], 'its first word goes on with the same time');
  p.hear('turn_completed');
  assert.deepEqual([p.see().line.ended, p.see().line.since], [true, ASKED], 'on its way out too');
  assert.equal(p.pass(300).line, null);
  p.state('idle');
  // The next one is heard from its start: counted from there, as ever.
  p.pass(MIN); p.state('working');
  const next = p.hear('turn_started');
  assert.ok(next.line && next.line === next.working && next.line.since > ASKED + 6 * MIN, 'control: a turn heard from its start');
});

for (const older of [false, true]) test(`back mid-answer with ${older ? 'an older turn' : 'nothing'} drawn, a command belongs to the message waiting for its frame`, async (t) => {
  const p = await page(t);
  const {turns} = await import('../app/src/chat/turns.ts');
  p.reopen(); p.state('working'); p.say('turn_started');
  p.pick('elsewhere'); p.pick('session'); p.reopen();
  const earlier = ['Tidy the folder', null];
  if (older) {
    p.stored(user);
    p.stored({...user, seq: 2, role: 'assistant', source_markdown: 'Done.'});
  }
  assert.equal(p.see().bubbles.length, older ? 2 : 0);
  p.stored({...user, seq: older ? 3 : 1, source_markdown: 'Check the build'});
  p.say('item_started', tool);
  const pending = p.view({frames: false});
  assert.equal(pending.line.label, 'Running the tests');
  assert.equal(pending.bubbles.length, older ? 2 : 0);
  const {bubbles, tools} = p.see();
  const rows = turns(bubbles, tools).shown.map(({words, tools}) => [words, tools]);
  assert.deepEqual(rows, [['Check the build', 'Ran 1 command'], ...(older ? [earlier] : [])]);
});

for (const drawn of [true, false]) test(`after a drop, a command belongs to the next message sent elsewhere, ${drawn ? 'already drawn' : 'still waiting for its frame'}`, async (t) => {
  const p = await page(t, 5 * MIN, {send: async () => ({accepted: true})});
  const {turns} = await import('../app/src/chat/turns.ts');
  p.reopen();
  await p.see().send(user.source_markdown);
  p.keep(user);
  const first = p.see().bubbles[0].key;
  p.hear('turn_started'); p.state('working');
  p.drop();
  p.keep({...user, seq: 2, role: 'assistant', source_markdown: 'Done.'});
  p.keep({...user, seq: 3, source_markdown: 'Check the build'});
  p.reopen();
  for (const row of p.db) p.main().dispatchEvent(p.row(row));
  assert.equal(p.view({frames: drawn}).bubbles.length, drawn ? 3 : 1);
  p.say('item_started', tool);
  const {bubbles, tools} = p.see();
  assert.equal(bubbles[0].key, first);
  const rows = turns(bubbles, tools).shown.map(({words, tools}) => [words, tools]);
  assert.deepEqual(rows, [['Check the build', 'Ran 1 command'], [user.source_markdown, null]]);
});

test('a message sent from here while the line stands is not the one the turn answers: the time goes on', async (t) => {
  const p = await page(t, 5 * MIN, {send: async () => ({accepted: true})}); p.reopen(); p.stored(user); p.state('working');
  assert.equal(p.pass(1500).line.since, ASKED, 'control');
  p.hear('item_started', tool);
  p.pass(2 * MIN + 1000); // so long without a word that Enter sends again
  await p.see().send('And the photos');
  const v = p.see();
  assert.equal(v.bubbles.at(-1).text, 'And the photos', 'control: it stands last');
  assert.equal(v.line?.since, ASKED);
});

for (const [how, end] of [['the bot is idle', (p) => p.state('idle')], ['the bot is called unknown', (p) => p.state('unknown')], ['its end is heard', (p) => p.hear('turn_completed')], ['its failure is heard', (p) => p.hear('error', {native: {error: {message: 'usage limit'}}})]])
  test(`a turn nothing was heard of leaves no line when ${how}`, async (t) => {
    const p = await page(t); p.reopen(); p.stored(user);
    assert.ok(p.state('working').line, 'control');
    assert.equal(end(p).line, null);
    assert.equal(p.pass(5000).line, null);
  });

test('an ask in a turn the page opened in: its card stands alone, and once answered the line is back with the message\'s time', async (t) => {
  const p = await page(t); p.reopen(); p.stored(user); p.pass(1500); p.state('working');
  p.hear('approval_requested', {approval_id: 'ap', native: {tool_name: 'Bash', input: {command: 'ls'}}});
  const asks = p.state('blocked');
  assert.deepEqual([asks.ask?.id, asks.line], ['ap', null]);
  p.hear('control_completed', {native: {operation: 'answer_approval'}});
  assert.equal(p.state('working').line?.since, ASKED);
});

test('an answer, or a part of one, stands after the last message: which message the turn answers is not known, so no time is shown', async (t) => {
  const p = await page(t); p.reopen(); p.stored(user); p.stored({...user, seq: 2, role: 'assistant', source_markdown: 'Let me look.'});
  p.state('working');
  const v = p.pass(1500);
  assert.deepEqual([v.stored, v.line.since], ['known', Infinity]);
});

test('a turn that begins while the stream is away counts from when the bot was said to work', async (t) => {
  const p = await page(t); p.state('idle'); p.reopen(); p.stored(user); p.stored({...user, seq: 2, role: 'assistant', source_markdown: 'Tidy.'}); p.pass(1500);
  p.drop();
  const began = Date.now();
  assert.equal(p.state('working').line?.since, began);
  p.pass(MIN); p.reopen();
  assert.equal(p.see().line.since, began);
  p.hear('item_started', text);
  assert.equal(p.hear('text_delta', {native: {delta: 'Now'}}).line.since, began);
});

test('control: with the stream open and the bot at rest before, the line waits for the turn to say so itself', async (t) => {
  const p = await page(t); p.state('idle'); p.reopen(); p.stored(user); p.pass(1500);
  assert.equal(p.state('working').line, null);
  const now = Date.now(), v = p.hear('turn_started');
  assert.ok(v.line === v.working && v.line.since === now);
});

for (const [kind, event, words] of [['item_started', tool, 'Running the tests'], ['text_delta', {native: {delta: 'Hello.'}}, 'Typing…']]) {
  for (const gap of [0, 300]) test(`a new turn ${gap} ms after one ending on “${words}” starts with its own time and no words`, async (t) => {
    const p = await page(t); p.reopen(); p.stored(user); p.state('working');
    const start = p.hear('turn_started').line.since;
    p.hear(kind, event);
    const old = p.pass(12_000).line;
    assert.deepEqual([old.label, old.since], [words, start]);
    p.hear('turn_completed');
    if (gap) p.pass(gap);
    const next = p.hear('turn_started').line;
    assert.deepEqual([next.label, next.since], ['', start + 12_000 + gap]);
  });
}

test('a second start from an older host in the same turn keeps its time and tool', async (t) => {
  const p = await page(t); p.reopen(); p.stored(user); p.state('working');
  const start = p.hear('turn_started').line.since;
  p.hear('item_started', tool); p.pass(12_000);
  const same = p.hear('turn_started').line;
  assert.deepEqual([same.label, same.since], ['Running the tests', start]);
});

test('a turn the page took for over resumes with its original time when the bot confirms an answer', async (t) => {
  const p = await page(t); p.reopen(); p.stored(user); p.state('working');
  const start = p.hear('turn_started').line.since;
  p.hear('item_started', tool); p.pass(12_000);
  p.hear('approval_requested', {approval_id: 'ap', native: {tool_name: 'Bash', input: {command: 'ls'}}});
  assert.equal(p.hear('turn_completed').line.ended, true);
  const resumed = p.hear('control_completed', {native: {operation: 'answer_approval'}}).line;
  assert.deepEqual([resumed.label, resumed.since, resumed.ended], ['Running the tests', start, false]);
});

// ── The page: its transcript and its panel ──
const RUNS = {label: '', leaving: false, first: true, held: false, since: ASKED};
/** Draw the same open bot's page again as its conversation or record changes. */
async function drawHome(t) {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval', 'Date'], now: ASKED});
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {}});
  t.after(() => (nav ? Object.defineProperty(globalThis, 'navigator', nav) : delete globalThis.navigator));
  const none = () => {}, nothing = async () => null, settled = () => ({mount: none, again: none, pick: none, rename: none});
  const rest = {turn: () => ({state: 'idle', runs: false, sentAt: 0, heardAt: 0, endedAt: 0, going: false}), bubbles: [], ready: true, stopped: false, error: null, ask: null, working: null, line: null, picture: () => null, send: () => new Promise(none)};
  let convo = rest;
  const p = await pages(t, {
    useConversation: () => convo, startChat: assert.fail, besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(none), MAYBE_NOT_GOT: 'busy',
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none, placeholderFor: () => '', MAY_HAVE_GONE: 'look first.', refusalReason: (e) => e.message,
    draftKept: {letGo: none, wentWith: none, wentAway: () => [], load: nothing, placed: none, hold: nothing, moving: none, again: none, returned: none},
  });
  const main = await p.mount('routes/index.tsx');
  return async (now, state, online = true, bot = 'Ada') => {
    convo = {...rest, ...now};
    const props = {
      chat: {host: {id: 'h', online}, botId: 'ada', sessionId: 's-1', startedAt: null, bots: [{id: 'ada', name: bot}], bot, sessions: {}},
      openBox: {current: {botId: 'ada', box: {say: none}}}, onReturn: none, described: {notes: {}}, previews: {}, previewTimes: {}, state, working: [], waitingBots: [], unread: [],
      onOpened: none, onRenamed: none, onVoice: none, onPref: none, onPick: none, onKeep: none, onDraft: none, prefs: {}, voice: {},
    };
    main.draw(props); await p.soon();
    return main.draw(props);
  };
}

test('the same open page gets a newer bot name: the transcript follows it', async (t) => {
  const draw = await drawHome(t);
  const name = async (bot) => (await draw({}, 'idle', true, bot)).part('Transcript').bot;
  assert.equal(await name('Birch'), 'Birch');
  assert.equal(await name('Pine'), 'Pine');
});

/** `of(convo, state, online)` gives what the page says of the work. */
async function home(t) {
  const draw = await drawHome(t);
  return async (...args) => {
    const v = await draw(...args);
    return {line: v.part('Transcript').working, turns: v.part('Shell').library.working, card: v.part('Shell').scene.computer};
  };
}

test('the transcript and Turns have the line of a turn nothing was heard of, but not with the computer unreachable', async (t) => {
  const of = await home(t);
  assert.deepEqual(await of({line: RUNS}, 'working'), {line: RUNS, turns: true, card: 'Working'});
  assert.deepEqual(await of({line: RUNS}, 'working', false), {line: null, turns: false, card: 'Unreachable'});
  assert.deepEqual(await of({line: RUNS, working: RUNS}, 'working', false), {line: RUNS, turns: true, card: 'Unreachable'}, 'control: a turn heard here keeps its line, as before');
  const ended = {...RUNS, ended: true};
  assert.deepEqual(await of({line: ended, working: ended}, 'idle'), {line: ended, turns: false, card: 'Asleep'}, 'control: over, and on its way out');
});

const ASK = {id: 'ap', what: 'run a command', detail: 'ls', answering: null};
test('the bot asks something: Turns is told that it waits, whether the turn was heard here or the page opened with the card', async (t) => {
  const of = await home(t);
  assert.deepEqual(await of({line: RUNS, working: RUNS, ask: ASK}, 'blocked'), {line: RUNS, turns: 'waiting', card: 'Waiting for you'});
  assert.deepEqual(await of({ask: {...ASK, stored: true, seq: 2}}, 'blocked'), {line: null, turns: 'waiting', card: 'Waiting for you'});
  assert.deepEqual(await of({line: RUNS, working: RUNS}, 'working'), {line: RUNS, turns: true, card: 'Working'}, 'control: answered, it works again');
});

test('before the first fleet state, the Computer card follows the live turn and its end', async (t) => {
  const of = await home(t);
  const running = {line: RUNS, working: RUNS};
  assert.equal((await of({}, null)).card, 'Asleep');
  assert.equal((await of(running, null)).card, 'Working');
  assert.equal((await of({...running, ask: ASK}, null)).card, 'Waiting for you');
  assert.equal((await of(running, null, false)).card, 'Unreachable');
  const ended = {...RUNS, ended: true};
  assert.equal((await of({line: ended, working: ended}, null)).card, 'Asleep');
});

test('a working bot called unknown, for a message that got no turn of its own, is not asleep: the card says what the conversation does', async (t) => {
  const of = await home(t), card = async (...x) => (await of(...x)).card;
  assert.equal(await card({line: RUNS, working: RUNS}, 'unknown'), 'Working');
  assert.equal(await card({line: RUNS, working: RUNS, ask: ASK}, 'unknown'), 'Waiting for you');
  assert.equal(await card({line: RUNS, working: RUNS}, 'unknown', false), 'Unreachable');
  // Controls: a turn that failed is over, and what the stream does say of the bot stands.
  const ended = {...RUNS, ended: true};
  assert.equal(await card({}, 'unknown'), 'Asleep');
  assert.equal(await card({line: ended, working: ended}, 'unknown'), 'Asleep');
  assert.equal(await card({line: RUNS, working: RUNS}, 'idle'), 'Asleep');
});

test('and the conversation keeps its line when that message is told of, so the card has what it goes by', async (t) => {
  const p = await page(t, 0); p.state('idle'); p.reopen(); p.stored(user); p.pass(1500);
  p.state('working'); p.hear('turn_started'); p.pass(6000);
  p.hear('error', {native: {kind: 'terminal', terminal_state: 'error', error: {message: NO_TURN}}});
  const v = p.state('unknown');
  assert.ok(v.line && !v.line.ended && !v.line.leaving);
  assert.ok(p.pass(5000).line, 'and it stays');
  p.hear('error', {native: {error: {message: 'usage limit'}}});
  assert.equal(p.pass(300).line, null, 'control: a failure of the turn itself takes it');
});

test('Turns says it of the newest turn alone', async (t) => {
  await harness(t); // how turns.ts finds what it imports
  const {turns} = await import('../app/src/chat/turns.ts');
  const said = (key, role, min) => ({key, role, text: key, at: new Date(ASKED + min * MIN).toISOString()});
  const all = [said('a', 'user', 0), said('b', 'assistant', 1), said('c', 'user', 2), said('d', 'assistant', 3)];
  const took = (working) => turns(all, [], new Date(ASKED + 4 * MIN), working).shown.map((x) => x.took);
  assert.deepEqual(took('waiting'), ['Waiting for you', 'replied in 1m 0s'], 'also after an early reply');
  assert.deepEqual([took(true), took(false)], [['Working', 'replied in 1m 0s'], ['replied in 1m 0s', 'replied in 1m 0s']], 'control');
});
