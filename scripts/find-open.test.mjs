// While Find is open (app/src/components/FindBar.tsx) Enter sends nothing a person did not go to the message box for: Jump to
// latest and a letter typed on a message or a button come back to Find's field (toFind.ts). And what the bar says is of the words
// in it. The real components with a stand-in React and page: no browser, no Barkpark. That
// a browser's own keys and focus do the same: scripts/lib/find-enter.mjs and find-reopen.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url);
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const REACTS = asData(/\bFragment\b/.test(REACT) ? REACT : `${REACT}\nexport const Fragment = 'fragment', createElement = (type, props) => ({type, props})`);
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : nothing), apply: () => undefined });
globalThis.HTMLElement ??= class {};
globalThis.Element ??= class {};
class El extends globalThis.Element { constructor(more) { super(); Object.assign(this, more); } get ownerDocument() { return document; } closest() { return null; } contains(x) { return x === this; } matches() { return false; } focus() { document.activeElement = this; } }
Object.setPrototypeOf(El.prototype, globalThis.HTMLElement.prototype); Object.setPrototypeOf(globalThis.HTMLElement.prototype, globalThis.Element.prototype);

/** One of the page's components, with all it imports stood in for but Find's way back and the transcript's end. */
async function mount(t, name, given = {}) {
  globalThis.__given = (n) => (n in given ? given[n] : /^[A-Z][a-z]/.test(n) ? Object.assign(() => null, { Provider: 'provider' }) : nothing);
  const file = new URL(`src/components/${name}.tsx`, app).href;
  const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const { code } = await transformWithOxc(readFileSync(new URL(file), 'utf8'), `${name}.tsx`, { jsx: { runtime: 'automatic' } });
  const asks = new Map([...code.matchAll(/^import \{([^}]*)\} from ['"]([^'"]+)['"]/gm)].map(([, list, from]) => [from, list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean)]));
  const hooks = registerHooks({
    resolve(from, context, next) {
      if (from === 'react') return next(REACTS, context);
      if (from === 'react/jsx-runtime') return next(asData('export const jsx = (type, props, key) => ({type, props, key}); export const jsxs = jsx; export const Fragment = "fragment"'), context);
      if (!context.parentURL?.startsWith(file)) return next(from, context);
      if (/\/(toFind|scroll-end)$/.test(from)) return next(`${from}.ts`, context);
      return next(asData((asks.get(from) ?? []).map((n) => `export const ${n} = globalThis.__given('${n}')`).join('\n') + `\n// ${file} ${Math.random()}`), context);
    },
    load: (url, context, next) => (url.startsWith(file) ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
  });
  t.after(() => hooks.deregister());
  const mod = await import(`${file}?${Math.random()}`), { render, reset } = await import('react');
  t.after(reset);
  const flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
  /** Drawn once: what a person can be shown before what its effects set is drawn. */
  return (props = {}) => { const all = flat(render(() => mod[name](props))); return (cls) => all.find((x) => x.props?.className?.split(' ').includes(cls))?.props; };
}
/** A page with, or without, Find open in it. */
function page(t, { find = true, behind = false } = {}) {
  const win = new EventTarget(), field = new El({ picked: 0, select() { this.picked++; }, closest: (q) => (behind && q === '[inert]' ? {} : null) });
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { platform: 'MacIntel' } });
  Object.assign(globalThis, {
    window: win,
    document: Object.assign(new EventTarget(), { body: new El(), activeElement: null, hidden: false, visibilityState: 'visible', querySelector: (q) => (q.includes('.find-field') && find ? field : null), querySelectorAll: () => [] }),
    requestAnimationFrame: (f) => (f(0), 1), cancelAnimationFrame() {},
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
  });
  t.after(() => { if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; });
  return { win, field };
}

// ── Jump to latest ──
for (const [what, find, from, to] of [
  ['with Find open', {}, 'a message', 'Find'],
  ['with Find open, by somebody who came to it from the message box', {}, 'the box', 'Prompt'],
  ['with Find open behind something that lies over it', { behind: true }, 'a message', 'Prompt'],
  ['with no Find', { find: false }, 'a message', 'Prompt'],
]) test(`Jump to latest ${what}: the focus goes to ${to}`, async (t) => {
  const p = page(t, find), draw = await mount(t, 'Transcript');
  const props = { bot: 'Ada', startedAt: null, bubbles: [], working: null, error: null, of: { botId: 'ada', hostId: 'h' } };
  const el = new El({ scrollTop: 0, scrollHeight: 5000, clientHeight: 700, dataset: {}, scrollTo({ top }) { this.scrollTop = top; } });
  let v = draw(props);
  v('transcript').onPointerDown({ pointerType: 'mouse' }); v('transcript').onScroll({ currentTarget: el });
  v = draw(props);
  v('transcript').ref.current = el;
  const prompt = new El(), button = new El({ closest: () => ({ querySelector: () => prompt }) }), press = v('jump-latest');
  assert.ok(press, 'scrolled up, the button is there');
  // From a message first, and then from where this one comes: only the last counts.
  for (const at of ['the box', from]) press.onFocus({ relatedTarget: new El({ closest: (q) => (q === '.composer-wrap' && at === 'the box' ? {} : null) }) });
  button.focus();
  press.onClick({ currentTarget: button });
  assert.equal(document.activeElement === p.field ? 'Find' : document.activeElement === prompt ? 'Prompt' : 'elsewhere', to);
  assert.equal(p.field.picked, to === 'Find' ? 1 : 0, 'its words are selected, as after Command+F');
});

// ── What had the focus goes: the page gives it to the box, or to Find ──
const LEFT = { 'Send again': { onRetry() {} }, Dismiss: { onDismiss() {} }, 'Listen again, and it does': {} };
for (const [what, more] of Object.entries(LEFT)) for (const [state, find, to] of [['with Find open', {}, 'Find'], ['with no Find', { find: false }, 'Prompt']]) test(`${what} ${state}: the focus goes to ${to}`, async (t) => {
  const p = page(t, find), draw = await mount(t, 'Transcript'), prompt = new El(), convo = { querySelector: () => prompt };
  const props = { bot: 'Ada', startedAt: null, bubbles: [], working: null, error: 'A line.', of: { botId: 'ada', hostId: 'h' }, relistened: 0, onListen() {}, ...more };
  let v = draw(props);
  if (what.startsWith('Listen')) {
    v('transcript').ref.current = new El({ scrollTop: 0, scrollHeight: 0, clientHeight: 0, dataset: {}, closest: () => convo });
    v('chat-listen').onClick({ currentTarget: new El() }); document.activeElement = document.body; v = draw({ ...props, relistened: 1 });
  } else v(what === 'Dismiss' ? 'chat-dismiss' : 'chat-retry').onClick({ currentTarget: new El({ closest: () => convo }) });
  assert.equal(document.activeElement === p.field ? 'Find' : document.activeElement === prompt ? 'Prompt' : 'elsewhere', to);
});
for (const [state, find, to] of [['with Find open', {}, 'Find'], ['with no Find', { find: false }, 'Prompt']]) test(`"While you were away" closed ${state}: the focus goes to ${to}`, async (t) => {
  const p = page(t, find), prompt = new El(), look = document.querySelector, close = [];
  document.querySelector = (q) => (q.endsWith('.prompt') ? prompt : look(q));
  window.sessionStorage = { getItem: () => '{"bea":"replied"}', setItem() {}, removeItem() {} };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const draw = await mount(t, 'Away', { takeEscape: (_, act) => (close.push(act), () => {}) }), props = { bots: [{ id: 'bea', name: 'Bea' }], states: {}, open: 'ada', previews: {}, onOpen() {} };
  let v; for (let i = 0; i < 4; i++) v = draw(props);
  const card = (v('away').ref.current = new El({ contains: () => true, getBoundingClientRect: () => ({}) }));
  for (const act of [v('away-dismiss').onClick, close.at(-1)]) {
    document.activeElement = card; act();
    assert.equal(document.activeElement === p.field ? 'Find' : document.activeElement === prompt ? 'Prompt' : 'elsewhere', to);
  }
});
for (const [state, find, to] of [['with Find open', {}, 'the page'], ['with no Find', { find: false }, 'Prompt']]) test(`a bot's draft read from the browser, and words that come back, ${state}: the focus is on ${to}`, async (t) => {
  page(t, find);
  const draw = await mount(t, 'Composer', { sentList: () => [], newId: () => 'n' });
  Object.assign(window, { getSelection: () => null, matchMedia: () => ({ matches: false }) }); document.hasFocus = () => true; document.createElement = () => ({ append() {} }); document.activeElement = document.body;
  let own; const props = { placeholder: '', onSend: assert.fail, historyKey: 'ada', onBox: (b) => (own = b ?? own) }, v = draw(props);
  const prompt = (v('prompt').ref.current = new El({ innerText: '', children: [], replaceChildren() {}, prepend() {} }));
  const on = () => (document.activeElement === prompt ? 'Prompt' : document.activeElement === document.body ? 'the page' : 'elsewhere');
  own.put({ id: 'm', text: 'back', pictures: [], files: [] }, 'not sent', 1); assert.equal(on(), to);
  document.activeElement = document.body;
  draw({ ...props, restored: { id: 'd', draft: 'half a thought' } }); assert.equal(on(), to);
});
for (const [state, find, to] of [['with Find open', {}, 'Find'], ['with no Find', { find: false }, 'Prompt']]) test(`a message that goes by itself, its files read, ${state}, while the focus is elsewhere: the focus is on ${to}`, async (t) => {
  const p = page(t, find), sent = [], draw = await mount(t, 'Composer', { sentList: () => [], newId: () => 'n' });
  const v = draw({ placeholder: '', onSend: async (words) => (sent.push(words), null), historyKey: 'ada' });
  const prompt = (v('prompt').ref.current = new El({ innerText: 'with a picture', children: [], replaceChildren() {} }));
  document.activeElement = p.field;
  v('prompt').onKeyDown({ key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: prompt });
  assert.deepEqual([sent, document.activeElement === p.field ? 'Find' : document.activeElement === prompt ? 'Prompt' : 'elsewhere'], [['with a picture'], to]);
});
// Every place in the app that names the message box, or in Composer.tsx gives it the focus. One that is not in here is red: it
// goes through toBox, or stands here with why it need not ask Find first.
const NEED_NOT = [
  ['components/Transcript.tsx', 'const prompt = e.currentTarget', 'Jump to latest: asks toBox on the next line, but for somebody who came from the box'],
  ['components/Viewer.tsx', ";(el?.querySelector<HTMLElement>('.prompt')", "the viewer's own box, as it opens: Find is behind it"],
  ['components/Viewer.tsx', ";(root.current?.querySelector<HTMLElement>('.prompt')", "the viewer's own box"],
  ['components/Viewer.tsx', "on.closest('.prompt')", 'reads only: which keys are the box\'s', 2],
  ['components/Attachments.tsx', "b.closest('.composer')", 'a press in the box, on what waits in it'],
  ['components/Composer.tsx', 'if (document.activeElement !== el) el.focus()', 'toEnd, whose callers are below'],
  ['components/Composer.tsx', 'if (focus) toEnd(el)', 'fillPrompt, whose caller is below'],
  ['components/Composer.tsx', '!!start.focus && !finding()', 'asks'],
  ['components/Composer.tsx', "closest('.composer-undo')", "a press on the box's own Undo"],
  ['components/Composer.tsx', '=== el || idle()) toEnd(el)', 'has it already, or idle() asks'],
  ['components/Composer.tsx', 'if (empty && document.activeElement === box.current) toEnd', 'has it already'],
  ['components/Composer.tsx', 'if (idle()) toEnd', 'idle() asks'],
  ['components/Composer.tsx', "      el.focus()\n      const r = document.createRange()", 'a letter typed: asks toFind on the line before'],
  ['components/Composer.tsx', "      el.focus()\n      window.getSelection()?.collapse(answer, 0)", 'Quote: the person starts an answer in the box'],
  ['components/Composer.tsx', "    el.focus()\n    const sel = window.getSelection()", "a press on the box's own microphone, or its key"],
  ['components/Composer.tsx', "contains(document.activeElement)) el.focus()", 'a send: asks, or the press was in the box'],
];
test('no place in the app gives the message box the focus without asking Find first, but for those known', () => {
  const root = new URL('src/', app), left = NEED_NOT.map((x) => x[3] ?? 1), unknown = [];
  let asks = 0;
  for (const file of readdirSync(root, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('gate'))) {
    const lines = readFileSync(new URL(file, root), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const code = line.replace(/(^|\s)\/\/.*$|^\s*\*.*$/, '');
      const names = /(['"`])(?:(?!\1).)*(\.prompt\b|aria-label="?Prompt|role="?textbox)(?:(?!\1).)*\1/.test(code) && !/closest\('input, textarea/.test(code);
      const gives = file === 'components/Composer.tsx' && /\.focus\(|\btoEnd\((?!el: )|\bfillPrompt\((?!el: )/.test(code);
      if (!names && !gives) return;
      if (/\btoBox\(.*\.prompt/.test(code)) return void asks++;
      const k = NEED_NOT.findIndex(([f, words], n) => f === file && left[n] > 0 && `${line}\n${lines[i + 1] ?? ''}`.includes(words) && (words.includes('\n') || line.includes(words)));
      if (k < 0) unknown.push(`${file}:${i + 1} ${line.trim()}`); else left[k]--;
    });
  }
  assert.deepEqual(unknown, [], 'ask Find first: toBox (components/toFind.ts)');
  assert.deepEqual(NEED_NOT.filter((_, n) => left[n]).map((x) => x.slice(0, 2)), [], 'known, and gone or changed');
  assert.equal(asks, 10);
});

// ── A letter typed where no field is ──
for (const [what, find, to] of [['with Find open', {}, 'Find'], ['with no Find', { find: false }, 'Prompt']]) test(`a letter typed on a message or a button ${what} goes to ${to}, and Enter there goes nowhere`, async (t) => {
  const p = page(t, find), draw = await mount(t, 'Composer', { sentList: () => [], newId: () => 'n', read: () => '' });
  window.getSelection = () => null; document.createRange = () => ({ selectNodeContents() {}, collapse() {} });
  const v = draw({ placeholder: '', onSend: assert.fail, historyKey: 'ada' });
  const prompt = (v('prompt').ref.current = new El({ isConnected: true, innerText: 'half a thought', children: [] }));
  const press = (key) => { const at = document.activeElement; const e = Object.assign(new Event('keydown', { cancelable: true }), { key }); Object.defineProperty(e, 'target', { value: at }); p.win.dispatchEvent(e); };
  const message = new El(); message.focus();
  press('Enter');
  assert.equal(document.activeElement, message);
  press('p');
  assert.equal(document.activeElement === p.field ? 'Find' : document.activeElement === prompt ? 'Prompt' : 'elsewhere', to);
});

// ── The bar itself ──
async function bar(t, texts) {
  const { win } = page(t, { find: false }), shows = [];
  const marks = new Map(), log = new El({ getBoundingClientRect: () => ({ top: 0, bottom: 700 }) });
  const areas = texts.map((data) => ({ nodes: [{ data, length: data.length, parentElement: { closest: (q) => (q.startsWith('button') ? null : 'a block') } }] }));
  Object.assign(document, {
    querySelector: (q) => (q === '.transcript' ? log : null), querySelectorAll: () => areas,
    createTreeWalker: (area) => { let i = 0; return { nextNode: () => area.nodes[i++] ?? null }; },
    createRange: () => new Range(),
  });
  Object.assign(globalThis, { NodeFilter: { SHOW_TEXT: 4 }, Range: class { setStart(n) { this.startContainer = n; } setEnd() {} getBoundingClientRect() { return { top: 2000, bottom: 2020 }; } }, CSS: { highlights: marks }, Highlight: class { constructor(...r) { this.size = r.length; } } });
  const draw = await mount(t, 'FindBar', { centerInTranscript: (_, r) => (shows.push(r.startContainer.data), () => {}), goTo: () => true });
  let v = draw();
  const key = (k) => win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: k, metaKey: true }));
  const settle = () => { for (let i = 0; i < 4; i++) v = draw(); };
  return {
    shows, settle, open: () => { key('f'); v = draw(); }, type: (value) => { v('find-field').onChange({ target: { value } }); v = draw(); },
    enter: (shiftKey = false) => { v('find-field').onKeyDown({ key: 'Enter', shiftKey, nativeEvent: {}, preventDefault() {} }); settle(); },
    close: () => { v('find-close').onClick(); settle(); }, says: () => [v('find-field')?.value, v('find-count')?.children],
  };
}
test('new words in Find never stand beside the count of the ones before, in any drawing', async (t) => {
  const b = await bar(t, ['Is oak hard?', 'Yes, an oak floor lasts. Pine is soft.']);
  b.open(); b.settle();
  assert.deepEqual(b.says(), ['', '']);
  b.type('oak');
  assert.deepEqual(b.says(), ['oak', ''], 'not searched for yet: it does not say that there is none');
  b.settle(); assert.deepEqual(b.says(), ['oak', '1 of 2']);
  b.type('p');
  assert.deepEqual(b.says(), ['p', '']);
  b.settle(); assert.deepEqual(b.says(), ['p', '1 of 1']);
  b.type('walrus'); b.settle(); assert.deepEqual(b.says(), ['walrus', 'No matches']);
});
test('Find opened again on its last words says nothing of them until they are found', async (t) => {
  const b = await bar(t, ['Is oak hard?', 'An oak floor.']);
  b.open(); b.type('oak'); b.settle(); b.close(); b.open();
  assert.deepEqual(b.says(), ['oak', '']);
  b.settle(); assert.deepEqual(b.says(), ['oak', '1 of 2']);
});
test('Enter with one match goes back to it', async (t) => {
  const one = await bar(t, ['Pine is soft.']);
  one.open(); one.type('pine'); one.settle();
  assert.equal(one.shows.length, 1);
  one.settle(); assert.equal(one.shows.length, 1, 'nothing moves by itself');
  one.enter(); one.enter(true);
  assert.deepEqual([one.shows.length, one.says()[1]], [3, '1 of 1']);
});
test('… and with two to the other, once', async (t) => {
  const two = await bar(t, ['One oak.', 'Another oak.']);
  two.open(); two.type('oak'); two.settle(); two.enter();
  assert.deepEqual([two.shows, two.says()[1]], [['One oak.', 'Another oak.'], '2 of 2']);
});
