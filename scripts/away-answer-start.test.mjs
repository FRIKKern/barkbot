// Come back to where a long answer begins (app/src/chat/seen.ts, app/src/components/Transcript.tsx). You ask, go to another
// tab, and come back when the bot is done: the New line stands over the first reply that landed while the tab was hidden, and
// a reply taller than the window is shown from its top. Before, the page stood at the last line and nothing showed the first.
// The real Transcript is drawn with a stand-in React (lib/home-page.mjs). The box, the height of each message and the tab
// are the test's: a tab is hidden here by document.hidden and its event. Node only: no browser.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as seen from '../app/src/chat/seen.ts';
import { pages } from './lib/home-page.mjs';

const HEAD = 40, PADDING = 24, ROOM = 700, LINE = 30;
const LONG = 2400, SHORT = 60;
let turn = 0;

/** Ten stored messages 100 px tall, all seen: more than the window holds, and the page stands at their end. */
async function conversation(t, { unseen = 0, startHidden = false } = {}) {
  const p = await pages(t, { ...seen, useLocalDay: () => 'today', keptAt: () => null, topOf: () => null });
  // What each row was last drawn with, told as it is drawn: the box is measured before the drawing is given back.
  const fresh = new Map();
  globalThis.__row = (props) => props?.b && fresh.set(props.b.key, props.fresh);
  const jsx = `export const jsx = (type, props, key) => (globalThis.__row?.(props), {type, props, key}); export const jsxs = jsx; export const Fragment = "fragment"\n// ${++turn}`;
  const hooks = registerHooks({ resolve: (name, context, next) => (name === 'react/jsx-runtime' ? { url: 'data:text/javascript,' + encodeURIComponent(jsx), format: 'module', shortCircuit: true } : next(name, context)) });
  const before = { ResizeObserver: globalThis.ResizeObserver, getComputedStyle: globalThis.getComputedStyle, __row: undefined };
  t.after(() => { hooks.deregister(); for (const [name, value] of Object.entries(before)) if (value === undefined) delete globalThis[name]; else globalThis[name] = value; });
  let resize, top = 0, told = 0;
  globalThis.ResizeObserver = class { constructor(f) { resize = f; } observe() {} disconnect() {} };
  globalThis.getComputedStyle = () => ({ paddingTop: `${PADDING}px` });

  let bubbles = Array.from({ length: 10 }, (_, i) => ({ key: `seq-${i + 1}`, seq: i + 1, replay: 'opening', role: i % 2 ? 'assistant' : 'user', text: `Stored ${i + 1}` }));
  const heights = new Map(bubbles.map((b) => [b.key, 100]));
  const marked = () => bubbles.filter((b) => fresh.get(b.key)).map((b) => b.key);
  const lineAt = () => { const at = bubbles.findIndex((b) => b.key === marked()[0]); return at < 0 ? null : bubbles.slice(0, at).reduce((n, b) => n + heights.get(b.key), PADDING); };
  const high = () => bubbles.reduce((n, b) => n + heights.get(b.key), PADDING) + (lineAt() === null ? 0 : LINE);
  const line = { getBoundingClientRect: () => ({ top: HEAD + lineAt() - top }) };
  const el = {
    get scrollTop() { return top; }, set scrollTop(v) { top = Math.max(0, Math.min(v, high() - ROOM)); },
    get scrollHeight() { return high(); }, clientHeight: ROOM, clientWidth: 632, dataset: {}, firstElementChild: null,
    getBoundingClientRect: () => ({ top: HEAD, bottom: HEAD + ROOM }), querySelector: (s) => (s === '.new-line' && lineAt() !== null ? line : null), closest: () => null,
  };
  seen.markSeen('ada', bubbles.slice(0, 10 - unseen));
  if (startHidden) Object.assign(document, { hidden: true, visibilityState: 'hidden' });
  const page = await p.mount('components/Transcript.tsx'), { effectsAgain } = await import('react');
  let v = page.draw({ bot: 'Ada', of: { botId: 'ada', hostId: 'host' }, place: 'ada', startedAt: null, bubbles, working: null, error: null, openingSettled: true });
  const box = () => v.all.find((x) => x.props?.className === 'transcript').props;
  box().ref.current = el; effectsAgain(); v = page.draw();
  // The browser tells of a scroll and of a new size only while it draws the tab.
  const frame = () => { if (document.hidden) return; if (top !== told) { told = top; box().onScroll({ currentTarget: el }); v = page.draw(); } resize(); v = page.draw(); };
  const add = (b, tall) => { heights.set(b.key, tall); bubbles = [...bubbles, b]; v = page.draw({ bubbles }); frame(); };
  const tab = (hidden) => { Object.assign(document, { hidden, visibilityState: hidden ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); v = page.draw(); frame(); };
  frame();
  let replies = 0, sent = 0;
  const jump = () => v.all.find((x) => x.props?.className === 'jump-latest')?.props;
  return {
    marked, hide: () => tab(true), show: () => tab(false),
    /** A reply heard live: a whole message, with a key of the page's own. */
    reply: (tall) => { const key = `heard-${++replies}`; add({ key, role: 'assistant', text: key, at: new Date().toISOString() }, tall); return key; },
    send: () => add({ key: `local-${++sent}`, role: 'user', text: 'Ask' }, 60),
    scroll: (to) => { box().onWheel({ deltaY: -1, deltaX: 0, target: { closest: () => null, parentElement: null }, currentTarget: el }); el.scrollTop = to; frame(); },
    top: () => top, gap: () => high() - ROOM - top,
    /** How far the New line is from where a first row stands with the conversation scrolled to its top. */
    room: () => (lineAt() === null ? null : lineAt() - PADDING - top),
    jump: () => !!jump(), dot: () => jump()?.['aria-description'] === 'New reply below',
  };
}

test('a long answer that landed while the tab was hidden: New over it, and the page shows it from its top', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide();
  const key = h.reply(LONG);
  h.show();
  assert.deepEqual(h.marked(), [key]);
  assert.equal(h.room(), 0, 'the line is at the top');
  assert.ok(h.gap() > 1000 && h.jump(), 'the rest is below, and Jump to latest is drawn');
});

test('opened in a background tab: the first live reply gets New without a hide event', async (t) => {
  const h = await conversation(t, { startHidden: true });
  assert.deepEqual(h.marked(), [], 'the opening history was already read');
  const first = h.reply(SHORT);
  h.reply(LONG);
  assert.equal(seen.seenAt('ada'), null, 'the tab has never been visible');
  h.show();
  assert.deepEqual(h.marked(), [first]);
  assert.equal(h.room(), 0);
  assert.ok(h.gap() > 1000 && h.jump());
});

test('opened in a background tab with a stored reply unread: New stays over it when a live reply follows', async (t) => {
  const h = await conversation(t, { unseen: 1, startHidden: true });
  assert.deepEqual(h.marked(), ['seq-10'], 'the stored reply is unread');
  h.reply(LONG);
  assert.deepEqual(h.marked(), ['seq-10']);
  h.show();
  assert.deepEqual(h.marked(), ['seq-10']);
  assert.equal(h.room(), 0);
  // Another time away is no opening: the first reply to land then gets the line, as before.
  h.hide();
  const next = h.reply(SHORT);
  assert.deepEqual(h.marked(), [next]);
});

test('two pieces, the first short: New over the first, and the page stands there', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide();
  const first = h.reply(SHORT);
  h.reply(LONG);
  h.show();
  assert.deepEqual(h.marked(), [first]);
  assert.equal(h.room(), 0);
});

test('a short answer while hidden: New over it, the page at the end, and what lands after you are back is followed', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide();
  const key = h.reply(SHORT);
  h.show();
  assert.deepEqual(h.marked(), [key]);
  assert.ok(Math.abs(h.gap()) < 2 && !h.jump());
  h.reply(LONG);
  assert.deepEqual(h.marked(), [key], 'the line stays');
  assert.ok(Math.abs(h.gap()) < 2, 'the tab is visible: the end is followed');
});

test('scrolled up before leaving: the place does not move, and there is the line and the dot', async (t) => {
  const h = await conversation(t);
  h.send(); h.scroll(120);
  assert.equal(h.top(), 120);
  h.hide();
  const key = h.reply(LONG);
  h.show();
  assert.equal(h.top(), 120);
  assert.deepEqual(h.marked(), [key]);
  assert.ok(h.dot());
});

test('a new time away with a new reply moves the line; one without leaves it', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide();
  const first = h.reply(SHORT);
  h.show(); h.hide(); h.show();
  assert.deepEqual(h.marked(), [first]);
  h.hide();
  const second = h.reply(LONG);
  h.show();
  assert.deepEqual(h.marked(), [second]);
  assert.equal(h.room(), 0);
});

test('your next message takes the line away and brings you to the end', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide();
  const key = h.reply(LONG);
  h.show();
  assert.deepEqual(h.marked(), [key]);
  h.send();
  assert.deepEqual(h.marked(), []);
  assert.ok(Math.abs(h.gap()) < 2);
  h.reply(SHORT);
  assert.deepEqual(h.marked(), [], 'and it does not come back');
});

test('a message that waited and goes while the tab is hidden moves neither the line nor the page', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide();
  const first = h.reply(LONG);
  h.send(); h.reply(SHORT);
  h.show();
  assert.deepEqual(h.marked(), [first]);
  assert.equal(h.room(), 0);
});

test('the first reply that landed hidden: no message of yours, no answered card, no row of the opening history, and none that was there', () => {
  const had = new Set(['a']);
  const list = [{ key: 'a', role: 'assistant', text: 'There' }, { key: 'old', seq: 3, replay: 'opening', role: 'assistant', text: 'Stored' },
    { key: 'mine', role: 'user', text: 'Ask' }, { key: 'card', role: 'assistant', text: '', answered: {} }];
  assert.equal(seen.firstHidden(list, had), null);
  assert.equal(seen.firstHidden([...list, { key: 'b', role: 'assistant', text: 'One' }, { key: 'c', role: 'assistant', text: 'Two' }], had), 'b');
  assert.equal(seen.firstHidden([...list, { key: 'seq-9', seq: 9, replay: 'reconnect', role: 'assistant', text: 'After a drop' }], had), 'seq-9');
});

test('control: the tab visible all the time has no line, and the end is followed', async (t) => {
  const h = await conversation(t);
  h.send(); h.reply(SHORT); h.reply(LONG);
  assert.deepEqual(h.marked(), []);
  assert.ok(Math.abs(h.gap()) < 2 && !h.jump());
});

test('control: hidden and back with no reply has no line, and stands at the end', async (t) => {
  const h = await conversation(t);
  h.send(); h.hide(); h.show();
  assert.deepEqual(h.marked(), []);
  assert.ok(Math.abs(h.gap()) < 2);
});

test('control: the New line of a conversation that is opened stays through a time away with no reply', async (t) => {
  const h = await conversation(t, { unseen: 1 });
  assert.deepEqual(h.marked(), ['seq-10']);
  h.hide(); h.show();
  assert.deepEqual(h.marked(), ['seq-10']);
  assert.ok(Math.abs(h.gap()) < 2);
});

test('control: firstUnseen answers as before', () => {
  const rows = [{ key: 'seq-1', seq: 1, replay: 'opening', role: 'user', text: 'Ask' }, { key: 'seq-2', seq: 2, replay: 'opening', role: 'assistant', text: 'Stored' }, { key: 'heard', role: 'assistant', text: 'Live' }];
  assert.equal(seen.firstUnseen(rows, 1, 0), 'seq-2');
  assert.equal(seen.firstUnseen(rows, 2, 0), null, 'a reply heard live is none of its');
  assert.equal(seen.firstUnseen(rows, null, 0), null);
});
