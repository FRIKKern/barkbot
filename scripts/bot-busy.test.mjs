// While the bot works Enter sends nothing (app/src/chat/bot-busy.ts).
// The words stay in the box, a quiet line says why, and Enter goes again when the bot is done. The real hook, page and box, each
// against a stand-in: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, harness} from './lib/conversation-hook.mjs';
import {named} from './lib/app-lines.mjs';
import {pages} from './lib/home-page.mjs';
import {NO_TURN} from '../app/src/chat/run-failure.ts';

const NONE = {native: {kind: 'terminal', terminal_state: 'error', error: {message: NO_TURN}}}; // a message got no turn of its own
const text = {native: {params: {item: {type: 'text'}}}};
const turns = () => import('../app/src/chat/bot-busy.ts');

// ── The page's box ──
const NOW = 'You can send this now.';
/** The box, with what the page answers at Enter in the test's hands. */
async function box(t, start = {draft: 'and this'}) {
  t.mock.timers.enable({apis: ['setInterval']});
  const p = await pages(t, {newId: () => 'n', sentList: () => []}), page = await p.mount('components/Composer.tsx');
  let why = null, own; const sent = [], told = [];
  let v = page.draw({placeholder: '', stays: () => why, onSend: async (...x) => (sent.push(x), null), onBox: (b) => (own = b ?? own), start: {id: 'the-message', ...start}, historyKey: 'ada', onLook: (look) => void told.push(look)});
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  const el = (prompt().ref.current = Object.assign(new EventTarget(), {innerText: start.draft ?? '', children: [], replaceChildren() { this.innerText = ''; }, prepend() {}, focus() {}}));
  const see = async () => { await p.soon(); v = page.draw(); v = page.draw(); };
  return {
    sent, el, see, box: () => own, say: (w) => (why = w),
    enter: async () => { prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: el}); await see(); },
    line: () => v.all.find((x) => x.props?.className === 'composer-quiet')?.props.children || null,
    pass: async (ms) => { t.mock.timers.tick(ms); await see(); },
    round: (area, voiceChat) => page.draw({voiceChat}).all.find((x) => x.props?.area === area).props,
    dictate: () => v.all.find((x) => x.props?.label === 'Start voice input').props.onClick(),
    off: async (disabled) => { page.draw({disabled}); await see(); },
    /** The line over the box is this one; and what it says, and what the page was told of it. */
    over: async (line, waits) => { page.draw({sentToo: () => line, waits}); await see(); }, says: () => v.all.find((x) => x.props?.role === 'alert')?.props.children ?? null, told,
    status: () => v.all.filter((x) => x.props?.className === 'composer-quiet' && x.props.role === 'status').length,
    type: async (words) => { el.innerText = words; prompt().onInput({currentTarget: el, nativeEvent: {}}); await see(); },
  };
}
for (const [name, start] of [['words', {draft: 'and this'}], ['a picture alone', {pictures: [{id: 'p', name: 'image.png', data: '', src: 'data:,'}]}]]) test(`Enter with ${name} while the bot works sends nothing: it all stays, with a line for as long as it is so`, async (t) => {
  const b = await box(t, start);
  assert.equal(b.status(), 1, 'there before it says anything');
  b.say('Ada is still answering.');
  await b.enter();
  assert.deepEqual([b.sent.length, b.el.innerText, b.line()], [0, start.draft ?? '', 'Ada is still answering.']);
  b.say('Your last message is still on its way.'); await b.pass(500);
  assert.equal(b.line(), 'Your last message is still on its way.', 'it says what is so now');
  b.say(null); await b.pass(500);
  assert.equal(b.line(), NOW, 'the bot is done');
  await b.pass(60_000);
  assert.deepEqual([b.line(), b.sent.length], [NOW, 0], 'it says so for as long as it all stands there, and nothing goes by itself');
  await b.enter();
  assert.deepEqual([b.line(), b.sent.length], [null, 1]);
  assert.equal(b.sent[0][3].id, 'the-message', 'the same message, under its own id');
});
test('the line that it can be sent now is of what stood there at Enter: typed on, before or after, it goes', async (t) => {
  for (const when of ['before', 'after']) {
    const b = await box(t);
    b.say('Ada is still answering.'); await b.enter();
    if (when === 'before') { await b.type('and this too'); await b.pass(500); assert.equal(b.line(), 'Ada is still answering.', 'still so'); }
    b.say(null); await b.pass(500);
    if (when === 'after') { assert.equal(b.line(), NOW); await b.type('and this too'); await b.pass(500); }
    assert.equal(b.line(), null, when);
    t.mock.timers.reset();
  }
});
test('the bot at work again, the line says that; and it never says that it can go while the page sends nothing', async (t) => {
  const b = await box(t);
  b.say('Ada is still answering.'); await b.enter();
  b.say(null); await b.pass(500); assert.equal(b.line(), NOW);
  b.say('Ada is still answering.'); await b.pass(500); assert.equal(b.line(), 'Ada is still answering.');
  await b.off(true); b.say(null); await b.pass(500);
  assert.equal(b.line(), null);
  await b.off(false); await b.pass(500); assert.equal(b.line(), NOW, 'it can again, and all still stands there');
  b.say(''); await b.pass(500); assert.equal(b.line(), null, 'nothing holds it, but the conversation has stopped listening');
  b.say(null); await b.pass(500); assert.equal(b.line(), NOW);
});
test('more in the box than one message can have: it does not say that it can go', async (t) => {
  const b = await box(t, {pictures: Array.from({length: 30}, (_, i) => ({id: `p${i}`, name: 'image.png', data: '', src: 'data:,'}))});
  b.say('Ada is still answering.'); await b.enter(); assert.equal(b.line(), 'Ada is still answering.');
  b.say(null); await b.pass(500);
  assert.equal(b.line(), null);
});
test('the two voice tips say what a press will do, with the same button names', async (t) => {
  const b = await box(t, {});
  window.SpeechRecognition = class { start() {} stop() {} abort() {} };
  document.createTextNode = () => ({});
  const chat = b.round('send', false), mic = b.round('mic', false);
  assert.equal(chat.tip, 'Start voice chat');
  b.dictate();
  const on = [b.round('send', true), b.round('mic', true)];
  assert.deepEqual(on.map((x) => [x.label, x.pressed, x.tip]), [
    ['Start voice chat', true, 'Stop voice chat'], ['Start voice input', true, 'Stop dictation'],
  ]);
  b.dictate();
  assert.deepEqual(b.round('mic', false).tip, mic.tip);
  await b.type('hello');
  assert.equal(b.round('send', true).tip, undefined);
});
test('Enter while dictating and the bot works: the listening goes on; sent, it stops', async (t) => {
  const b = await box(t), heard = [];
  window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { heard.push('start'); } stop() { heard.push('stop'); } abort() { heard.push('abort'); } };
  globalThis.HTMLElement ??= class {};
  window.getSelection = () => null;
  document.createTextNode = () => ({}); document.createElement = () => ({appendChild() {}});
  Object.assign(b.el, {lastChild: null, appendChild() {}});
  b.dictate(); await b.see();
  b.say('Ada is still answering.'); await b.enter();
  assert.deepEqual([heard, b.sent.length], [['start'], 0]);
  b.say(null); await b.enter();
  assert.deepEqual([heard, b.sent.length], [['start', 'abort'], 1]);
});
test('the line is of what is in the box: emptied, it goes; and an empty box says nothing', async (t) => {
  const b = await box(t);
  b.say('Ada is still answering.');
  await b.enter(); await b.type(''); await b.pass(500);
  assert.equal(b.line(), null);
  await b.enter();
  assert.equal(b.line(), null);
});
test('a line said from outside (Send again) stands above an empty box too, till it is untrue', async (t) => {
  const b = await box(t, {});
  let on = 'Ada is still answering. Press Send again when Ada is done.';
  b.box().say(() => on); await b.see();
  assert.equal(b.line(), on);
  on = null; await b.pass(500);
  assert.equal(b.line(), null);
});

// ── The page: what holds a message, and what it says ──
async function home(t) {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000}); // the page asks for its computer every 5 s
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {}}); // no lock that outlives the test
  t.after(() => (nav ? Object.defineProperty(globalThis, 'navigator', nav) : delete globalThis.navigator));
  const none = () => {}, nothing = async () => null, settled = () => ({mount: none, again: none, pick: none, rename: none});
  const T = {state: 'idle', runs: false, sentAt: 0, heardAt: Date.now(), endedAt: 0, going: false}, said = [], tries = [];
  const convo = {turn: () => ({...T}), bubbles: [], ready: true, stopped: false, error: null, ask: null, working: null, picture: () => null, send: () => new Promise(none)};
  const p = await pages(t, {
    useConversation: () => ({...convo}), startChat: assert.fail, besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(none), MAYBE_NOT_GOT: 'busy',
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none, placeholderFor: () => '', MAY_HAVE_GONE: 'look first.', refusalReason: (e) => e.message,
    draftKept: {letGo: none, wentWith: none, wentAway: () => [], load: nothing, placed: none, hold: nothing, moving: none, again: none, returned: none},
  });
  const page = await p.mount('routes/index.tsx'), outbox = await import(`../app/src/chat/outbox.ts?page=${p.turn}`);
  const props = (prefs = {}) => ({
    chat: {host: {id: 'h', online: true}, botId: 'ada', sessionId: 's-1', startedAt: null, bots: [{id: 'ada', name: 'Ada'}], bot: 'Ada', sessions: {}},
    openBox: {current: {botId: 'ada', box: {say: (f) => said.push(f())}}}, onReturn: none, described: {notes: {}}, previews: {}, previewTimes: {}, state: null, working: [], waitingBots: [], unread: [],
    onOpened: none, onRenamed: none, onVoice: none, onPref: none, onPick: none, onKeep: none, onDraft: none, prefs, voice: {},
  });
  let v = page.draw(props());
  const see = async (now = {}, prefs) => { Object.assign(convo, now); await p.soon(); v = page.draw(prefs && props(prefs)); await p.soon(); return (v = page.draw()); };
  await see();
  return {kept: page.kept, outbox, T, said, tries, see, stays: () => v.part('Composer').stays(), viewer: () => v.all.find((x) => x.type === 'provider').props.value.stays(), send: (words) => v.part('Composer').onSend(words, [], [], {id: words, here: () => true}), page: () => v.part('Transcript')};
}
const STAYS = 'Ada is still answering. Send this after.', OURS = 'Your last message is on its way. Send this after.', WAITING = 'Ada is waiting for your answer in the conversation. Your message stays here.';
test('a conversation that has stopped listening: nothing holds a message, and the box hears that one would not go', async (t) => {
  const h = await home(t);
  assert.equal(h.stays(), null);
  await h.see({stopped: true});
  assert.deepEqual([h.stays(), h.viewer()], ['', '']);
  h.T.state = 'working'; assert.equal(h.stays(), STAYS, 'what holds it comes first');
});
test('what the page says at Enter: of a bot that works, of one\'s own message on its way, and nothing of a bot at rest', async (t) => {
  const h = await home(t);
  for (const [now, says] of [
    [{}, null], [{state: 'unknown'}, null], [{state: null}, null], [{endedAt: Date.now()}, null],
    [{state: 'working'}, STAYS], [{state: 'blocked'}, STAYS], [{state: 'unknown', runs: true}, STAYS], [{state: null, runs: true}, STAYS],
    [{going: true}, OURS], [{sentAt: Date.now()}, OURS], [{sentAt: Date.now() - 31_000}, null],
    [{state: 'working', heardAt: Date.now() - 121_000}, null], [{sentAt: Date.now() + 3_600_000}, null],
  ]) {
    Object.assign(h.T, {state: 'idle', runs: false, sentAt: 0, heardAt: Date.now(), endedAt: 0, going: false}, now);
    assert.deepEqual([h.stays(), h.viewer()], [says, says], JSON.stringify(now));
  }
});
test('a message whose files are being stored is on its way: the next stays', async (t) => {
  const h = await home(t);
  void h.send('look'); await h.see();
  assert.equal(h.stays(), OURS);
});
test('a message left by a page that is gone, read here but not sent from here, holds nothing', async (t) => {
  const h = await home(t), {kept, outbox} = h;
  kept.set('barkbot.out.ada.left', JSON.stringify({id: 'left', key: 'left', botId: 'ada', text: 'left over', items: [], since: 0, at: 1, page: 'gone', state: 'going'}));
  await outbox.left('ada', 's-1', {maybe: 'maybe', beside: (l) => l}, '');
  assert.equal(outbox.find('left')?.held.text, 'left over', 'this page has read it');
  void h.send('one'); await h.see();
  assert.equal(h.stays(), OURS);
  outbox.drop(outbox.find('one').out);
  assert.equal(h.stays(), null);
});
test('a card on the page holds a message for as long as it stands there; one the page does not show holds nobody past two minutes', async (t) => {
  const h = await home(t);
  const quietFor = (ms) => Object.assign(h.T, {state: 'blocked', heardAt: Date.now() - ms});
  for (const ask of [{id: 'q', questions: [{question: 'Which?', options: []}], answering: null}, {id: 'a', what: 'run ls', answering: null}]) {
    await h.see({ask});
    for (const ms of [0, 121_000, 3_600_000]) { quietFor(ms); assert.deepEqual([h.stays(), h.viewer()], [WAITING, WAITING], `${ask.id} ${ms}`); }
    // Answered, and the bot has not said so yet: it is the bot that is waited for.
    await h.see({ask: {...ask, answering: 'choice'}}); quietFor(0);
    assert.equal(h.stays(), STAYS);
  }
  await h.see({ask: null}); quietFor(0);
  assert.equal(h.stays(), STAYS);
  quietFor(121_000);
  assert.equal(h.stays(), null, 'Barkpark may still have it, but nobody can answer it here');
});
test('a card waits and the bot is called unknown: it holds a message as a bot at work does, and nobody for good', async (t) => {
  const h = await home(t);
  await h.see({ask: {id: 'a', what: 'run ls', answering: null}, botState: 'unknown'});
  for (const [ms, says] of [[0, WAITING], [119_000, WAITING], [121_000, null], [3_600_000, null]]) { Object.assign(h.T, {state: null, runs: true, heardAt: Date.now() - ms}); assert.equal(h.stays(), says, `${ms}`); }
});
test('Send again while a card waits says that, and sends nothing', async (t) => {
  const h = await home(t); let tries = 0;
  await h.see({error: 'busy', retry: async () => (tries++, null), ask: {id: 'a', what: 'run ls', answering: null}});
  h.page().onRetry();
  assert.deepEqual([tries, h.said], [0, ['Ada is waiting for your answer in the conversation.']]);
});
test('Send again, and the bot is at work as it is to go: the quiet line says so', async (t) => {
  const h = await home(t);
  await h.see({error: 'busy', retry: async () => { h.T.state = 'working'; return true; }});
  h.page().onRetry(); await h.see();
  assert.deepEqual(h.said, ['Ada is still answering. Press Send again after.']);
});
test('the line names no key: a phone has none, and with Send with ⌘↵ on it is another', async (t) => {
  const h = await home(t);
  await h.see({}, {sendWithCmdEnter: true});
  h.T.state = 'working';
  assert.equal(h.stays(), STAYS);
});
test('Send again while the bot works sends nothing and says so; after it, it sends', async (t) => {
  const h = await home(t); let tries = 0;
  h.T.state = 'working';
  await h.see({error: 'busy', retry: async () => (tries++, null)});
  assert.equal(h.page().error, 'Ada was busy and may not have got this one. Look in the conversation first.');
  h.page().onRetry();
  assert.deepEqual([tries, h.said], [0, ['Ada is still answering. Press Send again after.']]);
  h.T.state = 'idle'; h.page().onRetry();
  assert.equal(tries, 1);
});

// ── The three places that say what to do: the conversation, the line over the box, and the quiet line ──
const LATER = named('LATER'), outbox = () => import('../app/src/chat/outbox.ts');
const NOT = 'This message was not sent (the computer is offline).', WHEN = 'Send it again when the computer is reachable.';
/** Every line that can stand over the box, and whether it says to look first. */
const OVER = [
  ...['NO_ANSWER', 'MAYBE_SENT', 'OTHER_TAB', 'UNSEEN_TABS', 'EARLIER', 'SENT_TOO'].map((n) => [named(n), true]), [LATER, true], [`${NOT} ${LATER}`, true], [`${NOT} ${named('EARLIER')}`, true],
  ...['NO_ANSWER_SAFE', 'OTHER_TABS', 'NOT_SENT', 'NOT_OPENED', 'NOT_LISTENING', 'NO_COMPUTER', 'STOPPED_LISTENING', 'CLOSED', 'CANNOT_RUN_HERE', 'CANNOT_TAKE_FILES', 'NOT_OWN'].map((n) => [named(n), false]), ['Not kept, so add again: one.txt.', false], [null, false],
];
test('the quiet line, each of its lines under each line over the box: where that says to look in the conversation, this one keeps its reason and asks for nothing to be sent', async (t) => {
  const b = await box(t), {looks} = await outbox();
  let on; const say = async (line) => { on = line; b.box().say(() => on); await b.see(); };
  for (const [over, look] of OVER) {
    assert.equal(looks(over), look, over);
    await b.over(over);
    for (const [line, beside] of [[STAYS, 'Ada is still answering.'], [OURS, 'Your last message is on its way.'], [WAITING, WAITING], [NOW, null], ['Ada is still answering. Press Send again after.', 'Ada is still answering. Press Send again after.']]) {
      await say(line);
      assert.deepEqual([b.says(), b.line(), b.told.at(-1) ?? false], [over, look ? beside : line, look], `${over} / ${line}`);
    }
  }
});
test('the bot is done, and another tab sends a later version of what stands there: that it can go now is said no more; its person writes, and nothing asks for it either', async (t) => {
  const b = await box(t);
  b.say(STAYS); await b.enter(); b.say(null); await b.pass(500); assert.equal(b.line(), NOW);
  await b.over(LATER); assert.deepEqual([b.says(), b.line()], [LATER, null]);
  await b.over(null); assert.equal(b.line(), NOW, 'control: that line gone, it is said');
  await b.over(LATER); await b.type('and this, once more'); await b.pass(500); await b.over(null); assert.equal(b.line(), null);
});
test('Enter while the last message waits for its conversation: over words that may have gone it is not said to press Enter again', async (t) => {
  const b = await box(t), {ADVICE} = await outbox(), WAITS = named('ONE_AT_A_TIME');
  await b.off(true); await b.over(null, WAITS); await b.enter(); assert.equal(b.says(), WAITS);
  await b.over(LATER, WAITS); assert.ok(b.says().startsWith('Your last message has not gone yet.') && b.says().endsWith(LATER), b.says());
  assert.ok(!ADVICE.some(([advice]) => b.says().includes(advice)), b.says());
});

// ── The conversation: what is heard of the bot's turn ──
/** The hook against a bot that takes one message at a time; what comes meanwhile gets no turn of its own (`without`). Barkpark's answers take \`post()\` ms, a turn starts \`start()\` ms later. */
async function live(t, {post = () => 0, start = () => 400, shut = () => 700} = {}) {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse(AT)});
  const bot = {given: [], without: [], running: false, freeAt: 0, posted: []};
  let h;
  const take = (words) => {
    if (bot.running || Date.now() < bot.freeAt) { bot.without.push(words); h.say('error', NONE); h.fleet('unknown'); return; }
    bot.given.push(words); bot.running = true; h.fleet('working'); h.say('turn_started'); h.view();
  };
  h = await harness(t, {answer: async () => ({}), send: async (_s, words) => { await new Promise((r) => setTimeout(r, post())); bot.posted.push([words, Date.now()]); setTimeout(() => take(words), start()); return {accepted: true}; }});
  const {heldBy} = await turns();
  const soon = async () => { for (let i = 0; i < 40; i++) await null; };
  const l = {
    h, bot, take, held: () => heldBy(h.view().turn()),
    /** Enter: nothing is sent while something holds it. */
    enter: async (words) => { const by = l.held(); if (!by) { void h.view().send(words); await soon(); } h.view(); return by; },
    pass: async (ms) => { for (let k = 0; k < ms; k += 50) { t.mock.timers.tick(50); await soon(); h.view(); } },
    done: async (fails) => { bot.running = false; bot.freeAt = Date.now() + shut(); h.say(fails ? 'error' : 'turn_completed', fails ? {native: {error: {message: 'usage limit'}}} : {}); h.fleet(fails ? 'unknown' : 'idle'); h.view(); await soon(); },
    said: () => ((v) => [...v.bubbles, ...(v.resting ? [v.resting] : [])].filter((b) => b.role === 'user' && !b.seq).map((b) => [b.text, !!b.sending, b === v.resting]))(h.view()),
  };
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Done.', inserted_at: AT, metadata: {}});
  h.fleet('idle'); await l.pass(5000);
  return l;
}
test('from Enter till the turn is over the next message is held, whatever is heard first; at rest it goes in the same moment', async (t) => {
  const l = await live(t, {post: () => 800, start: () => 2000});
  const at = Date.now();
  assert.equal(await l.enter('one'), null);
  assert.equal(l.held(), 'ours', 'being sent'); await l.pass(1000);
  assert.equal(l.bot.posted[0][1] - at, 800, 'not a moment later than before');
  assert.equal(l.held(), 'ours', 'taken, and no turn yet'); await l.pass(2000);
  assert.equal(l.held(), 'bot'); await l.done();
  assert.equal(l.held(), null);
});
async function afterClockChange(t, change) {
  try {
    const l = await live(t, {post: () => 100, start: () => 4000}), {h, bot} = l;
    // An earlier turn from another device. Only the page's clock is about to change.
    h.fleet('working'); h.say('turn_started');
    assert.ok(h.view().line);
    const ended = Date.now();
    h.say('turn_completed'); h.fleet('idle');
    await l.pass(120_000);
    assert.deepEqual([h.view().line, h.view().turn().endedAt, l.held()], [null, ended, null]);
    t.mock.timers.setTime(Date.now() + change);
    const at = Date.now();
    assert.deepEqual([at, h.view().turn().sentAt, bot.posted], [ended + 120_000 + change, 0, []]);
    assert.equal(await l.enter('Compare the plans'), null);
    await l.pass(2000);
    assert.deepEqual(bot.posted, [['Compare the plans', at + 100]]);
    assert.deepEqual([h.view().turn().going, h.view().line, bot.given], [false, null, []]);
    const by = await l.enter('Include tax');
    await l.pass(2100); // the first turn starts, well past when a second post would have arrived
    assert.deepEqual(bot.given, ['Compare the plans']);
    assert.deepEqual([by, bot.posted], ['ours', [['Compare the plans', at + 100]]]);
    assert.equal(l.held(), 'bot');
    await l.done();
    assert.equal(l.held(), null);
  } finally {
    t.mock.timers.reset();
  }
}
test('clock set back ten minutes after a turn: the next accepted message holds Enter until its turn starts', (t) => afterClockChange(t, -600_000));
test('steady clock after a turn: the next accepted message holds Enter until its turn starts', (t) => afterClockChange(t, 0));
test('clock set forward ten minutes after a turn: the next accepted message holds Enter until its turn starts', (t) => afterClockChange(t, 600_000));
test('a turn starts before the post is answered: acceptance adds no hold of its own', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse(AT)});
  try {
    const posted = [], {heldBy} = await turns();
    const h = await harness(t, {send: async (_s, words) => {
      posted.push(words);
      h.fleet('working'); h.say('turn_started');
      return {accepted: true};
    }});
    h.fleet('idle');
    assert.equal(heldBy(h.view().turn()), null);
    assert.equal(await h.view().send('Compare the plans'), null);
    const turn = h.view().turn();
    assert.deepEqual([posted, turn.going, turn.sentAt, heldBy(turn)], [['Compare the plans'], false, 0, 'bot']);
    h.say('turn_completed'); h.fleet('idle');
    assert.equal(heldBy(h.view().turn()), null);
  } finally {
    t.mock.timers.reset();
  }
});
test('Enter as the answer ends: the message stands there at once, and goes to Barkpark when the bot has finished', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000); await l.done(); await l.pass(200);
  const at = Date.now();
  assert.equal(await l.enter('two'), null);
  assert.deepEqual(l.said().at(-1), ['two', true, true], 'shown, and on its way');
  assert.equal(l.held(), 'ours');
  await l.pass(4000);
  const waited = l.bot.posted[1][1] - at;
  assert.ok(waited >= 2800 && waited < 3000, `${waited}`);
  assert.deepEqual([l.bot.given, l.bot.without], [['one', 'two'], []]);
});
test('while it waits those seconds, the last words of the answer still land above it, as that answer', async (t) => {
  const l = await live(t), {h} = l;
  await l.enter('one'); await l.pass(1000); await l.done(); await l.pass(200); await l.enter('two');
  h.stored({seq: 3, role: 'user', source_markdown: 'one', inserted_at: AT, metadata: {}});
  h.stored({seq: 4, role: 'assistant', source_markdown: 'The late one.', inserted_at: AT, metadata: {}});
  let v = h.view();
  assert.equal(v.bubbles.at(-1).text, 'The late one.');
  assert.equal(v.resting.text, 'two');
  await l.pass(4000); v = h.view();
  assert.equal(v.resting, null);
  assert.deepEqual(v.bubbles.slice(-2).map((b) => b.text), ['The late one.', 'two']);
});
test('… also after a failed turn; and long after a turn, or with the clock set back, there is no wait', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000); await l.done(true); await l.enter('two'); await l.pass(4000);
  assert.deepEqual([l.bot.given, l.bot.without], [['one', 'two'], []]);
  const {rest} = await turns();
  assert.equal(rest(Date.now() - 3000), 0);
  assert.equal(rest(Date.now() + 3_600_000), 0);
  assert.equal(rest(0), 0);
});
test('a turn asked for on another device holds it too, and so does a card', async (t) => {
  const l = await live(t);
  l.take('from the phone');
  assert.equal(l.held(), 'bot');
  l.h.say('approval_requested', {approval_id: 'ap', native: {tool_name: 'Bash', input: {command: 'ls'}}}); l.h.fleet('blocked');
  assert.equal(l.held(), 'bot');
});
test('a message gets no turn of its own: the turn that runs goes on, all of its answer is there, and the line says so, also when a card is answered', async (t) => {
  const l = await live(t), {h} = l, {MAYBE_NOT_GOT} = await import('../app/src/chat/useConversation.ts');
  await l.enter('one'); await l.pass(1000);
  h.say('item_started', text); h.say('text_delta', {native: {delta: 'First half.'}}); h.view();
  l.take('sent all the same'); await l.pass(1000);
  let v = h.view();
  assert.deepEqual([v.error, typeof v.retry, l.bot.without], [MAYBE_NOT_GOT, 'function', ['sent all the same']]);
  assert.equal(l.held(), 'bot', 'the bot is still at work');
  h.say('approval_requested', {approval_id: 'ap', native: {tool_name: 'Bash', input: {command: 'ls'}}}); void h.view().answer('allow'); await l.pass(50);
  assert.equal(h.view().error, MAYBE_NOT_GOT);
  h.fleet('working'); h.say('text_delta', {native: {delta: ' Second half.'}}); h.say('item_completed', text); await l.done(); await l.pass(300);
  v = h.view();
  assert.equal(v.working, null);
  assert.deepEqual(h.replies(v).slice(-2), ['First half.', 'Second half.'], 'Barkpark has them as two');
});
const NOT_GOT = 'The bot was busy and may not have got this one';
for (const away of [31_000, 300_000]) test(`the computer is away ${away / 1000} s: of two messages the first gets a turn and the second none, and that is said`, async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('one'); await l.pass(31_000);
  assert.equal(await l.enter('two'), null, 'the page has waited long enough');
  await l.pass(away);
  l.take('one'); l.take('two'); await l.pass(500);
  assert.deepEqual([l.h.view().error, typeof l.h.view().retry], [NOT_GOT, 'function']);
  await l.done(); await l.pass(60_000);
  assert.equal(l.h.view().error, NOT_GOT, 'and stays said: that message has had no turn');
});
test('… also when that is heard before the first one\'s turn is', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('one'); await l.pass(31_000); await l.enter('two'); await l.pass(60_000);
  l.h.say('error', NONE); l.take('one'); await l.pass(500);
  assert.equal(l.h.view().error, NOT_GOT);
});
for (const ms of [700, 1500]) test(`that mine gets no turn is heard before Barkpark's answer to it is (${ms} ms): it is said`, async (t) => {
  const l = await live(t, {post: () => ms, start: () => 10_000_000});
  await l.enter('mine'); await l.pass(100);
  l.take('from the phone'); await l.pass(300);
  l.h.say('error', NONE); await l.pass(3000);
  assert.equal(l.h.view().error, NOT_GOT);
});
for (const ms of [100, 200]) test(`the phone's turn is heard 150 ms after Barkpark's quick answer to mine (${ms} ms), and mine gets none: it is said, and stays said`, async (t) => {
  const l = await live(t, {post: () => ms, start: () => 10_000_000});
  await l.enter('mine'); await l.pass(ms + 150);
  l.take('from the phone'); await l.pass(200); l.h.say('error', NONE); await l.pass(500);
  assert.deepEqual([l.h.view().error, typeof l.h.view().retry], [NOT_GOT, 'function']);
  await l.pass(20_000); await l.done(); await l.pass(60_000);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('mine gets no turn while the phone\'s is still starting: the line does not go as that turn begins', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('mine'); await l.pass(500); l.h.say('error', NONE); await l.pass(1000);
  l.take('from the phone'); await l.pass(500);
  assert.equal(l.h.view().error, NOT_GOT);
  await l.done(); await l.pass(5000); l.take('and another'); await l.pass(500);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('two of mine with the computer away, another bot picked and back: the one that gets no turn is told of; and picked once more, still', async (t) => {
  const l = await live(t, {start: () => 10_000_000}), {h} = l;
  await l.enter('one'); await l.pass(31_000); await l.enter('two'); await l.pass(5000);
  h.pick('another'); await l.pass(5000); h.pick('session'); h.reopen(); await l.pass(5000);
  l.take('one'); l.take('two'); await l.pass(500);
  assert.equal(h.view().error, NOT_GOT);
  h.pick('another'); assert.equal(h.view().error, null, 'not another bot\'s'); h.pick('session');
  assert.equal(h.view().error, NOT_GOT);
});
test('two of mine and one of the phone\'s, the computer back: the first gets a turn and both others none, and it stays said', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('one'); await l.pass(31_000); await l.enter('two'); await l.pass(60_000);
  l.h.say('error', NONE); await l.pass(50); l.h.say('error', NONE); await l.pass(900); l.take('one'); await l.pass(20_000);
  assert.equal(l.h.view().error, NOT_GOT);
  await l.done(); await l.pass(5000);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('a page just loaded cannot know whose it is: told; after a turn it has heard run for a while, no more', async (t) => {
  const l = await live(t);
  l.take('from the phone'); l.h.say('error', NONE); await l.pass(500);
  assert.equal(l.h.view().error, NOT_GOT);
  l.h.view().dismiss(); await l.pass(6000); l.h.say('error', NONE);
  assert.equal(l.h.view().error, null);
});
test('a quick turn that ends within a second settles nothing yet: a message said to get none in its last moment is told of', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('mine'); await l.pass(200); l.take('from the phone'); await l.pass(500); await l.done(); await l.pass(300);
  l.h.say('error', NONE);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('the line goes when its person takes it away, or sends', async (t) => {
  const l = await live(t);
  const again = async () => { l.h.say('error', NONE); await l.pass(50); assert.equal(l.h.view().error, NOT_GOT); };
  await again(); l.h.view().dismiss();
  assert.deepEqual([l.h.view().error, l.h.view().retry, l.h.view().dismiss], [null, undefined, undefined]);
  await again(); await l.enter('more');
  assert.equal(l.h.view().error, null);
});
// The reader's stories, by their names: the bot is at work as the message is about to go.
const comesBack = async (l, sent, words) => {
  assert.equal(await sent, '', 'the words come back, with no error');
  assert.deepEqual([l.bot.posted.some(([w]) => w === words), l.bot.without, l.h.view().resting, l.said().some(([w]) => w === words), l.held()], [false, [], null, false, 'bot']);
  await l.done(); await l.pass(4000); await l.enter(words); await l.pass(1000);
  assert.deepEqual([l.bot.given.at(-1), l.bot.without], [words, []]);
};
test('turnInRest: another device\'s turn begins in the three seconds after ours', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000); await l.done(); await l.pass(900);
  const sent = l.h.view().send('two'); await l.pass(500);
  assert.equal(l.h.view().resting.text, 'two');
  l.take('from the phone'); await l.pass(3000);
  await comesBack(l, sent, 'two');
});
test('turnInUpload: another device\'s turn begins as the picture is stored', async (t) => {
  let stored;
  const l = await live(t);
  l.h.transport.upload = () => new Promise((ok) => (stored = ok));
  const m = {id: 'm', key: 'k'}, sent = l.h.view().send('look', [{data: 'eA==', name: 'a.png'}], undefined, m); await l.pass(500);
  l.take('from the phone'); await l.pass(500);
  stored({id: 'f', media_type: 'image/png', byte_size: 1}); await l.pass(100);
  assert.equal(await sent, '');
  assert.equal(l.held(), 'bot');
  await l.done(); await l.pass(4000);
  void l.h.view().send('look', [{data: 'eA==', name: 'a.png'}], undefined, m); await l.pass(1000);
  assert.deepEqual([l.bot.given.at(-1), l.bot.without], ['look', []]);
});
test('enterAtOpen: Enter just after a reload, and the bot is heard to work before it goes', async (t) => {
  const l = await live(t);
  l.h.pick('another'); l.h.pick('session'); l.h.fleet(null); l.h.reopen();
  assert.equal(l.held(), null, 'nothing is known yet');
  l.take('from before'); // the page hears it as its stream opens
  await comesBack(l, l.h.view().send('two'), 'two');
});
test('fleetAway: the bots\' stream is away and still says that it works, and its answer is whole: it is done', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000);
  assert.equal(l.held(), 'bot');
  l.h.say('turn_completed'); l.bot.running = false; await l.pass(300);
  assert.equal(l.held(), null);
  await l.enter('two'); await l.pass(4000);
  assert.equal(l.held(), 'bot', 'its next turn is heard by itself');
  assert.deepEqual([l.bot.given, l.bot.without], [['one', 'two'], []]);
});
test('the bot is idle again and its last answer is late: the page waits for that, and holds nobody', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000);
  l.h.drop(); l.h.fleet('idle'); l.h.view();
  assert.equal(l.held(), null);
});
test('another device\'s message gets no turn while ours is answered, and the bot is said to be unknown: it still works', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(10_000); l.take('from the phone'); await l.pass(500);
  assert.equal(l.held(), 'bot');
});
test('bothRest: another tab\'s message goes at the same moment and gets the turn: that ours got none is said, and stays said', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000); await l.done(); await l.pass(900); await l.enter('two'); await l.pass(2150);
  l.take('from the other tab'); await l.pass(1000);
  assert.deepEqual([l.bot.without, l.h.view().error], [['two'], NOT_GOT]);
  await l.pass(9000); await l.done(); await l.pass(5000);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('heldAfterNone: that it gets no turn is heard before Barkpark\'s answer: the next message is held by the bot\'s turn alone', async (t) => {
  const l = await live(t, {post: () => 900, start: () => 10_000_000});
  await l.enter('mine'); await l.pass(100); l.take('from the phone'); await l.pass(200); l.h.say('error', NONE); await l.pass(2000);
  assert.equal(l.held(), 'bot');
  await l.done(); await l.pass(100);
  assert.equal(l.held(), null);
});
// Send again, pressed on its line, and another turn begins before it goes.
const pressed = async (l, line) => {
  const v = l.h.view(); assert.deepEqual([v.error, typeof v.retry], [line, 'function']);
  const again = v.retry(); await l.pass(500);
  l.take('from the phone'); await l.pass(4000);
  assert.equal(await again, true);
  const now = l.h.view();
  assert.deepEqual([now.error, typeof now.retry, now.resting, l.held()], [line, 'function', null, 'bot'], 'the line and Send again still stand');
  await l.done(); await l.pass(5000);
  assert.equal(l.h.view().error, line);
  const went = l.bot.given.length;
  void l.h.view().retry(); await l.pass(1000);
  assert.deepEqual([l.bot.given.length, l.h.view().error], [went + 1, null], 'pressed again, it goes, and the line with it');
};
test('Send again after a failed turn, stopped by the phone\'s: the line and the button stand', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000); await l.done(true); await l.pass(300);
  await pressed(l, 'usage limit');
  assert.deepEqual(l.bot.given, ['one', 'from the phone', 'one']);
});
test('Send again of a message that got no turn, stopped by another of the phone\'s: the line and the button stand', async (t) => {
  const l = await live(t, {start: () => 0});
  l.take('the phone\'s first'); await l.h.view(); l.h.say('error', NONE); await l.pass(500); await l.done(); await l.pass(300);
  await pressed(l, NOT_GOT);
});
test('the line of one message stands when another is tried and comes back to the box; when that goes, the line goes', async (t) => {
  const l = await live(t);
  l.take('from the phone'); l.h.say('error', NONE); await l.pass(500); await l.done(); await l.pass(300);
  const sent = l.h.view().send('another'); await l.pass(500); l.take('from the phone again'); await l.pass(4000);
  assert.deepEqual([await sent, l.h.view().error], ['', NOT_GOT]);
  await l.done(); await l.pass(5000); void l.h.view().send('another'); await l.pass(1000);
  assert.deepEqual([l.bot.given.at(-1), l.h.view().error], ['another', null]);
});
test('Send again that Barkpark does not take says why, as before', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(1000); await l.done(true); await l.pass(5000);
  l.h.transport.send = async () => ({failed: 'The computer is not there.'});
  const again = l.h.view().retry(); await l.pass(500);
  assert.notEqual(await again, true);
  assert.equal(l.h.view().error, 'The computer is not there.');
});
// A line told while a message's picture is on its way up is not that message's: it stands when that goes.
const inUpload = async (t, tell, line) => {
  let stored; const l = await live(t);
  l.h.transport.upload = () => new Promise((ok) => (stored = ok));
  const sent = l.h.view().send('look', [{data: 'eA==', name: 'a.png'}]); await l.pass(500);
  await tell(l);
  assert.match(l.h.view().error ?? '', line);
  stored({id: 'f', media_type: 'image/png', byte_size: 1}); await l.pass(300);
  assert.equal(await sent, null);
  assert.deepEqual(l.bot.posted.map(([w]) => w), ['look'], 'it went');
  assert.match(l.h.view().error ?? '', line, 'and the line stands');
  return l;
};
test('stoppedInUpload: the conversation stops listening meanwhile: the line and Listen again stand', async (t) => {
  const l = await inUpload(t, async (l) => { for (const s of [1, 2, 4, 8, 16, 0]) { l.h.shut(); await l.pass(s * 1000 + 100); } }, /stopped listening/);
  assert.equal(typeof l.h.view().listen, 'function');
});
test('reconnectingInUpload: the stream is away meanwhile: that is still said', async (t) => {
  await inUpload(t, async (l) => { l.h.drop(); await l.pass(2500); }, /Reconnecting/);
});
test('noneInUpload: an earlier message is told of meanwhile: that is still said, with Send again', async (t) => {
  const l = await inUpload(t, async (l) => { l.h.say('error', NONE); await l.pass(300); }, /may not have got/);
  assert.equal(typeof l.h.view().retry, 'function');
});

// What settles a message, and what does not (bot-busy.ts owedOf): each of these would else be silent.
test('settles nothing: a turn that had begun before mine was taken, however long it runs', async (t) => {
  const l = await live(t);
  l.take('from the phone'); await l.pass(121_000);
  assert.equal(await l.enter('mine'), null, 'nothing heard for two minutes'); await l.pass(1000);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('settles nothing: the same, with no answer from Barkpark to mine yet', async (t) => {
  const l = await live(t, {post: () => 5000});
  l.take('from the phone'); await l.pass(121_000);
  await l.enter('mine'); await l.pass(500); l.h.say('error', NONE);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('settles nothing yet: five seconds of a turn, when one was told of two seconds ago', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('mine'); await l.pass(500); l.take('from the phone'); await l.pass(4000);
  l.h.say('error', NONE); l.h.view().dismiss(); await l.pass(2000);
  l.h.say('error', NONE);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('settles nothing: a turn that fails', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('mine'); await l.pass(500); l.take('from the phone'); await l.pass(1000); await l.done(true); await l.pass(10_000);
  l.h.say('error', NONE); await l.pass(500);
  l.take('from the phone again'); await l.pass(500); // takes the failed turn's own line away
  assert.equal(l.h.view().error, NOT_GOT);
});
test('settles nothing: a turn heard from its middle, as it may have begun before', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  await l.enter('mine'); await l.pass(500);
  l.h.fleet('working'); l.h.say('item_started', text); l.h.say('text_delta', {native: {delta: 'in the middle'}}); await l.pass(10_000);
  l.h.say('error', NONE);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('mine has its turn, and the phone\'s gets none meanwhile: nothing is said of it', async (t) => {
  const l = await live(t);
  await l.enter('mine'); await l.pass(10_000);
  l.take('from the phone'); await l.pass(500);
  assert.equal(l.h.view().error, null);
  await l.done(); await l.pass(60_000); await l.enter('more'); await l.pass(10_000); l.take('and again');
  assert.equal(l.h.view().error, null);
});
test('another page\'s message gets no turn: nothing is said of it here, and the turn goes on', async (t) => {
  const l = await live(t);
  await l.enter('one'); await l.pass(40_000);
  l.take('from the phone');
  const v = l.h.view();
  assert.deepEqual([v.error, l.held()], [null, 'bot']);
  await l.done(); assert.equal(l.held(), null);
});

// ── A turn that ends, or seems to, while the stream is away (useConversation.ts unseen). ──
/** The stream drops, the turn is over meanwhile as the bot's state then says, and 30 s pass with the stream back. */
const lost = async (l, state) => { l.h.drop(); l.bot.running = false; l.h.fleet(state); await l.pass(500); l.h.reopen(); await l.pass(30_000); };
const STOPPED = /may have stopped/;
for (const state of ['idle', 'unknown']) test(`a turn is over in a drop (${state}): the next message is held while the page still waits for its answer, and no longer`, async (t) => {
  const l = await live(t); await l.enter('one'); await l.pass(1000);
  l.h.drop(); l.bot.running = false; l.h.fleet(state); await l.pass(500);
  assert.equal(l.held(), state === 'idle' ? null : 'bot');
  l.h.reopen(); await l.pass(30_000);
  assert.equal(l.held(), null);
  await l.enter('two'); await l.pass(1000);
  assert.deepEqual([l.bot.given, l.bot.without, l.h.view().error], [['one', 'two'], [], null]);
});
test('a card heard live stays while the bot is called unknown and the connection blinks: it holds a message, for two silent minutes', async (t) => {
  const l = await live(t); await l.enter('one'); await l.pass(1000);
  l.h.say('approval_requested', {approval_id: 'ap', native: {tool_name: 'Bash', input: {command: 'ls'}}}); l.h.fleet('blocked');
  l.h.fleet('unknown'); l.h.drop(); await l.pass(500); l.h.reopen(); await l.pass(30_000);
  assert.deepEqual([l.h.view().ask?.id, l.held()], ['ap', 'bot']);
  await l.pass(120_000);
  assert.deepEqual([l.h.view().ask?.id, l.held()], ['ap', null]);
});
test('settles nothing: a turn that is found to have failed in a drop; one that ended well in it does', async (t) => {
  for (const [state, line] of [['unknown', NOT_GOT], ['idle', null]]) {
    const l = await live(t, {start: () => 10_000_000});
    await l.enter('mine'); await l.pass(500); l.take('from the phone'); await l.pass(1000);
    await lost(l, state); l.h.say('error', NONE); await l.pass(500);
    assert.equal(l.h.view().error, line, state);
    t.mock.timers.reset();
  }
});
test('the page says that the bot may have stopped, and a message gets no turn of its own: the bot lives, and only that is said', async (t) => {
  const l = await live(t); await l.enter('one'); await l.pass(1000); await lost(l, 'unknown');
  assert.match(l.h.view().error, STOPPED);
  l.h.say('error', NONE); await l.pass(30_000);
  assert.equal(l.h.view().error, NOT_GOT);
});
test('a message may not have been got, and then the turn stops in a drop: the first line stands, with Send again', async (t) => {
  const l = await live(t, {start: () => 10_000_000});
  l.take('from the phone'); l.h.say('error', NONE); await l.pass(500);
  assert.equal(l.h.view().error, NOT_GOT);
  await lost(l, 'unknown');
  assert.deepEqual([l.h.view().error, typeof l.h.view().retry], [NOT_GOT, 'function']);
});

test('a conversation left while its silence is being timed says nothing of the next one: a message there is still held', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const h = await harness(t, {auto: false, send: async () => ({accepted: true})}), {heldBy} = await turns();
  const row = (seq, role, words) => h.row({seq, role, source_markdown: words, inserted_at: AT, metadata: {}});
  const main = () => h.streams.findLast((s) => s.onopen), open = () => { main().readyState = 1; main().onopen(); };
  const pass = (ms) => { for (let k = 0; k < ms; k += 100) t.mock.timers.tick(100), h.view(); };
  h.fleet('idle'); open();
  for (const r of [row(1, 'user', 'Hi'), row(2, 'assistant', 'Hello.')]) main().dispatchEvent(r); // its three seconds begin
  h.pick('another'); h.fleet('idle'); open();
  await h.view().send('mine'); pass(500);
  main().readyState = 0; main().onerror(); pass(500); open(); main().dispatchEvent(row(1, 'user', 'mine')); h.view();
  assert.equal(heldBy(h.view().turn()), 'ours');
  pass(2500); // the other one's three seconds are over, this one's are not
  assert.equal(heldBy(h.view().turn()), 'ours');
});

const RUNS = Number(process.env.RUNS ?? 150);
test(`${RUNS} orders of events, Barkpark and the bot slow and quick: what is sent is given to the bot once, in order, each in a turn of its own`, async (t) => {
  let held = 0, rested = 0;
  for (let seed = 1; seed <= RUNS; seed++) await t.test(`seed ${seed}`, async (t) => {
    let s = seed * 7919; const roll = (k) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % k; };
    const l = await live(t, {post: () => roll(3) ? roll(400) : roll(8000), start: () => roll(4) ? roll(2500) : roll(15_000), shut: () => 300 + roll(2500)}), sent = [];
    for (let i = 0; i < 16; i++) {
      if (roll(5) < 3) { const w = `m${i}`; if (await l.enter(w)) held++; else { sent.push(w); if (l.said().at(-1)?.[2]) rested++; } }
      else if (l.bot.running) await l.done(roll(5) === 0);
      await l.pass(50 * (1 + roll(roll(4) ? 20 : 120)));
    }
    for (let k = 0; k < 4; k++) { if (l.bot.running) await l.done(); await l.pass(26_000); }
    assert.deepEqual([l.bot.given, l.bot.without], [sent, []]);
    assert.equal(l.held(), null, 'and nothing is held for ever');
  });
  assert.ok(held > RUNS && rested > 5, `the orders had it all in them: ${held} held, ${rested} waited out a turn's end`);
});
