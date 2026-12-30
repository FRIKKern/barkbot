// When the page may say that a conversation holds nothing (app/src/chat/stored-known.ts): the words said, in order, for
// the ways its stored rows can come: late, slowly drawn, or not at all. No browser: a stand-in clock. The Library itself
// is held by scripts/lib/library-still.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { clock, pages } from './lib/home-page.mjs';
import { QUIET_MS, storedRows } from '../app/src/chat/stored-known.ts';

// `drawnTo(n)`: n rows heard are still to be drawn.
const start = (t, id = 'a') => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const said = [];
  let left = 0;
  const rows = storedRows((w) => said.push(w), () => left > 0, id, Date.now);
  return { said, rows, wait: (ms = QUIET_MS) => t.mock.timers.tick(ms), leaves: (n) => { left = n; rows.drawn(); } };
};

test('open, drawn, and a second with no row: known, not a moment before', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); wait(QUIET_MS - 1); rows.heard(); wait(QUIET_MS - 1);
  assert.deepEqual(said, [], 'each row starts the second again');
  wait(1); assert.deepEqual(said, ['known']);
});

test('a stream that never opens, or gives up, never makes it known; Listen again starts anew', (t) => {
  const { said, rows, wait } = start(t);
  wait(60000); rows.dropped(); wait(60000); assert.deepEqual(said, []);
  rows.gaveUp(); wait(60000); assert.deepEqual(said, ['failed']);
  rows.trying(); wait(60000); assert.deepEqual(said, ['failed', 'waiting'], 'busy again as it is tried, and no more');
  rows.opened(); rows.heard(); assert.deepEqual(said, ['failed', 'waiting']);
  wait(); assert.deepEqual(said, ['failed', 'waiting', 'known']);
});

test('a drop in the middle of the rows is not their end', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); rows.heard(); rows.dropped(); wait(60000); assert.deepEqual(said, []);
  rows.opened(); rows.heard(); wait(); assert.deepEqual(said, ['known']);
});

test('rows that come while the stream is down, asked for on another one, do not start the clock', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); rows.heard(); rows.dropped(); rows.heard(); wait(60000); assert.deepEqual(said, []);
  rows.opened(); wait(QUIET_MS - 1); assert.deepEqual(said, []);
  wait(1); assert.deepEqual(said, ['known']);
});

test('one clock for a long conversation: 6,000 rows set two at the most, and known comes a second after the last', (t) => {
  const { said, rows, wait } = start(t);
  let set = 0;
  const was = globalThis.setTimeout;
  globalThis.setTimeout = (...a) => (set++, was(...a));
  try {
    rows.opened(); wait(400);
    for (let i = 0; i < 6000; i++) rows.heard();
    wait(QUIET_MS - 1); assert.deepEqual(said, []);
    wait(1); assert.deepEqual(said, ['known']);
  } finally { globalThis.setTimeout = was; }
  assert.equal(set, 2);
});

test('known stays known through a new answer, a drop, a replay and a stream that gives up', (t) => {
  const { said, rows, wait, leaves } = start(t);
  rows.opened(); rows.heard(); wait();
  rows.heard(); leaves(3); rows.dropped(); rows.gaveUp(); rows.opened(); wait(60000);
  assert.deepEqual(said, ['known']);
});

test('rows heard and not yet drawn: known only as the last of them is drawn', (t) => {
  const { said, rows, wait, leaves } = start(t);
  rows.opened(); rows.heard(); leaves(400); wait(5000); leaves(200); assert.deepEqual(said, []);
  leaves(0); assert.deepEqual(said, ['known']);
});

test('a row written just after the stream opened, before any other answer the page waits for, does not hold it', (t) => {
  const { said, rows, wait } = start(t);
  // The stream opens and sends rows 1 to 3; row 4 is written at that moment and never sent on this stream.
  rows.opened(); rows.heard(); rows.heard(); rows.heard(); wait();
  assert.deepEqual(said, ['known']);
  assert.equal(storedRows.length, 3, 'it is told of nothing but the stream and the drawing');
});

test('in every order of five events, known comes within a second of an open stream with its rows drawn, and never before', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const events = ['opened', 'heard', 'dropped', 'gaveUp', 'trying', 'drawn', 'later'];
  let tried = 0;
  const walk = (list) => {
    if (list.length < 5) return events.forEach((e) => walk([...list, e]));
    const said = [];
    let left = false, open = false, last = 0;
    const rows = storedRows((w) => {
      said.push(w);
      if (w === 'known') assert.ok(open && !left && Date.now() - last >= QUIET_MS, `too early: ${list.join(' ')}: open ${open}, undrawn ${left}, ${Date.now() - last} ms`);
    }, () => left, 'a', Date.now);
    const act = (e) => {
      if (e === 'later') return t.mock.timers.tick(700);
      if (e === 'opened') (open = true), (last = Date.now());
      if (e === 'heard') (left = true), open && (last = Date.now());
      if (e === 'dropped' || e === 'gaveUp') open = false;
      if (e === 'drawn') left = false;
      rows[e]();
    };
    list.forEach(act);
    // In the end the stream is open and what was heard is drawn: at the latest a second on, it is known, and once.
    act('opened'); act('drawn'); t.mock.timers.tick(QUIET_MS);
    assert.equal(said.at(-1), 'known', list.join(' '));
    assert.equal(said.filter((w) => w === 'known').length, 1, `once: ${list.join(' ')}`);
    rows.dropped();
    tried++;
  };
  walk([]);
  assert.equal(tried, events.length ** 5);
});

test('another conversation starts anew; a bot with none, and its first message, have nothing to wait for', (t) => {
  const { said, rows, wait } = start(t, null);
  rows.of('a'); rows.opened(); rows.heard(); wait(); assert.deepEqual(said, []);
  rows.of('b'); assert.deepEqual(said, ['waiting']);
  rows.of('b'); rows.opened(); wait(); assert.deepEqual(said, ['waiting', 'known']);
});

test('a found conversation waits for the last drawing and a quiet second, even when the record repeats its id', (t) => {
  const { said, rows, wait, leaves } = start(t, null);
  rows.of('found', true);
  rows.opened(); rows.heard(); leaves(201); wait(); leaves(1);
  assert.deepEqual(said, ['waiting'], 'quiet but still drawing');
  rows.heard(); leaves(0); wait(QUIET_MS - 1);
  assert.deepEqual(said, ['waiting'], 'drawn but not quiet');
  rows.of('found'); wait(1); rows.of('found', true); rows.gaveUp();
  assert.deepEqual(said, ['waiting', 'known']);
  rows.of(null); rows.of('other', true); rows.gaveUp();
  assert.deepEqual(said, ['waiting', 'known', 'waiting', 'failed']);
});

// The real Home and useConversation, up to the props Shell uses for Save and Share.
async function firstEnter(t, existing, given = {}) {
  const tick = clock(t, 1_800_000_000_000);
  t.mock.method(performance, 'now', () => Date.now());
  const original = globalThis.EventSource, streams = [], opened = [], posts = [];
  globalThis.EventSource = class extends EventTarget {
    constructor() { super(); streams.push(this); }
    close() {}
  };
  t.after(() => { globalThis.EventSource = original; });
  const none = () => {}, made = { sessionId: 's-1', startedAt: null, kept: true, ...(existing && { existing: true }) };
  const p = await pages(t, {
    live: true, startChat: async () => made, sendMessage: async ({ data }) => { posts.push(data.content); return { accepted: true }; },
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none, computerOnline: () => new Promise(none),
    draftKept: { load: async () => null, placed: none, moving: none, again: none, hold: none, letGo: none, wentWith: none, wentAway: () => [] },
    ...given,
  });
  const home = await p.mount('routes/index.tsx');
  const chat = { botId: 'ada', bot: 'Ada', bots: [{ id: 'ada', name: 'Ada' }], sessionId: null, sessions: {}, host: { id: 'h', online: true } };
  return { tick, streams, opened, posts, none, made, p, home, chat };
}

for (const existing of [false, true]) test('a first Enter ' + (existing ? 'finds a conversation and waits for its rows' : 'makes a conversation with nothing to wait for'), async (t) => {
  const { tick, streams, opened, posts, none, made, p, home, chat } = await firstEnter(t, existing);
  home.draw({ chat, openBox: { current: null }, described: { notes: {} }, previews: {}, previewTimes: {}, state: 'idle',
    working: [], waitingBots: [], unread: [], prefs: {}, voice: {}, onOpened: (m) => opened.push(m), onDraft: none, onKeep: none });
  await p.soon();
  const view = home.draw();
  assert.equal(view.part('Shell').library.stored, 'known');
  assert.deepEqual([view.part('Shell').library.bubbles, opened, posts, streams.filter((s) => s.onopen)], [[], [], [], []]);
  const sent = view.part('Composer').onSend('first', [], [], { id: 'first', here: () => true });
  await p.soon();
  const library = () => home.draw().part('Shell').library;
  assert.equal(library().stored, existing ? 'waiting' : 'known');
  assert.deepEqual(opened, [made]);
  const stream = streams.find((s) => s.onopen);
  stream.readyState = 1;
  stream.onopen();
  if (existing) {
    document.hidden = true; // useConversation draws on the clock in a hidden tab
    for (let seq = 1; seq <= 201; seq++) {
      stream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ seq, role: 'assistant', source_markdown: 'row ' + seq, metadata: {} }) }));
    }
    tick(16); // the first frame
    const prefix = library();
    assert.deepEqual([prefix.bubbles.length, prefix.stored], [200, 'waiting']);
    tick(QUIET_MS - 1 - 16);
    assert.deepEqual([library().bubbles.at(-1).text, library().stored], ['row 201', 'waiting']);
    tick(1);
  }
  assert.equal(home.draw({ chat: { ...chat, sessionId: made.sessionId } }).part('Shell').library.stored, 'known');
  await p.soon();
  assert.deepEqual(posts, existing ? [] : ['first']);
  assert.equal(await sent, existing ? 'This conversation started elsewhere, so your message was not sent.' : null);
  assert.equal(streams.filter((s) => s.onopen).length, 1, 'the same id keeps its stream');
});

test('Save and Share are ready when LoadedPage immediately returns the first conversation to Home', async (t) => {
  let Page, data, echo;
  const { streams, posts, made, p, chat } = await firstEnter(t, false, {
    createFileRoute: () => ({ component }) => { Page = component; return { useLoaderData: () => data }; },
    useRouter: () => ({ clearCache() {} }), useDescribe: () => ({ lines: {}, notes: {} }), useFleet: () => () => 'idle',
    useUnread: () => [], useKeptUnread: () => [], fleetTurns: () => ({ working: new Map(), ended: new Map() }),
    flushSync: (publish) => { publish(); if (!echo) echo = draw(); },
  });
  const { render, reset } = await import('react');
  data = { ...chat, settings: {}, voice: {}, readAt: null };
  const LoadedPage = render(Page).type;
  reset();
  // One render at a time, with the parent and child keeping their own hook slots.
  const draw = () => render(() => {
    const tree = LoadedPage({ data });
    // LoadedPage hands the drawing to ReadyPage. Before that split it drew the page itself.
    const page = typeof tree.type === 'function' ? tree.type(tree.props) : tree;
    const { type: Home, props } = page.props.children.find((c) => c?.props?.children?.props?.onOpened).props.children;
    const shell = Home(props).props.children.props;
    return { id: props.chat.sessionId, library: shell.library, composer: shell.composer.props.children.find((c) => c?.props?.onSend).props };
  });
  draw();
  await p.soon();
  const before = draw();
  assert.deepEqual([before.id, before.library.stored, before.library.bubbles, streams, posts], [null, 'known', [], [], []]);
  const sent = before.composer.onSend('first', [], [], { id: 'first', here: () => true });
  await p.soon();
  assert.equal(echo?.id, made.sessionId, 'the parent returned the saved id during opening');
  assert.deepEqual([streams.length, posts], [0, []], 'no stream or send before opening finishes');
  const first = draw();
  assert.equal(first.id, made.sessionId);
  assert.equal(first.library.stored, 'known', 'the first drawing of the new session');
  const [stream] = streams.filter((s) => s.onopen);
  assert.ok(stream);
  stream.readyState = 1;
  stream.onopen();
  draw();
  await p.soon();
  assert.deepEqual(posts, ['first']);
  assert.equal(await sent, null);
  const ready = draw().library;
  assert.equal(Date.now(), 1_800_000_000_000, 'before any quiet time');
  assert.equal(ready.stored, 'known');
  assert.deepEqual(ready.bubbles.map((b) => [b.role, b.text]), [['user', 'first']], 'the complete input for Save and Share');
  assert.equal(streams.filter((s) => s.onopen).length, 1, 'one stream through the redraws');
  assert.deepEqual(posts, ['first']);
});

// The wiring, read from the source: each event reaches it, and the Library says it is empty only in known.
test('useConversation tells it what happens, and the Library waits for known', () => {
  const src = (f) => readFileSync(new URL(`../app/src/${f}`, import.meta.url), 'utf8');
  const hook = src('chat/useConversation.ts'), details = src('components/Details.tsx');
  assert.match(hook, /if \(fs\.length\) \(filled\.current = true\), setNow\([^\n]*\n\s*stored\.drawn\(\)/);
  assert.match(hook, /s\.onopen = \(\) => \{\s+stored\.opened\(\)/);
  assert.match(hook, /s\.onerror = \(\) => \{\s+stored\.dropped\(\)/);
  assert.match(hook, /setStopped\(true\)\s+stored\.gaveUp\(\)/);
  assert.match(hook, /on\('message', \(e\) => \(stored\.heard\(\), taken\(e\)\)\)/, 'the main stream\'s rows');
  assert.equal(hook.split('stored.heard').length, 2, 'and no other stream\'s');
  assert.match(hook, /asleep = false\s+stored\.trying\(\)/);
  assert.match(details, /const waits = library && listed\.length === 0 && \(\(stored !== undefined && stored !== 'known'\) \|\| between\)/);
  assert.match(details, /role="tabpanel" aria-busy=\{\(waits && stored !== 'failed'\) \|\| undefined\} aria-labelledby=\{`\$\{ids\}-library`\}/);
});
