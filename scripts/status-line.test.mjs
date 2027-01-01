// The conversation's live status (app/src/chat/status-line.ts, Transcript's .sr-status): "<bot> replied"
// only for a reply that lands while the conversation is open, as on the oracle. Before, the replayed
// stored rows of any conversation ending in a reply made it say "<bot> replied" on every open and
// reload. The captures hold both sides: a resting conversation ending in the bot's row with the status
// empty, and the states taken right after a live reply reading "Oracle replied". Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path, readState } from './lib/data.mjs';
import { pages } from './lib/home-page.mjs';
import { firstUnseen } from '../app/src/chat/seen.ts';
import { newReply, once, statusLine } from '../app/src/chat/status-line.ts';

const OPENED = Date.parse('2026-12-12T10:00:00Z');
const before = '2026-12-12T09:59:00Z', after = '2026-12-12T10:00:05Z';
const old = [{ key: 'seq-1', role: 'user', text: 'apples please', seq: 1 }, { key: 'seq-2', role: 'assistant', text: 'Here are the apples.', seq: 2, at: before }];
const line = (bubbles, more = {}) => statusLine('Ada', { ask: null, working: null, bubbles, live: true, openedAt: OPENED, turned: false, ...more }).words;
const working = { label: '', leaving: false, first: true, held: false, since: OPENED };

// What a capture's out-of-sight status (the 1 x 1 role=status at -1,-1 under the page) says, and the role of its last message.
const said = (id) => {
  const s = readState(`${id}.json`);
  const status = s.elements.filter((e) => e.role === 'status' && e.box?.[0] === -1 && e.box?.[1] === -1 && e.box?.[2] === 1);
  const words = status.flatMap((x) => s.elements.filter((e) => e.parent === x.i && e.text).map((e) => e.text));
  const last = s.elements.filter((e) => e.role === 'article' && e.dataRole).at(-1)?.dataRole;
  return { words, last };
};

test('the oracle: a conversation resting on the bot\'s reply has the status empty; right after a live reply it reads replied', () => {
  for (const id of ['oracle-turn-1040', 'oracle-main-1280', 'oracle-library']) assert.deepEqual(said(id), { words: [], last: 'assistant' }, id);
  for (const id of ['oracle-pictures-sent', 'oracle-file-sent', 'oracle-choice-answered']) assert.deepEqual(said(id).words, ['Oracle replied'], id);
});

test('a conversation opened on a stored reply says nothing, before and after its rows replay', () => {
  assert.equal(line([]), '');
  assert.equal(line(old), '', 'an old stored reply is not news');
  // No time on the row (a stand-in's row): still not news.
  assert.equal(line([old[0], { ...old[1], at: undefined }]), '');
});

test('a reply that lands while it is open says replied, once its turn is over', () => {
  const live = [...old, { key: 'local-1', role: 'user', text: 'and pears' }, { key: 'k-9', role: 'assistant', text: 'Pears are soft.' }];
  assert.equal(line(live, { working }), 'Ada is working');
  assert.equal(line(live, { working: { ...working, ended: true } }), 'Ada replied');
  assert.equal(line(live), 'Ada replied', 'heard live: no stored row yet');
  // A reconnect's tail lands the reply as a stored row written after the page opened.
  assert.equal(line([...old, { key: 'seq-3', role: 'assistant', text: 'Late.', seq: 3, at: after }]), 'Ada replied');
  // A turn this page saw: its reply is news whatever the server's clock wrote on the row.
  assert.equal(line([...old, { key: 'seq-3', role: 'assistant', text: 'Late.', seq: 3, at: before }], { turned: true }), 'Ada replied');
});

test('questions, asks and Working read as before; the person\'s own last message says nothing', () => {
  assert.equal(line(old, { ask: { id: 'a', what: 'ask you something', detail: null, answering: null, questions: [{ question: 'Which tree?', header: null, multi: false, options: [] }] } }), 'Ada asked: Which tree?');
  assert.equal(line(old, { ask: { id: 'a', what: 'write a.txt', detail: null, answering: null } }), 'Ada asks to write a.txt');
  assert.equal(line(old, { working }), 'Ada is working');
  assert.equal(line(old, { working: { ...working, leaving: true } }), '');
  assert.equal(line([...old, { key: 'local-1', role: 'user', text: 'hi' }], { turned: true }), '');
  assert.equal(newReply(undefined, OPENED, true), false);
});

test('a question that ends in the word replied is asked aloud, also over a reply that was told of already, and so is an ask', () => {
  const m = {}, bubbles = [...old, { key: 'k-9', role: 'assistant', text: 'Pears are soft.' }];
  const hear = (more) => once(m, statusLine('Ada', { ask: null, working: null, bubbles, live: true, openedAt: OPENED, turned: true, ...more }));
  const ask = (question) => ({ id: 'a', what: 'say that Bob replied', detail: null, answering: null, ...(question && { questions: [{ question, header: null, multi: false, options: [] }] }) });
  assert.deepEqual(hear({}), { words: 'Ada replied', reply: 'k-9' });
  assert.equal(hear({ working }).words, 'Ada is working');
  assert.deepEqual(hear({ ask: ask('Say so once Bob has replied') }), { words: 'Ada asked: Say so once Bob has replied', reply: '' });
  assert.deepEqual(hear({ ask: ask() }), { words: 'Ada asks to say that Bob replied', reply: '' });
  assert.equal(hear({}).words, '', 'control: the same reply is told of once');
});

test('a gate scene (not live) keeps its captured words: a last reply reads replied', () => {
  assert.equal(line(old, { live: false }), 'Ada replied');
  assert.equal(line([old[0]], { live: false }), '');
});

test('the transcript\'s status says statusLine, timed from when the conversation opened', () => {
  const src = readFileSync(path('app', 'src', 'components', 'Transcript.tsx'), 'utf8');
  const status = src.slice(src.indexOf('className="sr-status"'), src.indexOf('</div>', src.indexOf('className="sr-status"')));
  assert.match(src, /const status = statusLine\(bot, \{ask, working, bubbles, live, openedAt: m\.at, turned: m\.turned, awaited, old: m\.old\}\)/);
  assert.match(status, /<span key=\{spoken\.reply \|\| ask\?\.id\}>\{spoken\.words\}<\/span>/);
  assert.match(src, /remember\(m, \{ask, working, bubbles\}\)/);
});

// The transcript as it is drawn (Transcript.tsx), alone: what is said out of sight, and Jump to latest's dot.
async function drawn(t, seen = null) {
  const p = await pages(t, {firstUnseen, seenSeq: () => seen, seenAt: () => null, useLocalDay: () => 'today', keptAt: () => null, keyOf: (b) => b.key, topOf: () => null, laterRow: () => null});
  const page = await p.mount('components/Transcript.tsx');
  const el = { scrollTop: 500, scrollHeight: 1000, clientHeight: 500, dataset: {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 500 }), contains: () => false, closest: () => null, addEventListener() {}, removeEventListener() {} };
  let v;
  const draw = (bubbles, working = null, ask = null, { bot = 'Ada', botId = 'ada', place = 's-1' } = {}) => {
    v = page.draw({ bot, startedAt: null, bubbles, working, ask, error: null, of: { botId, hostId: 'h' }, place });
    box().ref.current = el; v = page.draw();
  };
  const box = () => v.all.find((x) => x.props?.className === 'transcript').props;
  const jump = () => v.all.find((x) => x.props?.className === 'jump-latest')?.props;
  return {
    draw, status: () => v.all.find((x) => x.props?.className === 'sr-status').props.children.props.children,
    holder: () => v.all.find((x) => x.props?.className === 'sr-status').props.children.key,
    rowBot: (b) => v.all.find((x) => x.props?.b === b).props.bot,
    jump: () => { const b = jump(); return b ? (b['data-fresh'] === '' ? 'dot' : 'no dot') : null; },
    description: () => jump()?.['aria-description'],
    up: () => { el.scrollTop = 100; box().onWheel?.({ deltaY: -400, target: el, currentTarget: el }); box().onScroll({ currentTarget: el }); v = page.draw(); },
  };
}
const mine = { key: 'local-5', role: 'user', text: 'and plums' };
test('a message that does not go: nobody hears that the bot replied, from Enter till its words are back', async (t) => {
  const h = await drawn(t);
  h.draw(old); assert.equal(h.status(), '');
  h.draw([...old, { ...mine, sending: true }]); assert.equal(h.status(), '');
  h.draw(old); assert.equal(h.status(), '');
  const heard = [...old, { key: 'local-3', role: 'assistant', text: 'Pears are soft.' }], said = [];
  for (const bubbles of [heard, [...heard, { ...mine, sending: true }], heard]) { h.draw(bubbles); said.push(h.status()); }
  assert.deepEqual(said, ['Ada replied', '', ''], 'said once');
  const late = [...heard, { key: 'local-6', role: 'assistant', text: 'And ripe.' }];
  h.draw([...heard, { ...mine, key: 'local-7', sending: true }]); h.draw([...late, { ...mine, key: 'local-7', sending: true }]); h.draw(late);
  assert.equal(h.status(), 'Ada replied', 'one that came meanwhile is new');
  h.draw([...heard, mine]); assert.equal(h.status(), '', 'taken: its reply will be news');
});
test('two answers with no word between them, as when a whole turn was missed: each is said, by an element of its own; a row that claims an answer says nothing anew', async (t) => {
  const h = await drawn(t), now = new Date(Date.now() + 1000).toISOString(), one = { key: 'local-3', role: 'assistant', text: 'Pears are soft.' };
  h.draw([...old, { key: 'local-1', role: 'user', text: 'and pears' }]); h.draw([...old, one]);
  const said = [[h.status(), h.holder()]];
  for (const bubbles of [[...old, { ...one, seq: 3, at: now }], [...old, { ...one, seq: 3, at: now }, { key: 'seq-4', role: 'user', text: 'and plums', seq: 4, at: now }, { key: 'seq-5', role: 'assistant', text: 'Sweet.', seq: 5, at: now }]]) { h.draw(bubbles); said.push([h.status(), h.holder()]); }
  assert.deepEqual(said, [['Ada replied', 'local-3'], ['Ada replied', 'local-3'], ['Ada replied', 'seq-5']]);
});
test('renaming a bot changes the row but keeps the live words and key until the next reply', async (t) => {
  const h = await drawn(t), one = { key: 'local-3', role: 'assistant', text: 'Pears are soft.' };
  const rows = [...old, one], renamed = { bot: 'Bea' };
  h.draw(rows);
  assert.deepEqual([h.rowBot(one), h.status(), h.holder()], ['Ada', 'Ada replied', 'local-3']);
  h.draw(rows, null, null, renamed);
  assert.equal(h.rowBot(one), 'Bea');
  assert.deepEqual([h.status(), h.holder()], ['Ada replied', 'local-3']);
  h.draw([...rows, { key: 'local-4', role: 'assistant', text: 'And ripe.' }], null, null, renamed);
  assert.deepEqual([h.status(), h.holder()], ['Bea replied', 'local-4']);
});
test('switching bots gives the next conversation its own reply even with the same row key', async (t) => {
  const h = await drawn(t), one = { key: 'local-3', role: 'assistant', text: 'Pears are soft.' };
  const other = { ...one, text: 'Apples are crisp.' };
  h.draw([one]);
  assert.deepEqual([h.rowBot(one), h.status(), h.holder()], ['Ada', 'Ada replied', 'local-3']);
  h.draw([other], null, null, { bot: 'Bea', botId: 'bea', place: 's-2' });
  assert.deepEqual([h.rowBot(other), h.status(), h.holder()], ['Bea', 'Bea replied', 'local-3']);
});
test('two asks right behind each other, in the same words: each is said, by an element of its own; the same one drawn again is not said anew', async (t) => {
  const h = await drawn(t), ask = (id) => ({ id, what: 'write a.txt', detail: null, answering: null }), said = [];
  for (const id of ['a-1', 'a-1', 'a-2']) { h.draw(old, null, ask(id)); said.push([h.status(), h.holder()]); }
  assert.deepEqual(said, [['Ada asks to write a.txt', 'a-1'], ['Ada asks to write a.txt', 'a-1'], ['Ada asks to write a.txt', 'a-2']]);
});
test('a message tried while the bot answers comes back to the box: the end of that answer is told all the same', async (t) => {
  const h = await drawn(t), half = [...old, { key: 'local-3', role: 'assistant', text: 'Pears are soft.' }], sending = { ...mine, sending: true };
  h.draw(half, working); h.draw([...half, sending], working); h.draw(half, working);
  assert.equal(h.status(), 'Ada is working');
  h.draw(half); assert.equal(h.status(), 'Ada replied');
});
test('the bot works again and says nothing more: the same answer is not told twice', async (t) => {
  const h = await drawn(t), heard = [...old, { key: 'local-3', role: 'assistant', text: 'Pears are soft.' }], said = [];
  for (const w of [null, working, null]) { h.draw(heard, w); said.push(h.status()); }
  assert.deepEqual(said, ['Ada replied', 'Ada is working', '']);
});
test('a question from another device, stored before the answer and drawn below it: the answer is told', () => {
  const q = { key: 'seq-3', role: 'user', text: 'and pears', seq: 3 }, theirs = { key: 'seq-4', role: 'user', text: 'and plums', seq: 4 };
  assert.equal(line([...old, q, { key: 'seq-5', role: 'assistant', text: 'Soft.', seq: 5, at: after }, theirs], { turned: true }), 'Ada replied');
  assert.equal(line([...old, { ...q, seq: 5 }], { turned: true }), '', 'one asked after it waits for its own');
});
test('a message that crossed stands under an answer heard to its end, and has no turn: the answer is told, once; one read from before the page was opened is not', async (t) => {
  const h = await drawn(t), told = { key: 'local-3', role: 'assistant', text: 'Pears are soft.' }, said = [];
  const all = [...old, told, mine];
  for (const [b, w] of [[old, working], [all, working], [all, null], [all.map((x) => (x === told ? { ...x, whole: true } : x)), null]]) { h.draw(b, w); said.push(h.status()); }
  assert.deepEqual(said, ['Ada is working', 'Ada is working', '', 'Ada replied']);
  const g = await drawn(t);
  g.draw(old, working); g.draw(old); assert.equal(g.status(), '', 'the turn it saw said nothing: the old answer is no news');
});
test('an answered card is no reply: what the bot said above it is', () => {
  const card = { key: 'decided-a', role: 'assistant', text: '', answered: { question: 'run', letter: '', label: '', decision: 'allow' } };
  assert.equal(line([old[0], card], { turned: true }), '');
  assert.equal(line([...old, { key: 'k-9', role: 'assistant', text: 'Pears are soft.' }, card]), 'Ada replied');
});
test('scrolled up as a message does not go: Jump to latest has no dot; a reply gives it one', async (t) => {
  const h = await drawn(t);
  h.draw(old); h.draw([...old, { ...mine, sending: true }]);
  h.up(); assert.equal(h.jump(), 'no dot');
  h.draw(old); assert.equal(h.jump(), 'no dot');
  h.draw([...old, { key: 'local-6', role: 'assistant', text: 'Plums too.' }]); assert.equal(h.jump(), 'dot');
});
const opening = (seq) => ({key: `seq-${seq}`, seq, role: seq % 2 ? 'user' : 'assistant', text: `Stored row ${seq}`, replay: 'opening', at: before});
test('reading up during a reload: a later batch already seen before opening is not a new reply below', async (t) => {
  const h = await drawn(t, 4);
  const first = [opening(1), opening(2)], all = [...first, opening(3), opening(4)];
  h.draw(first);
  h.up();
  assert.equal(h.jump(), 'no dot');
  h.draw(all);
  assert.equal(h.status(), '');
  assert.deepEqual([h.jump(), h.description()], ['no dot', undefined]);
  h.draw([...all, {key: 'local-5', role: 'assistant', text: 'A live reply.'}]);
  assert.deepEqual([h.jump(), h.description()], ['dot', 'New reply below']);
});
test('reading up during a reload: an opening reply beyond the last seen row still gets its dot', async (t) => {
  const h = await drawn(t, 2);
  const first = [opening(1), opening(2)];
  h.draw(first);
  h.up();
  assert.equal(h.jump(), 'no dot');
  h.draw([...first, opening(3), opening(4)]);
  assert.deepEqual([h.jump(), h.description()], ['dot', 'New reply below']);
});
test('an ask alone marks Jump to latest while it waits, even if answering it fails and it unlocks', async (t) => {
  const h = await drawn(t), ask = { id: 'run', what: 'run a command', detail: 'echo apples', answering: null };
  h.draw(old); h.up();
  h.draw(old, null, ask);
  assert.equal(h.jump(), 'dot');
  assert.equal(h.description(), 'Waiting for your answer');
  h.draw(old, null, { ...ask, answering: 'allow' });
  assert.equal(h.jump(), 'no dot');
  assert.equal(h.description(), undefined);
  h.draw(old, null, ask);
  assert.equal(h.jump(), 'dot');
  assert.equal(h.description(), 'Waiting for your answer');
  h.draw(old);
  assert.equal(h.jump(), 'no dot');
  assert.equal(h.description(), undefined);
});
test('a waiting ask takes first place on Jump to latest and leaves a new reply marked when it goes', async (t) => {
  const h = await drawn(t), reply = [...old, { key: 'local-6', role: 'assistant', text: 'Plums too.' }];
  h.draw(old); h.up();
  h.draw(reply, null, { id: 'write', what: 'write a.txt', detail: null, answering: null });
  assert.equal(h.jump(), 'dot');
  assert.equal(h.description(), 'Waiting for your answer');
  h.draw(reply);
  assert.equal(h.jump(), 'dot');
  assert.equal(h.description(), 'New reply below');
});

test('a second drop clears the screen reader’s earlier Listen again confirmation', async (t) => {
  const page = await pages(t);
  const transcript = await page.mount('components/Transcript.tsx');
  const props = { bot: 'Ada', of: { botId: 'ada', hostId: 'h' }, bubbles: [], working: null };
  const read = (relistened, error = null) => {
    const { all } = transcript.draw({ ...props, relistened, error });
    const alert = all.find((x) => x.props?.className === 'chat-error');
    const status = all.find((x) => x.props?.className === 'sr-only chat-listen-said');
    assert.equal(status.props.role, 'status');
    return [alert?.props.children[0] ?? null, status.props.children];
  };
  const down = 'Reconnecting to the conversation… replies will show once it is back';
  assert.deepEqual(read(0), [null, '']);
  assert.deepEqual(read(1), [null, 'Listening for replies again']);
  assert.deepEqual(read(1, down), [down, '']);
  assert.deepEqual(read(1), [null, ''], 'an automatic reconnect does not repeat the confirmation');
  assert.deepEqual(read(2), [null, 'Listening for replies again'], 'a new successful press is news');
});
