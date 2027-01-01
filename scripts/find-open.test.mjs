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
import * as overlayData from '../app/src/components/overlays/data.ts';

const app = new URL('../app/', import.meta.url);
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const REACTS = asData((/\bFragment\b/.test(REACT) ? REACT : `${REACT}\nexport const Fragment = 'fragment', createElement = (type, props) => ({type, props})`) + (/\buseId\b/.test(REACT) ? '' : `\nexport const useId = () => 'id'`));
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : nothing), apply: () => undefined });
globalThis.HTMLElement ??= class {};
globalThis.Element ??= class {};
class El extends globalThis.Element { constructor(more) { super(); Object.assign(this, more); } get ownerDocument() { return document; } closest() { return null; } contains(x) { return x === this; } matches() { return false; } focus() { document.activeElement = this; } }
Object.setPrototypeOf(El.prototype, globalThis.HTMLElement.prototype); Object.setPrototypeOf(globalThis.HTMLElement.prototype, globalThis.Element.prototype);

/** One of the page's components, with all it imports stood in for but Find's way back and the transcript's end. */
async function mount(t, name, given = {}, entry = name.split('/').pop()) {
  if (name === 'overlays/Settings') given = { ...overlayData, ...given };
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
      if (/\/(toFind|findText|scroll-end|status-line)$/.test(from)) return next(`${from}.ts`, context);
      return next(asData((asks.get(from) ?? []).map((n) => `export const ${n} = globalThis.__given('${n}')`).join('\n') + `\n// ${file} ${Math.random()}`), context);
    },
    load: (url, context, next) => (url.startsWith(file) ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
  });
  t.after(() => hooks.deregister());
  const mod = await import(`${file}?${Math.random()}`), { render, reset } = await import('react');
  t.after(reset);
  const flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
  /** Drawn once: what a person can be shown before what its effects set is drawn. */
  return (props = {}) => { const all = flat(render(() => mod[entry](props))); return (cls) => all.find((x) => x.type === cls || x.props?.className?.split(' ').includes(cls))?.props; };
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

// A bot can be shown while the previous bot still owns the page.
test('the avatar editor keeps its Undo across updates only for the same bot', async (t) => {
  page(t);
  const draw = await mount(t, 'overlays/index', {}, 'Overlay');
  const editor = (id, colour) => draw({ name: 'edit-avatar', scene: { active: id, bots: [{ id, colour }] } })('overlay').children;
  assert.deepEqual([editor('bea', 'Blue').key, editor('bea', 'Red').key, editor('ada', 'Green').key], ['bea', 'bea', 'ada']);
});

async function switcherLast(t) {
  page(t);
  const Switcher = () => null, draw = await mount(t, 'Shell', { Switcher });
  const bots = ['ada', 'bo', 'cy'].map((id) => ({ id, name: id }));
  return (active, picked = active) => draw({ scene: { active, bots }, picked })(Switcher).last();
}

test('Go to bot remembers only a switch that came through', async (t) => {
  const last = await switcherLast(t);
  assert.equal(last('ada'), undefined);
  assert.equal(last('bo'), 'ada');
  const held = last('bo', 'cy');
  assert.equal(last('bo'), 'ada', 'the pick was taken back');
  assert.equal(held, 'bo', 'still waiting');
  assert.equal(last('bo', 'cy'), 'bo');
  assert.equal(last('cy'), 'bo', 'same tile, now open');
});

test('Go to bot highlights the open bot while the picked bot loads', async (t) => {
  const last = await switcherLast(t);
  assert.equal(last('ada'), undefined);
  assert.equal(last('bo'), 'ada');
  assert.equal(last('bo', 'cy'), 'bo', 'Cy is shown but Bo is still open');
  assert.equal(last('bo', 'cy'), 'bo', 'still loading on the next draw');
});

test('Go to bot distinguishes names that display alike after spaces collapse', async (t) => {
  const { win } = page(t);
  const draw = await mount(t, 'Switcher', { arrange: (bots) => bots, searchRows: overlayData.searchRows });
  const bots = [{ id: 'a', name: 'Ada Review', description: 'North' }, { id: 'b', name: 'Ada  Review', description: 'South' }];
  const props = { bots, names: {}, waiting: [] };
  draw(props);
  win.dispatchEvent(Object.assign(new Event('keydown'), { key: 'k', metaKey: true }));
  draw(props)('switcher-field').onChange({ target: { value: 'REVIEW ada' } });
  const rows = draw(props)('switcher-list').children;
  assert.deepEqual(rows.map((row) => row.props['aria-label']), ['Ada Review, 1 of 2, North', 'Ada  Review, 2 of 2, South']);
});

test('Go to bot tells two waiting Cafés apart without numbering Cafe', async (t) => {
  const { win } = page(t);
  const draw = await mount(t, 'Switcher', { arrange: (bots) => bots, searchRows: overlayData.searchRows });
  const bots = [{ id: 'a', name: 'Café', description: 'North' }, { id: 'b', name: 'Cafe\u0301', description: 'South' }, { id: 'c', name: 'Cafe' }];
  const props = { bots, names: {}, waiting: ['a', 'b', 'c'] };
  draw(props);
  win.dispatchEvent(Object.assign(new Event('keydown'), { key: 'k', metaKey: true }));
  draw(props)('switcher-field').onChange({ target: { value: 'Café' } });
  const rows = draw(props)('switcher-list').children;
  assert.deepEqual(rows.map((row) => row.props['aria-label']), [
    'Café, 1 of 2, North, Waiting for you',
    'Cafe\u0301, 2 of 2, South, Waiting for you',
    'Cafe, Waiting for you',
  ]);
});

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
const LEFT = { 'Send again': { onRetry() {} }, Dismiss: { onDismiss() {} }, 'Listen again, and it does': {}, 'Listen again while the page already tries by itself, and it does': { listening: true } };
for (const [what, more] of Object.entries(LEFT)) for (const [state, find, to] of [['with Find open', {}, 'Find'], ['with no Find', { find: false }, 'Prompt']]) test(`${what} ${state}: the focus goes to ${to}`, async (t) => {
  const p = page(t, find), draw = await mount(t, 'Transcript'), prompt = new El(), convo = { querySelector: () => prompt };
  const props = { bot: 'Ada', startedAt: null, bubbles: [], working: null, error: 'A line.', of: { botId: 'ada', hostId: 'h' }, relistened: 0, onListen() {}, ...more };
  let v = draw(props);
  if (what.startsWith('Listen')) {
    v('transcript').ref.current = new El({ scrollTop: 0, scrollHeight: 0, clientHeight: 0, dataset: {}, closest: () => convo });
    // The button is in the page and has the focus as it is pressed; when the try opens it goes, and the focus with it.
    const button = v('chat-listen').ref.current = new El(); button.focus();
    assert.ok(document.activeElement === button, 'control: the button has the focus before the press');
    v('chat-listen').onClick({ currentTarget: button }); assert.ok(document.activeElement === button, 'control: the press itself moves nothing');
    document.activeElement = document.body; v = draw({ ...props, relistened: 1 });
  } else v(what === 'Dismiss' ? 'chat-dismiss' : 'chat-retry').onClick({ currentTarget: new El({ closest: () => convo }) });
  assert.equal(document.activeElement === p.field ? 'Find' : document.activeElement === prompt ? 'Prompt' : 'elsewhere', to);
});
for (const [state, find, to] of [['with Find open', {}, 'Find'], ['with no Find', { find: false }, 'Prompt']]) test(`"While you were away" closed ${state}: the focus goes to ${to}`, async (t) => {
  const p = page(t, find), prompt = new El(), look = document.querySelector, close = [];
  document.querySelector = (q) => (q.endsWith('.prompt') ? prompt : look(q));
  window.sessionStorage = { getItem: () => '{"bea":"replied"}', setItem() {}, removeItem() {} };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const draw = await mount(t, 'Away', { takeEscape: (_, act) => (close.push(act), () => {}), fleetTurns: () => ({ working: new Map(), ended: new Map() }) });
  const props = { bots: [{ id: 'bea', name: 'Bea' }], sessions: { bea: 's-bea' }, fleet: () => 'idle', open: 'ada', previews: {}, reads: new Map(), onOpen() {} };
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
  ['components/Viewer.tsx', "const box = root.current?.querySelector<HTMLElement>('.prompt')", "the viewer's own box, at a letter typed in the viewer"],
  ['components/Viewer.tsx', "on.closest('.prompt')", 'reads only: which keys are the box\'s', 2],
  ['components/Attachments.tsx', "b.closest('.composer')", 'a press in the box, on what waits in it'],
  ['components/Composer.tsx', 'if (document.activeElement !== el) el.focus()', 'toEnd, whose callers are below'],
  ['components/Composer.tsx', 'if (focus) toEnd(el)', 'fillPrompt, whose caller is below'],
  ['components/Composer.tsx', '!!start.focus && !finding()', 'asks'],
  ['components/Composer.tsx', "closest('.composer-undo')", "a press on the box's own Undo"],
  ['components/Composer.tsx', '=== el || idle()) toEnd(el)', 'has it already, or idle() asks'],
  ['components/Composer.tsx', 'if (!letters && document.activeElement === el) toEnd(el)', 'has it already'],
  ['components/Composer.tsx', 'if (untouched && document.activeElement === el) toEnd(el)', 'has it already'],
  ['components/Composer.tsx', 'if (idle()) toEnd', 'idle() asks'],
  ['components/Composer.tsx', '      toEnd(el)\n      if (writing.tail)', 'idle() asks, on the line before'],
  ['chat/typing-on.ts', 'const BOX = ', 'TYPING_SCRIPT, as the document comes: no Find is open yet, and only if nothing has the focus'],
  ['components/Composer.tsx', 'export const promptHere = ', 'only reads which box stands first'],
  ['components/WaitBox.tsx', 'if (focus.current) el.focus()', 'the box already had the focus at the pick'],
  ['components/Composer.tsx', '  el.focus()\n  if (!caret?.(into))', 'the box had the focus as it left, and nothing else took it'],
  ['components/Composer.tsx', 'if (!caret?.(into)) toEnd(el)', 'same focus, the caret was in a node that has since gone'],
  ['components/Composer.tsx', 'if (focused && (moved || styled)) toEnd(el)', 'has it already, or the box in whose place it came had it: that asks'],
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
      const gives = ['components/Composer.tsx', 'components/WaitBox.tsx'].includes(file) && /\.focus\(|\btoEnd\((?!el: )|\bfillPrompt\((?!el: )/.test(code);
      if (!names && !gives) return;
      if (/\btoBox\(.*\.prompt/.test(code)) return void asks++;
      const k = NEED_NOT.findIndex(([f, words], n) => f === file && left[n] > 0 && `${line}\n${lines[i + 1] ?? ''}`.includes(words) && (words.includes('\n') || line.includes(words)));
      if (k < 0) unknown.push(`${file}:${i + 1} ${line.trim()}`); else left[k]--;
    });
  }
  assert.deepEqual(unknown, [], 'ask Find first: toBox (components/toFind.ts)');
  assert.deepEqual(NEED_NOT.filter((_, n) => left[n]).map((x) => x.slice(0, 2)), [], 'known, and gone or changed');
  assert.equal(asks, 12);
});

// ── Command+F in Settings ──
for (const [what, drawn] of [['where its search field is drawn: the field takes it', true], ['on a narrow window, where it is not drawn: the key is left to the browser\'s own find', false]]) test(`Command+F in Settings ${what}`, async (t) => {
  page(t, { find: false, behind: true });
  const v = (await mount(t, 'overlays/Settings'))({ onPref() {} }), search = [v('set-search').children].flat().find((x) => x?.type === 'input');
  assert.ok(search, 'the live page has the field');
  const field = (search.props.ref.current = new El({ picked: 0, select() { this.picked++; }, getClientRects: () => (drawn ? [{}] : []) }));
  document.activeElement = document.body;
  const key = Object.assign(new Event('keydown', { cancelable: true }), { key: 'f', metaKey: true });
  document.dispatchEvent(key);
  assert.deepEqual([key.defaultPrevented, document.activeElement === field, field.picked], drawn ? [true, true, 1] : [false, false, 0]);
});

test('Settings with words in its search field still has every section, for a window made too narrow to draw the field', async (t) => {
  page(t, { find: false, behind: true });
  const sections = ['General', 'Computer', 'Updates'], draw = await mount(t, 'overlays/Settings', { settingsSections: sections });
  const tabs = (v) => v('set-nav').children.flat().filter((x) => x?.props?.className === 'set-tab').map((x) => x.key);
  let v = draw({ onPref() {} });
  assert.deepEqual([tabs(v), v('set-nav')['data-searching']], [sections, undefined]);
  [v('set-search').children].flat().find((x) => x?.type === 'input').props.onChange({ target: { value: 'spell' } });
  v = draw({ onPref() {} });
  assert.deepEqual([tabs(v), v('set-nav')['data-searching'], !!v('set-hits')], [sections, true, true], 'settings.css shows the one or the other');
  assert.equal(draw({})('set-nav')['data-searching'], undefined, 'a gate scene has no field');
});

test('Search settings puts Version before a bot named Vérsion and the keys follow that order', async (t) => {
  page(t, { find: false });
  const draw = await mount(t, 'overlays/Settings', { arrange: (bots) => bots });
  const live = { onPref() {}, bots: [{ name: 'Vérsion' }] };
  let v = draw(live);
  const field = () => [v('set-search').children].flat().find((x) => x?.type === 'input').props;
  const current = () => v('set-nav').children.flat().find((x) => x?.props?.['aria-current'] === 'page')?.key;
  const press = (key) => { field().onKeyDown({ key, nativeEvent: {}, preventDefault() {} }); v = draw(live); };
  const picked = () => {
    const hit = v('set-hits').children.find((x) => x.props['aria-selected']);
    assert.ok(hit && hit.props.id === field()['aria-activedescendant']);
    return hit.props.children.join('');
  };
  assert.equal(current(), 'General');
  field().onChange({ target: { value: 'version' } });
  v = draw(live);
  assert.deepEqual(v('set-hits').children.map((x) => x.props.children.join('')), ['Version · Updates', 'Vérsion · General']);
  assert.equal(picked(), 'Version · Updates');
  press('ArrowDown');
  assert.equal(picked(), 'Vérsion · General');
  press('ArrowUp');
  assert.equal(picked(), 'Version · Updates');
  press('Enter');
  assert.equal(current(), 'Updates');
  assert.equal(field().value, '');
});

for (const [value, names, expected] of [
  ['ΚΟΣ', ['ΚΟΣΜΟΣ'], ['ΚΟΣΜΟΣ · General']],
  ['zoe team', ['Zoë Team', 'Team Zoe', 'Zoe Team'], ['Zoe Team · General', 'Zoë Team · General']],
]) test('Search settings matches the phrase ' + value + ' in the rail', async (t) => {
  page(t, { find: false });
  const draw = await mount(t, 'overlays/Settings', { arrange: (bots) => bots });
  const live = { onPref() {}, bots: names.map((name) => ({ name })) };
  const field = [draw(live)('set-search').children].flat().find((x) => x?.type === 'input').props;
  field.onChange({ target: { value } });
  const hits = [draw(live)('set-hits').children].flat().filter((x) => x.props.role === 'option');
  assert.deepEqual(hits.map((x) => x.props.children.join('')), expected);
});

test('changing Settings sections starts at the top even after scrolling down General', async (t) => {
  page(t, { find: false });
  const draw = await mount(t, 'overlays/Settings'), live = { page: 'General', onPref() {} };
  const view = new El({ scrollTop: 360 });
  const start = draw(live);
  start('set-body').ref.current = new El({ parentElement: view });
  const press = (name) => {
    const tabs = draw(live)('set-nav').children.flat().filter((x) => x?.props?.className === 'set-tab');
    tabs.find((x) => x.props.children[1].props.children === name).props.onClick();
    assert.equal(draw(live)('h2').children, name);
  };
  press('General');
  assert.equal(view.scrollTop, 360, 'staying in General keeps the place');
  press('Computer');
  assert.equal(view.scrollTop, 0, 'Computer inherited the scroll from General');
  view.scrollTop = 120;
  draw(live);
  assert.equal(view.scrollTop, 120, 'a redraw keeps the place in Computer');
  press('General');
  assert.equal(view.scrollTop, 0, 'General inherited the scroll from Computer');
});

test('Down in Search settings scrolls just far enough to show the picked match and leaves one in view alone', async (t) => {
  page(t, { find: false });
  const draw = await mount(t, 'overlays/Settings'), live = { onPref() {} };
  const field = (v) => [v('set-search').children].flat().find((x) => x?.type === 'input').props;
  field(draw(live)).onChange({ target: { value: 'e' } });
  let v = draw(live);
  const list = new El({ scrollTop: 0, clientHeight: 60, children: [0, 30, 60].map((offsetTop) => ({ offsetTop, offsetHeight: 30 })) });
  if (v('set-hits').ref) v('set-hits').ref.current = list;
  let kept = false;
  v('set-hits').onMouseDown?.({ preventDefault() { kept = true; } });
  assert.ok(kept, 'a press between the matches or on their scrollbar leaves the focus in the field');
  const down = () => { field(v).onKeyDown({ key: 'ArrowDown', nativeEvent: {}, preventDefault() {} }); v = draw(live); };
  down();
  assert.equal(list.scrollTop, 0, 'the second row fits');
  down();
  assert.equal(list.scrollTop, 30, 'the third row was below the list');
  list.scrollTop = 0;
  draw(live);
  assert.equal(list.scrollTop, 0, 'a redraw leaves a hand-scrolled list alone');
  field(v).onChange({ target: { value: 't' } });
  v = draw(live);
  field(v).onChange({ target: { value: 'te' } });
  list.scrollTop = 30;
  draw(live);
  assert.equal(list.scrollTop, 0, 'new words bring the first match back');
});

test('Settings made too narrow to draw its search field, and wide again: the field has its focus, its words and its caret back, unless its person went elsewhere', async (t) => {
  const p = page(t, { find: false, behind: true }), draw = await mount(t, 'overlays/Settings'), live = { onPref() {} };
  const input = () => [draw(live)('set-search').children].flat().find((x) => x?.type === 'input').props;
  let drawn = true;
  input().onChange({ target: { value: 'spell' } });
  const field = (input().ref.current = new El({ selectionStart: 2, selectionEnd: 4, selectionDirection: 'backward', setSelectionRange(...x) { this.caret = x; }, getClientRects: () => (drawn ? [{}] : []) }));
  const sized = (wide) => { drawn = wide; p.win.dispatchEvent(new Event('resize')); };
  const enters = () => { field.focus(); input().onFocus?.({ currentTarget: field }); }, leaves = (to) => { document.activeElement = to; input().onBlur?.({ currentTarget: field }); };
  enters(); sized(false); leaves(document.body); assert.equal(document.activeElement, document.body, 'it is not drawn');
  sized(true); assert.deepEqual([document.activeElement === field, field.caret, input().value], [true, [2, 4, 'backward'], 'spell']);
  const tab = new El();
  sized(false); leaves(document.body); tab.focus(); sized(true); assert.equal(document.activeElement, tab, 'a section was pressed meanwhile');
  enters(); leaves(document.body); sized(false); sized(true); assert.equal(document.activeElement, document.body, 'it was left before');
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
async function bar(t, texts, given = {}) {
  const { win } = page(t, { find: false }), shows = [];
  const marks = new Map(), log = new El({ getBoundingClientRect: () => ({ top: 0, bottom: 700 }) });
  const was = globalThis.Text;
  globalThis.Text = class { constructor(data) { this.data = data; } get length() { return this.data.length; } };
  t.after(() => { if (was) globalThis.Text = was; else delete globalThis.Text; });
  const areas = texts.map((data) => {
    const node = new Text(data), area = { childNodes: [node], closest: (q) => q.startsWith('button') ? null : area };
    node.parentElement = area;
    return area;
  });
  Object.assign(document, {
    querySelector: (q) => (q === '.transcript' ? log : null), querySelectorAll: () => areas,
    createTreeWalker: (area) => { let i = 0; return { nextNode: () => area.childNodes[i++] ?? null }; },
    createRange: () => new Range(),
  });
  if (given.log) Object.assign(document, { querySelector: (q) => (q === '.transcript' ? given.log : null) });
  Object.assign(globalThis, { NodeFilter: { SHOW_TEXT: 4 }, Range: class { setStart(n) { this.startContainer = n; } setEnd() {} getBoundingClientRect() { return given.rect?.(this.startContainer) ?? { top: 2000, bottom: 2020 }; } }, CSS: { highlights: marks }, Highlight: class extends Set { constructor(...r) { super(r); } } });
  const render = await mount(t, 'FindBar', { centerInTranscript: (_, r) => (shows.push(r.startContainer.data), () => {}), goTo: () => true, ...given.reveal });
  let props = given.props ?? {};
  const reports = [];
  const draw = () => {
    const next = render(props);
    if (next('find-field')) {
      const live = next('find-count');
      assert.equal(live?.['aria-live'], 'polite');
      reports.push(live.children);
    }
    return next;
  };
  let v = draw();
  const key = (k) => win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: k, metaKey: true }));
  const settle = () => { for (let i = 0; i < 4; i++) v = draw(); };
  return {
    state: (stored, between = false) => { props = { stored, between }; v = draw(); },
    attach: (box) => { v('find-bar').ref.current = new El({ parentElement: box }); },
    reports: () => reports.splice(0).filter((s, i, all) => !i || s !== all[i - 1]),
    marked: () => [...(marks.get('find') ?? [])].map((r) => r.startContainer.data),
    shows, settle, button: () => { win.dispatchEvent(new Event('barkbot:find')); v = draw(); }, open: () => { key('f'); v = draw(); }, type: (value) => { v('find-field').onChange({ target: { value } }); v = draw(); },
    enter: (shiftKey = false) => { v('find-field').onKeyDown({ key: 'Enter', shiftKey, nativeEvent: {}, preventDefault() {} }); settle(); },
    close: () => { v('find-close').onClick(); settle(); }, says: () => [v('find-field')?.value, v('find-count')?.children],
  };
}
for (const rows of [[], ['Pine is soft.']]) test(`Find with ${rows.length} unrelated rows waits for the read, including a failure and retry`, async (t) => {
  const b = await bar(t, rows, { props: { stored: 'waiting' } });
  try {
    b.open(); b.type('oak'); b.settle();
    const waiting = b.reports();
    b.state('failed'); b.settle();
    const failed = b.reports();
    b.type('birch');
    assert.deepEqual(b.says(), ['birch', ''], 'new words before their search');
    b.settle();
    const changed = b.reports();
    b.state('waiting'); b.settle();
    const retry = b.reports();
    b.state('known'); b.settle();
    assert.deepEqual(b.says(), ['birch', 'No matches'], 'no new row or key');
    assert.deepEqual(b.reports().filter(Boolean), ['No matches']);
    assert.deepEqual({ waiting, failed, changed, retry }, { waiting: [''], failed: ['Not loaded'], changed: ['', 'Not loaded'], retry: [''] });
    b.type(''); b.settle();
    assert.deepEqual(b.says(), ['', '']);
  } finally { b.close(); }
  assert.deepEqual(b.says(), [undefined, undefined]);
});

test('Next shows the whole match across a coloured keyword and its name in wide code without CSS highlights', async (t) => {
  const b = await bar(t, ['const'], { reveal: { inSight: () => true } });
  const area = document.querySelectorAll('.bubble-text')[0], keyword = area.childNodes[0], name = new Text(' boardThickness');
  area.childNodes.push(name);
  const box = new El({ clientLeft: 0, clientTop: 0, clientWidth: 240, scrollWidth: 800, scrollLeft: 0,
    getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  const pieces = [];
  for (const [node, x] of [[keyword, 480], [name, 520]]) {
    node.parentElement = area;
    node.after = ({ mark }) => {
      mark.parentElement = box;
      mark.getBoundingClientRect = () => ({ left: x - box.scrollLeft, right: x + 8 * mark.textContent.length - box.scrollLeft });
      pieces.push(mark);
    };
  }
  document.createElement = () => new El({ classList: { add() {}, remove() {} } });
  document.createDocumentFragment = () => ({ appendChild(mark) { this.mark = mark; } });
  document.createTreeWalker = () => ({ nextNode: () => name });
  document.createRange = () => ({
    setStart(node, offset) { this.startContainer = node; this.startOffset = offset; },
    setEnd(node, offset) { this.endContainer = node; this.endOffset = offset; },
    setStartBefore(mark) { this.first = mark; }, setEndAfter(mark) { this.last = mark; },
    getBoundingClientRect() { return { left: this.first.getBoundingClientRect().left, right: this.last.getBoundingClientRect().right }; },
  });
  const { Highlight, getComputedStyle } = globalThis;
  globalThis.Highlight = undefined;
  globalThis.getComputedStyle = () => ({ overflowX: 'auto', overflowY: 'visible' });
  try {
    b.open(); b.type('const boardThickness'); b.settle();
    assert.deepEqual(b.says(), ['const boardThickness', '1 of 1']);
    assert.deepEqual(pieces.map((m) => m.textContent), ['const', ' boardThickness']);
    box.scrollLeft = 0;
    b.enter();
    assert.ok(pieces[0].getBoundingClientRect().left >= 0, 'keyword visible');
    assert.ok(pieces[1].getBoundingClientRect().right <= box.clientWidth, 'name visible after Next');
  } finally {
    globalThis.Highlight = Highlight;
    if (getComputedStyle) globalThis.getComputedStyle = getComputedStyle; else delete globalThis.getComputedStyle;
    b.close();
  }
});

test('Find follows the same oak as earlier hits arrive, without another scroll, then steps from it', async (t) => {
  const b = await bar(t, ['Which tree?', 'Red oak.']);
  const [question, reply] = document.querySelectorAll('.bubble-text').map((area) => area.childNodes[0]);
  const original = globalThis.MutationObserver;
  let notify;
  const write = (target, data) => { target.data = data; notify([{ target }]); b.settle(); };
  const current = () => [...CSS.highlights.get('find-current')].map((r) => r.startContainer.data);
  const ring = () => [...CSS.highlights.get('find-current')].map((r) => [...CSS.highlights.get('find')].indexOf(r) + 1);
  try {
    globalThis.MutationObserver = class extends original { constructor(fn) { super(); notify = fn; } };
    b.open(); b.attach(new El({ querySelector: () => null }));
    (await import('react')).effectsAgain();
    b.type('oak'); b.settle();
    assert.deepEqual([b.says()[1], current(), b.shows], ['1 of 1', ['Red oak.'], ['Red oak.']]);
    write(question, 'Which oak?');
    assert.deepEqual([b.says()[1], current(), b.shows], ['2 of 2', ['Red oak.'], ['Red oak.']]);
    write(reply, 'White oak. Red oak.');
    assert.deepEqual([b.says()[1], ring()], ['3 of 3', [3]]);
    write(reply, 'White oak. Red oak. Black oak.');
    assert.deepEqual([b.says()[1], ring(), b.shows], ['3 of 4', [3], ['Red oak.']]);
    b.enter();
    assert.deepEqual([b.says()[1], ring(), b.shows.length], ['4 of 4', [4], 2]);
    b.enter(true);
    assert.deepEqual([b.says()[1], ring(), b.shows.length], ['3 of 4', [3], 3]);
    write(reply, 'Maple.');
    assert.deepEqual([b.says()[1], current()], ['1 of 1', ['Which oak?']], 'the old match is gone');
    write(question, 'Which tree?');
    assert.equal(b.says()[1], 'No matches');
    assert.equal(CSS.highlights.has('find-current'), false);
  } finally {
    globalThis.MutationObserver = original;
    question.data = 'Which tree?'; reply.data = 'Red oak.';
    b.close();
  }
});

test('the last row drawn together with known is searched before Find announces a miss', async (t) => {
  const b = await bar(t, ['Pine.'], { props: { stored: 'waiting' } });
  const previous = globalThis.MutationObserver, pending = [], text = document.querySelectorAll('.bubble-text')[0].childNodes[0];
  const original = text.data;
  try {
    globalThis.MutationObserver = class extends previous { takeRecords() { return pending.splice(0); } };
    b.open();
    b.attach(new El({ querySelector: () => null }));
    (await import('react')).effectsAgain();
    b.type('oak'); b.settle();
    const waiting = b.reports();
    // The browser has not delivered its observer callback yet, but takeRecords can see the edit.
    text.data = 'Pine or oak.';
    pending.push({ target: text });
    b.state('known'); b.settle();
    assert.deepEqual([waiting, b.reports(), b.marked(), pending.length], [[''], ['', '1 of 1'], ['Pine or oak.'], 0]);
  } finally {
    globalThis.MutationObserver = previous;
    text.data = original;
    b.close();
  }
});

test('a partial read keeps a real hit even on failure, and the next pick clears it on its first drawing', async (t) => {
  const b = await bar(t, ['One oak.'], { props: { stored: 'waiting' } });
  try {
    b.open(); b.type('oak'); b.settle();
    assert.deepEqual([b.reports(), b.marked()], [['', '1 of 1'], ['One oak.']]);
    b.state('failed'); b.settle();
    assert.deepEqual([b.reports(), b.marked()], [['1 of 1'], ['One oak.']]);
    b.state('waiting', true); b.settle();
    assert.deepEqual([b.reports(), b.marked()], [[''], []]);
    b.state('waiting'); b.settle();
    assert.deepEqual([b.says(), b.marked()], [['oak', '1 of 1'], ['One oak.']], 'a cancelled pick');
    b.state('known'); b.settle();
    assert.deepEqual(b.says(), ['oak', '1 of 1']);
    b.type(''); b.settle();
    assert.deepEqual([b.says(), b.marked()], [['', ''], []]);
  } finally { b.close(); }
});

test('Command+F leaves a modal alone and opens Find once it closes', async (t) => {
  const b = await bar(t, []), look = document.querySelector;
  const press = () => {
    const key = Object.assign(new Event('keydown', { cancelable: true }), { key: 'f', metaKey: true });
    window.dispatchEvent(key);
    b.settle();
    return [key.defaultPrevented, b.says()[0]];
  };
  document.querySelector = (q) => q === '[aria-modal=true]' ? new El() : look(q);
  assert.deepEqual(press(), [false, undefined], 'the browser keeps the key and no field appears behind the dialog');
  document.querySelector = look;
  assert.deepEqual(press(), [true, ''], 'without the dialog the bar takes the key and shows its field');
});

test('Find opens with no key too, from the button a phone has in the panel, and searches as ever', async (t) => {
  const b = await bar(t, ['an oak', 'no tree']);
  assert.equal(b.says()[0], undefined, 'control: it is shut');
  b.button(); b.type('oak'); b.settle();
  assert.deepEqual([b.says(), b.shows], [['oak', '1 of 1'], ['an oak']]);
});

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
test('Find shows the cut part of an answered card only for its current match', async (t) => {
  const attrs = new Set(), line = new El({
    isConnected: true, clientWidth: 100, scrollWidth: 300, scrollLeft: 0, querySelector: () => null,
    hasAttribute: (k) => attrs.has(k), setAttribute: (k) => attrs.add(k), removeAttribute: (k) => attrs.delete(k),
    getBoundingClientRect: () => ({ left: 0, right: line.clientWidth }),
  });
  const hit = () => ({ left: 220 - line.scrollLeft, right: 260 - line.scrollLeft });
  const b = await bar(t, ['A long detail with oak near the end', 'Another oak'], { rect: hit });
  const [card] = document.querySelectorAll('.qcard');
  card.closest = (q) => q.includes('.decided-detail') ? line : null;
  const rest = () => assert.deepEqual([attrs.has('data-find'), line.scrollLeft], [false, 0]);
  b.open(); rest(); assert.ok(hit().left > line.clientWidth);
  b.type('oak'); b.settle();
  assert.equal(b.says()[1], '1 of 2');
  assert.ok(attrs.has('data-find') && hit().left >= 0 && hit().right <= line.clientWidth, 'the counted word is inside the detail');
  b.enter(); assert.equal(b.says()[1], '2 of 2'); rest();
  b.enter(); assert.equal(b.says()[1], '1 of 2'); assert.ok(line.scrollLeft > 0);
  b.close(); rest();
  line.clientWidth = line.scrollWidth;
  b.open(); b.settle(); assert.equal(b.says()[1], '1 of 2'); rest();
  b.close();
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

// ── A match in the middle of Jump to latest ──
// The page reads where the conversation stood when it last heard; the browser's smooth scroll is further on. Stopped, it stands
// where the browser had it, and the page hears of that some frames later.
const FIRST = 1100, SECOND = 1500, THIRD = 1550;
async function jumped(t, { ahead, news = 2, frame = 16, atEnd = false, third = false }) {
  const hooks = registerHooks({ resolve: (from, context, next) => (context.parentURL?.includes('/reveal.ts') ? next(asData('export const HEAD = 60, FOOT = 4, footOf = (_, view) => view.bottom, rowsOf = (row) => [row], standOn = () => {}'), context) : next(from, context)) });
  t.after(() => hooks.deregister());
  const reveal = await import(`${new URL('src/components/reveal.ts', app)}?${Math.random()}`);
  let known = 1000, there = 1000, wait = 0, jumping = false, now = performance.now(), queue = [];
  const ears = new EventTarget(), set = (v) => { known = there = v; wait = 0; }, made = [], told = [];
  const log = new El({
    isConnected: true, scrollHeight: 5000, clientHeight: 700, clientWidth: 632, getBoundingClientRect: () => ({ top: 0, bottom: 700 }), contains: () => true,
    addEventListener: ears.addEventListener.bind(ears), get scrollTop() { return known; },
    scrollTo({ top }) { made.push(top); if (top === known) wait = news; else set(top); },
  });
  Object.defineProperty(log, 'scrollTop', { get: () => known });
  const b = await bar(t, ['One oak.', 'Another oak.', ...(third ? ['A third oak.'] : [])], { log, reveal, rect: (n) => { const top = ({ 'One oak.': FIRST, 'Another oak.': SECOND, 'A third oak.': THIRD })[n.data] - known; return { top, bottom: top + 20, height: 20 }; } });
  Object.assign(globalThis, { requestAnimationFrame: (f) => queue.push(f), cancelAnimationFrame: (id) => { queue[id - 1] = null; } });
  // What Transcript.tsx does when Find has shown a match.
  t.after(reveal.onMatch((moved) => { told.push(moved); const was = jumping; jumping = false; if (was) log.scrollTo({ top: known, behavior: 'instant' }); return was && !atEnd; }));
  const frames = (n) => { for (let i = 0; i < n; i++) { now += frame; if (wait && !--wait) known = there; for (const f of queue.splice(0)) f?.(now); } };
  b.open(); b.type('oak'); b.settle(); frames(30);
  assert.deepEqual([b.says()[1], known, made.length], [`1 of ${third ? 3 : 2}`, 1000, 0], 'the first match in sight, and nothing has moved');
  told.length = 0;
  return { b, frames, made, told, log, next: () => { now = performance.now(); jumping = true; there = known + ahead; b.enter(); }, by: (y) => { ears.dispatchEvent(new Event('wheel')); set(known + y); }, move: (y) => set(known + y),
    at: () => known, inSight: () => SECOND - known >= 0 && SECOND + 20 - known <= 700 };
}
const CENTRED = SECOND + 10 - 350;
for (const [what, more] of [['', {}], [', on a Mac so slow that a frame takes 120 ms', { frame: 120 }], [', where the news takes 6 frames', { news: 6 }], [', so slow, and where it takes 3', { frame: 120, news: 3 }]])
  test(`Next match in the middle of Jump to latest, the browser further on than the page knows${what}: the match ends in sight`, async (t) => {
    const p = await jumped(t, { ahead: 600, ...more });
    p.next(); p.frames(60);
    assert.equal(p.b.says()[1], '2 of 2');
    assert.deepEqual([p.inSight(), p.at()], [true, CENTRED]);
    assert.deepEqual(p.told, [false, true], 'and the conversation is told that it was moved, so that it lets go of the end');
    const n = p.made.length; p.move(300); p.frames(60); assert.equal(p.made.length, n, 'and then it is left alone');
  });
test('… and still in sight where the jump was stopped: nothing moves', async (t) => {
  const p = await jumped(t, { ahead: 200 });
  p.next(); p.frames(60);
  assert.deepEqual([p.inSight(), p.at(), p.made, p.told], [true, 1200, [1000], [false]]);
});
test('a match behind the Find bar is not in sight: it is brought out from under it, and the first message can always be', async () => {
  const hooks = registerHooks({ resolve: (from, context, next) => (context.parentURL?.includes('/reveal.ts') ? next(asData('export const HEAD = 60, FOOT = 4, footOf = (_, view) => view.bottom, rowsOf = (row) => [row], standOn = () => {}'), context) : next(from, context)) });
  const { inSight } = await import(`${new URL('src/components/reveal.ts', app)}?${Math.random()}`); hooks.deregister();
  const css = (name) => readFileSync(new URL(`src/styles/${name}`, app), 'utf8'), bar = /^\.find-bar \{.*$/m.exec(css('convo.css'))[0], foot = [/top: (\d+)px/, /height: (\d+)px/].reduce((sum, x) => sum + +x.exec(bar)[1], 0);
  assert.equal(foot, 96);
  const log = { getBoundingClientRect: () => ({ top: 0, bottom: 720 }) }, at = (top) => inSight(log, { getBoundingClientRect: () => ({ top, bottom: top + 20 }) });
  for (let top = 0; top < foot; top++) assert.equal(at(top), false, `${top} down lies behind the bar, all of it or some`);
  assert.equal(at(foot + 4), true);
  // At its top the conversation has the time row (28, and 10 under it) over the first message, whose words begin 2 and 7 further down.
  const first = +/^\.transcript \{.*?padding: (\d+)px/m.exec(css('transcript.css'))[1] + 28 + 10 + 2 + 7;
  assert.equal(at(first), true, `the first words stand ${first} down there`);
});
for (const [ms, made] of [[1000, [1000, CENTRED]], [2000, [1000]]]) test(`… and an answer that is still being written keeps the conversation moving for ${ms} ms: ${made[1] ? 'then the match is brought into sight' : 'too late, nobody is moved any more'}`, async (t) => {
  const p = await jumped(t, { ahead: 600 });
  p.next(); p.frames(3); for (let n = 0; n < ms / 16; n++) { p.move(1); p.frames(1); } p.frames(60);
  assert.deepEqual(p.made, made);
});
for (const [what, taller, wider, made] of [
  ['a screen reader goes up meanwhile, with no key or wheel: it is left where it went', 0, 0, [1000]],
  ['the same, as an answer grows', 22, 0, [1000]],
  ['the browser itself goes up, as words above turn out shorter: the match ends in sight', -60, 0, [1000, CENTRED]],
  ['the same, as the column gets wider', 0, 320, [1000, CENTRED]],
]) test(`… and ${what}`, async (t) => {
  const p = await jumped(t, { ahead: 600 });
  p.next(); p.frames(3); p.move(-60); p.log.scrollHeight += taller; p.log.clientWidth += wider; p.frames(60);
  assert.deepEqual([p.at(), p.made], [made[1] ?? 1540, made]);
});
// The page reads the height in a frame of its own, and that lays it out: the browser moves the place up only after that frame.
for (const [what, shorter, wider, later, made] of [
  ['words above turn out shorter, and the place goes up a frame after the height is read: the match ends in sight', 60, 0, 1, [1000, CENTRED]],
  ['the same, as the column gets wider', 0, 320, 1, [1000, CENTRED]],
  ['words above turn out shorter, and a screen reader goes up some frames after: it is left where it went', 60, 0, 4, [1000]],
]) test(`… and ${what}`, async (t) => {
  const p = await jumped(t, { ahead: 600 });
  p.next(); p.frames(3); p.log.scrollHeight -= shorter; p.log.clientWidth += wider; p.frames(later); p.move(-60); p.frames(60);
  assert.deepEqual([p.at(), p.made], [made[1] ?? 1540, made]);
});
test('Next match twice in the middle of Jump to latest, the second time before the first match was looked for once more: the third match ends in sight', async (t) => {
  const p = await jumped(t, { ahead: 600, news: 6, third: true });
  p.next(); p.frames(2); p.b.enter(); p.frames(60);
  assert.deepEqual([p.b.says()[1], p.at(), p.told], ['3 of 3', THIRD + 10 - 350, [false, false, true]]);
  p.made.length = 0; p.b.enter(true); p.frames(60); assert.deepEqual(p.made, [], 'all stands still by then: the one before it is in sight, and nothing moves');
});
test('… and a person who scrolls meanwhile is left where they went', async (t) => {
  const p = await jumped(t, { ahead: 600 });
  p.next(); p.frames(3); p.by(900); p.frames(60);
  assert.deepEqual([p.at(), p.made], [2500, [1000]]);
});
test('… and Find closed meanwhile moves nothing', async (t) => {
  const p = await jumped(t, { ahead: 600 });
  p.next(); p.frames(1); p.b.close(); p.frames(60);
  assert.deepEqual(p.made, [1000]);
});
test('… and a jump that was at the end already keeps the end', async (t) => {
  const p = await jumped(t, { ahead: 600, atEnd: true });
  p.next(); p.frames(60);
  assert.deepEqual(p.made, [1000]);
});
test('the conversation tells Find that it stopped a jump, once, and not one that is at the end', async (t) => {
  page(t); let shown;
  const draw = await mount(t, 'Transcript', { onMatch: (fn) => ((shown = fn), () => {}) });
  const props = { bot: 'Ada', startedAt: null, bubbles: [], working: null, error: null, of: { botId: 'ada', hostId: 'h' } };
  const el = new El({ scrollTop: 0, scrollHeight: 5000, clientHeight: 700, dataset: {}, scrollTo({ top, behavior }) { if (behavior !== 'smooth') this.scrollTop = top; } });
  let v = draw(props);
  v('transcript').onPointerDown({ pointerType: 'mouse' }); v('transcript').onScroll({ currentTarget: el });
  v = draw(props); v('transcript').ref.current = el;
  const button = new El({ closest: () => ({ querySelector: () => null }) }), press = v('jump-latest');
  assert.equal(shown(false), false, 'no jump');
  press.onClick({ currentTarget: button });
  assert.deepEqual([shown(false), shown(false)], [true, false]);
  press.onClick({ currentTarget: button }); el.scrollTop = 4300;
  assert.equal(shown(false), false, 'there already');
});
