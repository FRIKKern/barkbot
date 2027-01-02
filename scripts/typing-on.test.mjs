// BarkBot loads itself again when its code changes. Who was writing in the message box as the page went writes on in the page that
// comes: with no click, in the same word, each letter once (app/src/chat/typing-on.ts, Composer.tsx). Who was elsewhere is left there.
// The real box and the document's own script, over a small stand-in for the page: its nodes, its caret, and letters that go where the
// caret is. No browser: that one's own focus and keys do the same is not shown here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {clock, pages} from './lib/home-page.mjs';

// ── The page's nodes ──
const caret = {node: null, at: 0};
class El extends EventTarget {
  childNodes = []; parentNode = null; attributes = []; isConnected = true; dataset = {};
  constructor(name) { super(); this.nodeName = this.tagName = name; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get children() { return this.childNodes.filter((n) => n instanceof El); }
  take(n) { const i = this.childNodes.indexOf(n); this.childNodes.splice(i, 1); n.parentNode = null; if (caret.node === n) Object.assign(caret, {node: this, at: i}); else if (caret.node === this && caret.at > i) caret.at--; }
  put(i, all) { for (const x of all) { const n = typeof x === 'string' ? new Words(x) : x; n.parentNode?.take(n); this.childNodes.splice(i, 0, n); n.parentNode = this; if (caret.node === this && caret.at > i) caret.at++; i++; } }
  append(...x) { this.put(this.childNodes.length, x); }
  prepend(...x) { this.put(0, x); }
  replaceChildren(...x) { for (const n of [...this.childNodes]) this.take(n); this.append(...x); }
  normalize() { for (const n of [...this.childNodes]) { const was = this.childNodes[this.childNodes.indexOf(n) - 1]; if (n instanceof Words && !n.data) this.take(n); else if (n instanceof Words && was instanceof Words) { was.data += n.data; this.take(n); } } }
  querySelectorAll(q) { const all = this.children.flatMap((c) => [c, ...c.querySelectorAll('*')]); return q === '*' ? all : all.filter((c) => c.nodeName === q.toUpperCase()); }
  closest() { return null; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  focus() { if (document.activeElement !== this) { document.activeElement = this; Object.assign(caret, {node: this, at: 0}); } }
  set innerText(t) { this.replaceChildren(...t.split('\n').flatMap((line, i) => [...(i ? [new El('BR')] : []), ...(line ? [line] : [])])); }
  get innerText() { return said(this).replace(/\n?\0*$/, (x) => x.replaceAll('\0', '')).replace(/\0+/g, (_, i, all) => (i && all[i - 1] !== '\n' ? '\n' : '')); }
}
class Words { parentNode = null; nodeName = '#text'; constructor(data) { this.data = data; } get length() { return this.data.length; } }
Object.assign(globalThis, {Text: Words, Element: El, HTMLElement: El});
const said = (n) => (n instanceof Words ? n.data : n.nodeName === 'BR' ? '\n' : n.nodeName === 'DIV' && n.parentNode ? `\0${n.childNodes.map(said).join('')}\0` : n.childNodes.map(said).join(''));
/** The letter goes where the caret is, as a browser puts it. */
function letter(x, root) {
  let {node, at} = caret;
  if (!(node instanceof Words)) {
    const last = node.childNodes[at - 1];
    if (last?.nodeName === 'DIV') { node = last; at = last.childNodes.length; }
    if (node.childNodes[at - 1] instanceof Words) { node = node.childNodes[at - 1]; at = node.length; }
    else { const w = new Words(''); node.put(at, [w]); node = w; at = 0; }
  }
  assert.ok(root.contains(node), 'the caret is in the box');
  node.data = node.data.slice(0, at) + x + node.data.slice(at);
  Object.assign(caret, {node, at: at + x.length});
}
/** What stands before the caret. */
const before = (n) => {
  let out = '', done = false;
  const walk = (x) => { if (done) return; if (x === caret.node && x instanceof Words) { out += x.data.slice(0, caret.at); done = true; } else if (x instanceof Words) out += x.data; else if (x.nodeName === 'BR') out += '\n'; else for (let i = 0; i <= x.childNodes.length; i++) { if (x === caret.node && caret.at === i) done = true; if (done || i === x.childNodes.length) return; walk(x.childNodes[i]); } };
  walk(n); return out;
};

/** One tab: `open` a page of it, `go` leaves that. What the tab keeps goes from page to page. */
let turn = 0;
async function browser(t) {
  const of = {}, sent = [];
  const names = ['earlyOf', 'given', 'justOf', 'leaves', 'leftIn', 'used'];
  const p = await pages(t, {newId: () => `n${++turn}`, sentList: () => ['sent before'], addSent() {}, idsOf: (a, b) => [...a, ...b].map((x) => x.id).join(), finding: () => !!at.find, toFind: () => !!at.find, ...Object.fromEntries(names.map((n) => [n, (...x) => of.on[n](...x)]))});
  const store = {getItem: (k) => b.kept.get(k) ?? null, setItem: (k, v) => { if (at.full) throw new Error('QuotaExceededError'); b.kept.set(k, v); }, removeItem: (k) => void b.kept.delete(k)};
  const at = {...AT};
  document.createElement = (n) => new El(n.toUpperCase());
  document.body = new El('BODY');
  document.hasFocus = () => at.front;
  document.createRange = () => ({selectNodeContents() {}, collapse() {}});
  /** Every page has a window of its own: what the one before it listened to is over. `load`: how the browser says it was opened. */
  const newWindow = (load) => {
    const {localStorage} = window;
    globalThis.window = Object.assign(new EventTarget(), {localStorage, getSelection, matchMedia: () => ({matches: at.coarse}), performance: {getEntriesByType: () => [{type: load}]}});
    Object.defineProperty(window, 'sessionStorage', {get: () => { if (at.blocked) throw new Error('SecurityError'); return store; }});
  };
  const getSelection = () => ({get isCollapsed() { return !at.selected; }, selectAllChildren(n) { Object.assign(caret, {node: n, at: 0}); }, collapseToEnd() { caret.at = caret.node.childNodes.length; }, collapse(node, i) { Object.assign(caret, {node, at: i}); }});
  let editor, v, box;
  document.querySelector = (q) => (q.endsWith('.prompt') ? editor : q.startsWith('[role=dialog]') && at.menu ? {} : null);
  const {effectsAgain, reset} = await import('react');
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  const draw = async (more) => { for (let i = 0; i < 3; i++) { v = box.draw(more); more = undefined; await p.soon(); } };
  const press = (key) => { const e = Object.assign(new Event('keydown', {cancelable: true}), {key}); Object.defineProperty(e, 'target', {value: document.activeElement}); window.dispatchEvent(e); };
  const live = () => !!box;
  const b = {
    at, kept: new Map(), sent, prompt, draw, press, get editor() { return editor; },
    get on() { return document.activeElement === editor ? 'the box' : document.activeElement === document.body ? 'the page' : 'elsewhere'; },
    get text() { return editor.innerText; }, get before() { return before(editor); },
    /** The document is there: the server's box, and the script right after it. The page is not live. */
    comes: async ({bot = 'ada', script = true, load = 'reload'} = {}) => {
      box = null; b.bot = bot; newWindow(load);
      editor = new El('DIV'); editor.dataset.bot = bot; document.activeElement = document.body; Object.assign(caret, {node: null, at: 0});
      of.on = await import(`../app/src/chat/typing-on.ts?${++turn}`);
      if (script) b.script();
    },
    script: () => new Function('window', `with (window) {${of.on.TYPING_SCRIPT}}`)(window),
    /** The live page shows another bot: a box that the server did not draw. */
    picks: async (bot, shows = b.livesKept) => { b.bot = bot; editor = new El('DIV'); editor.barkbotTaken = true; await shows(); },
    /** It is live, and its kept draft is not read yet. */
    lives: async (more, anew = editor) => {
      reset(); box = await p.mount('components/Composer.tsx');
      v = box.draw({placeholder: '', historyKey: b.bot, onSend: async (text) => (sent.push(text), null), ...more});
      prompt().ref.current = editor = anew; effectsAgain(); await draw();
    },
    /** It is live, and drafts are read and kept by the real store of them (draft-kept.ts), as routes/index.tsx has it. */
    livesKept: async () => {
      const {bot} = b, d = await import(`../app/src/chat/draft-kept.ts?page=${++turn}`), lines = {maybe: '', beside: (l) => l};
      const read = d.load(bot, `s-${bot}`, undefined, lines, () => true); // asked for as the page is up, before the box tells what it holds
      await b.lives({onHolds: (x) => void d.hold(bot, x, lines), onRestored: () => d.drawn(bot)});
      const found = await read;
      await draw({looked: true, ...(found && {restored: {...found, draft: found.text}})});
      d.placed(bot, lines); await p.soon();
    },
    /** `pieces` as draft-kept.ts gives them for one draft: with its time. */
    reads: (draft, {looked, ...more} = {}) => draw({...(looked && {looked}), restored: {id: 'd', draft, pieces: [{at: 5, text: draft, items: []}], ...more}}),
    type: async (text) => { for (const x of text) { if (live()) press(x); if (b.on === 'the box') { letter(x, editor); editor.dispatchEvent(new Event('input')); if (live()) prompt().onInput({currentTarget: editor, nativeEvent: {}}); } } if (live()) await draw(); },
    empties: async () => { editor.replaceChildren(new El('BR')); editor.dispatchEvent(new Event('input')); if (live()) { prompt().onInput({currentTarget: editor, nativeEvent: {}}); await draw(); } },
    enter: async () => { prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: editor}); await draw(); },
    /** Enter while the page is not live, as a browser takes it. */
    enterEarly: (more = {}) => { const goes = editor.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {key: 'Enter', ...more})); if (goes && !more.metaKey && !more.isComposing) { b.cuts(); letter('\n', editor); editor.dispatchEvent(new Event('input')); } },
    /** As a browser does with a selection (`at.selected`, words of one text node). */
    cuts: () => {
      if (!at.selected) return;
      const find = (n) => (n instanceof Words ? (n.data.includes(at.selected) ? n : null) : n.childNodes.map(find).find(Boolean)), n = find(editor), i = n.data.indexOf(at.selected);
      n.data = n.data.slice(0, i) + n.data.slice(i + at.selected.length); Object.assign(caret, {node: n, at: i}); at.selected = false;
    },
    /** The quiet line over the box, as it is drawn. */
    get quiet() { return v.all.find((x) => x.props?.className === 'composer-quiet').props.children ?? null; },
    /** The pictures and files that wait in the box, as it draws them, and what a press on Remove or Undo does. */
    get waits() { const {pictures = [], files = []} = v.part('Attachments') ?? {}; return [...pictures, ...files].map((x) => x.name); },
    adds: async (...files) => { v.all.find((x) => x.props?.type === 'file').props.onChange({target: {files}}); await draw(); },
    takesOut: async () => { const a = v.part('Attachments'), file = a.files[0]; a.onRemoveFile(0); a.onUndoable({file, at: 0}); await draw(); },
    putsBack: async () => { v.all.find((x) => x.type === 'button' && x.props.children === 'Undo').props.onClick(); await draw(); },
    /** The page goes, and its browser says it so. */
    go: (says = ['beforeunload', 'pagehide']) => { for (const x of says) window.dispatchEvent(new Event(x, {cancelable: true})); },
    front: async (yes) => { at.front = yes; window.dispatchEvent(new Event(yes ? 'focus' : 'blur')); await draw(); },
  };
  newWindow();
  return b;
}
const AT = {front: true, coarse: false, find: false, menu: false, selected: false, full: false, blocked: false};
const tabOf = new WeakMap();
/** A page in which `words` were typed (none: the box is clicked), and that goes. */
async function wrote(t, words, last) {
  const b = tabOf.get(t) ?? await browser(t); // one for each test: used again, it is as new
  tabOf.set(t, b); b.kept.clear(); b.sent.length = 0; Object.assign(b.at, AT);
  await b.comes(); await b.lives(); b.editor.focus();
  await b.type(words);
  await last?.(b);
  b.go();
  return b;
}

for (const [what, script] of [['the document\'s script', true], ['the live page', false]]) {
  test(`the box is empty and had the focus: it has it again (${what})`, async (t) => {
    const b = await wrote(t, '');
    await b.comes({script}); assert.equal(b.on, script ? 'the box' : 'the page');
    await b.lives(); assert.equal(b.on, 'the box'); assert.equal(b.prompt()['data-bot'], 'ada', 'the box says whose it is, for the script');
    await b.type('hi'); assert.equal(b.text, 'hi');
  });
  test(`a kept draft: the caret is at its end, and what is typed goes on in the same word (${what})`, async (t) => {
    const b = await wrote(t, 'hello wor');
    await b.comes({script}); await b.lives(); await b.reads('hello wor');
    assert.deepEqual([b.on, b.text, b.before], ['the box', 'hello wor', 'hello wor']);
    await b.type('ld'); assert.equal(b.text, 'hello world');
  });
}
test('letters typed before the page is live, before the draft is read and after: one line, in order, each once', async (t) => {
  const b = await wrote(t, 'hel');
  await b.comes(); await b.type('lo '); await b.lives(); await b.type('wor'); assert.equal(b.text, 'lo wor');
  await b.reads('hel'); assert.deepEqual([b.text, b.before], ['hello wor', 'hello wor']);
  await b.type('ld'); assert.equal(b.text, 'hello world');
  await b.enter(); assert.deepEqual(b.sent, ['hello world']);
});
test('two lines typed before the page is live: the first goes on in the draft\'s last word', async (t) => {
  for (const inside of [false, true]) { // a browser puts the first line in the box itself, or in a line of its own
    const b = await wrote(t, 'hel'), line = (x) => { const d = new El('DIV'); d.append(x); return d; };
    await b.comes(); b.editor.append(inside ? line('lo') : 'lo', line('two')); await b.lives(); await b.reads('hel');
    assert.equal(b.text, 'hello\ntwo');
  }
});
test('the space after the last word, which a kept draft is without, is there again', async (t) => {
  for (const early of [false, true]) {
    const b = await wrote(t, 'hello\u00a0');
    await b.comes(); if (early) await b.type('wo'); await b.lives(); await b.reads('hello');
    await b.type(early ? 'rld' : 'world'); assert.equal(b.text.replace('\u00a0', ' '), 'hello world', early ? 'typed early' : 'typed after');
  }
});
test('a space typed while the page loads is not lost', async (t) => {
  for (const when of ['before it is live', 'before the draft is read']) {
    const b = await wrote(t, 'hello');
    await b.comes(); if (when === 'before it is live') await b.type('\u00a0'); await b.lives(); if (when !== 'before it is live') await b.type('\u00a0');
    await b.reads('hello'); assert.equal(b.before, 'hello\u00a0', when); await b.type('you'); assert.equal(b.text, 'hello\u00a0you', when);
  }
});
test('an empty last line: what is typed goes on there', async (t) => {
  const b = await wrote(t, 'one', (b) => b.editor.append(new El('BR'), new El('BR')));
  await b.comes(); await b.lives(); await b.reads('one'); await b.type('two');
  assert.equal(b.text.trim(), 'one\ntwo');
});
test('a stray line break left in the box as the draft comes: the caret is after the draft', async (t) => {
  const b = await wrote(t, 'hello');
  await b.comes(); b.editor.append(new El('BR')); await b.lives(); await b.reads('hello'); assert.equal(b.before, 'hello');
  await b.type('!'); assert.equal(b.text.trim(), 'hello!');
});
test('an Enter before the draft is read sends nothing; after it, all of it; and if no draft ever comes, Enter works after two seconds', async (t) => {
  const pass = clock(t, 1_800_000_000_000), b = await wrote(t, 'hel');
  await b.comes(); await b.type('lo'); await b.lives(); await b.enter(); assert.deepEqual([b.sent, b.text], [[], 'lo']);
  await b.reads('hel'); await b.enter(); assert.deepEqual(b.sent, ['hello']);
  await b.type('again'); b.go();
  await b.comes(); await b.type('new'); await b.lives(); await b.enter(); assert.equal(b.sent.length, 1);
  pass(2000); await b.enter(); assert.deepEqual(b.sent, ['hello', 'new']);
  await b.type('third'); b.go();
  await b.comes(); await b.type('next'); await b.lives(); await b.draw({looked: true}); await b.enter(); assert.deepEqual(b.sent, ['hello', 'new', 'next'], 'looked for, and there was none');
});
test('a message that may have gone keeps its id if a space, or the line break an Enter left, stands in the box as it comes back: sent again, Barkpark knows it', async (t) => {
  for (const [stray, id] of [['space', true], ['break', true], ['nothing', true], ['letters', false]]) {
    const ids = [], b = await wrote(t, 'hello');
    await b.comes(); await b.lives({onSend: async (text, p, f, at) => (ids.push([text.trim(), at.id === 'd']), null)});
    if (stray === 'space') await b.type('\u00a0'); else if (stray === 'break') b.editor.append(new El('BR')); else if (stray === 'letters') await b.type('!');
    await b.reads('hello', {line: 'It may have been sent.'}); await b.enter();
    assert.deepEqual(ids, [[stray === 'letters' ? 'hello!' : 'hello', id]], stray);
  }
});
test('Up before the draft is read brings back no sent message', async (t) => {
  const b = await wrote(t, 'hel');
  await b.comes(); await b.lives(); b.prompt().onKeyDown({key: 'ArrowUp', nativeEvent: {}, preventDefault() {}, currentTarget: b.editor}); assert.equal(b.text, '');
});
test('another draft than the one that was being written, or several: a line each, as before', async (t) => {
  for (const [draft, more] of [['from another tab', {}], ['hel', {pieces: [{at: 1, text: 'h', items: []}, {at: 2, text: 'el', items: []}]}]]) {
    const b = await wrote(t, 'hel');
    await b.comes(); await b.type('lo'); await b.lives(); await b.reads(draft, more);
    assert.equal(b.text, more.pieces ? 'h\nel\nlo' : `${draft}\nlo`);
  }
});
test('the focus was elsewhere as the page went, or another bot is opened: nothing is taken, and early letters stay a line of their own', async (t) => {
  const b = await wrote(t, 'hel', () => { document.activeElement = new El('BUTTON'); });
  assert.equal(b.kept.size, 0);
  await b.comes(); assert.equal(b.on, 'the page'); await b.lives(); assert.equal(b.on, 'the page');
  b.editor.focus(); await b.type('lo'); await b.reads('hel'); assert.equal(b.text, 'hel\nlo');
  const c = await wrote(t, '');
  await c.comes({bot: 'bea'}); assert.equal(c.on, 'the page'); await c.lives(); assert.equal(c.on, 'the page');
  document.activeElement = document.body; c.bot = 'ada'; await c.lives(); assert.equal(c.on, 'the page', 'and the first bot again');
});
for (const script of [true, false]) for (const [what, set, on] of [
  ['another field', () => { document.activeElement = new El('INPUT'); }, 'elsewhere'],
  ['a selection', (at) => { at.selected = true; }, 'the page'],
  ['a touch screen', (at) => { at.coarse = true; }, 'the page'],
  ['a window behind', (at) => { at.front = false; }, 'the page'],
  ...(script ? [] : [['an open menu or dialog', (at) => { at.menu = true; }, 'the page'], ['Find', (at) => { at.find = true; }, 'the page']]),
]) test(`${what}: the focus stays there (${script ? 'the document\'s script' : 'the live page'})`, async (t) => {
  const b = await wrote(t, '');
  await b.comes({script: false}); set(b.at);
  if (script) b.script(); else await b.lives();
  assert.equal(b.on, on);
});
test('who leaves the box before the page is live is not brought back', async (t) => {
  const b = await wrote(t, '');
  await b.comes(); document.activeElement = document.body; await b.lives(); assert.equal(b.on, 'the page');
});
test('loaded again in a window behind: the box has the focus as the window comes to the front, the caret after the draft, also after two loads', async (t) => {
  const b = await wrote(t, 'hel');
  b.at.front = false;
  for (let i = 0; i < 2; i++) { await b.comes(); await b.lives(); await b.reads('hel'); assert.equal(b.on, 'the page'); if (!i) b.go(); }
  await b.front(true); assert.deepEqual([b.on, b.before], ['the box', 'hel']);
  await b.type('lo'); assert.equal(b.text, 'hello');
});
test('… but not if a menu is open then, or something was done on the page meanwhile', async (t) => {
  for (const what of ['menu', 'wheel']) {
    const b = await wrote(t, '');
    b.at.front = false; await b.comes(); await b.lives();
    if (what === 'menu') b.at.menu = true; else window.dispatchEvent(new Event('wheel'));
    await b.front(true); assert.equal(b.on, 'the page', what);
  }
});
test('loaded once more before the page is live, or before its draft is read: what was left holds still', async (t) => {
  for (const live of [false, true]) {
    const b = await wrote(t, 'hel');
    await b.comes(); if (live) { await b.lives(); b.go(); }
    await b.comes(); assert.equal(b.on, 'the box'); await b.type('l'); await b.lives(); await b.reads('hel'); await b.type('o'); assert.equal(b.text, 'hello');
  }
});
test('what is kept is of this tab, holds no words, and is gone when it is used', async (t) => {
  const pass = clock(t, 1_800_000_000_000), b = await wrote(t, 'a secret thought');
  assert.equal(b.kept.size, 1); assert.doesNotMatch([...b.kept.values()].join(), /secret|thought/);
  await b.comes(); await b.lives(); await b.reads('a secret thought'); pass(2000); assert.equal(b.kept.size, 0);
});
test('the page tells the box when what was kept is looked for, found or not', () => {
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(page, /\.then\(\(found\) => \{[^]*?setStored\(asStart\(found\)\)\n      \}\n      setLooked\(true\)/); assert.match(page, /<Composer [^\n]*looked=\{looked\}/);
});
test('the document runs the script right after the page, before the app\'s own', () => {
  assert.match(readFileSync(new URL('../app/src/routes/__root.tsx', import.meta.url), 'utf8'), /\{children\}\s*<script dangerouslySetInnerHTML=\{\{__html: TYPING_SCRIPT\}\} \/>\s*<Scripts \/>/);
});

// ── What is written before the page is live, and the page goes before it is live too ──
/** A new tab, with no draft kept, on a bot's page that is not live. `words` are typed in its box. */
async function early(t, words) {
  const b = await browser(t);
  await b.comes({load: 'navigate'}); b.editor.focus(); await b.type(words);
  return b;
}
const SAYS = ['beforeunload', 'pagehide'];
for (const [what, says, load] of [
  ['loaded again', SAYS, 'reload'],
  ['left with Back and come to again', SAYS, 'back_forward'],
  ['left with Back and come to again by a link', SAYS, 'navigate'],
  // A browser may say pagehide only of a page that had loaded, and an iPhone knows no beforeunload.
  ['left with Back and come to again, in a browser that says no pagehide of it', ['beforeunload'], 'back_forward'],
  ['loaded again, in a browser that says nothing of it', [], 'reload'],
]) test(`words written before the page is live, and it is ${what}: they stand there once, for as long as they are not sent`, async (t) => {
  const b = await early(t, 'hello');
  for (let i = 0; i < 3; i++) { b.go(says); await b.comes({load}); assert.equal(b.text, 'hello', `load ${i + 1}`); }
  await b.livesKept(); assert.equal(b.text, 'hello', 'the page is live');
  for (let i = 0; i < 2; i++) { b.go(); await b.comes({load}); await b.livesKept(); assert.equal(b.text, 'hello', 'its own draft now'); }
  assert.deepEqual(b.sent, [], 'nothing goes by itself');
  await b.enter(); assert.deepEqual(b.sent, ['hello']); b.go(); await b.comes({load}); await b.livesKept(); assert.equal(b.text, '', 'sent');
});
test('… written on in each page: one line, in order, and the caret after it', async (t) => {
  const b = await wrote(t, 'hel');
  await b.comes(); await b.type('lo'); b.go();
  await b.comes(); assert.deepEqual([b.on, b.text, b.before], ['the box', 'lo', 'lo']); await b.type('\u00a0wor'); b.go();
  await b.comes(); await b.type('ld'); await b.lives(); await b.reads('hel');
  assert.deepEqual([b.text, b.before], ['hello\u00a0world', 'hello\u00a0world'], 'after the draft that was being written, in its last word');
  const c = await browser(t);
  await c.comes(); await c.livesKept(); c.editor.focus(); await c.type('from before'); document.activeElement = document.body; c.go();
  await c.comes(); c.editor.focus(); await c.type('new'); c.go(); await c.comes(); await c.livesKept();
  assert.equal(c.text, 'from before\nnew', 'after a draft that was not, on a line of its own');
});
test('… and another bot is opened first: they wait for their own, on a page of its own or picked on the live one', async (t) => {
  for (const picked of [false, true]) {
    const b = await early(t, 'for Ada'); b.go();
    await b.comes({bot: 'bea', load: 'back_forward'}); await b.livesKept();
    if (picked) await b.picks('ada'); else { b.go(); await b.comes({load: 'back_forward'}); await b.livesKept(); }
    assert.equal(b.text, 'for Ada'); b.go(); await b.comes(); await b.livesKept(); assert.equal(b.text, 'for Ada', 'once');
  }
});
test('… and its bot is picked on a page that has a draft of it: they come after that', async (t) => {
  const b = await early(t, 'for Ada'); b.go();
  await b.comes({bot: 'bea', load: 'back_forward'}); await b.lives();
  await b.picks('ada', () => b.lives({start: {id: 'd', draft: 'from before'}})); assert.equal(b.text, 'from before\nfor Ada');
});
test('… control: another bot\'s box stays empty, before its page is live and after', async (t) => {
  const b = await early(t, 'for Ada'); b.go();
  for (const load of ['back_forward', 'reload']) { await b.comes({bot: 'bea', load}); assert.equal(b.text, ''); await b.livesKept(); assert.equal(b.text, ''); b.go(); }
  await b.comes({bot: 'cyd', load: 'navigate'}); await b.livesKept(); await b.picks('bea'); assert.equal(b.text, '');
});
test('… control: after they were sent, or taken out of the box again, nothing comes back', async (t) => {
  for (const over of ['sent', 'taken out', 'taken out before the page was live']) {
    const b = await early(t, 'hello');
    if (!over.endsWith('live')) await b.livesKept();
    await (over === 'sent' ? b.enter() : b.empties());
    for (let i = 0; i < 2; i++) { b.go(); await b.comes(); assert.equal(b.text, '', over); await b.livesKept(); assert.equal(b.text, '', over); }
    assert.deepEqual(b.sent, over === 'sent' ? ['hello'] : []);
  }
});
test('… control: another tab has none of them, nor has one made from this tab while they stand here', async (t) => {
  for (const loads of [0, 1]) {
    const b = await early(t, 'hello');
    if (loads) { b.go(); await b.comes(); }
    const its = b.kept;
    for (const kept of [[], its]) for (const load of ['navigate', 'back_forward']) {
      b.kept = new Map(kept); await b.comes({load}); assert.equal(b.text, ''); b.go(); await b.comes(); await b.livesKept(); assert.equal(b.text, '');
      b.kept = new Map(kept); await b.comes({bot: 'bea', load}); await b.livesKept(); await b.picks('ada'); assert.equal(b.text, '', 'picked there');
    }
  }
});
test('… an Enter made a line, and what was copied from a page had its looks: lines and plain words come back, and nothing is sent', async (t) => {
  const b = await early(t, 'one'), bold = new El('B'), line = new El('DIV');
  bold.append('<i>two</i>'); line.append(bold); b.editor.append(line); b.editor.dispatchEvent(new Event('input')); b.go();
  for (let i = 0; i < 2; i++) { await b.comes(); assert.equal(b.text, 'one\n<i>two</i>'); assert.deepEqual(b.editor.childNodes.map((n) => n.nodeName), ['#text', 'BR', '#text']); b.go(); }
  await b.comes(); await b.livesKept(); assert.equal(b.text, 'one\n<i>two</i>'); assert.deepEqual(b.sent, []);
});
test('… storage that is blocked: no error, and what is typed is taken over as before', async (t) => {
  const b = await browser(t); b.at.blocked = true;
  for (let i = 0; i < 2; i++) { await b.comes(); assert.equal(b.text, ''); b.editor.focus(); await b.type('hello'); b.go(); }
  await b.livesKept(); assert.equal(b.text, 'hello');
});
test('… storage that is full: no error, and the words it has stay there', async (t) => {
  const b = await early(t, 'hel'); b.go(); b.at.full = true;
  for (let i = 0; i < 2; i++) { await b.comes({load: 'back_forward'}); assert.equal(b.text, 'hel'); b.editor.focus(); await b.type('lo'); b.go(); }
  await b.comes(); await b.livesKept(); assert.equal(b.text, 'hel');
});
test('… storage that holds something else in their place: no error, all other things stay, and what is typed then comes back', async (t) => {
  for (const rubbish of ['{', 'null', '7', '{"text":{},"went":true}']) {
    const b = await early(t, 'hel'), [key] = b.kept.keys(); b.go(); b.kept.set(key, rubbish).set('other', rubbish);
    await b.comes(); assert.equal(b.text, '', rubbish); b.editor.focus(); await b.type('hello'); b.go(); await b.comes(); assert.equal(b.text, 'hello', rubbish);
    await b.livesKept(); assert.equal(b.text, 'hello'); assert.equal(b.kept.get('other'), rubbish);
  }
});
test('… letters being composed are left as they are, also ones begun before the script runs: what comes back stands before them', async (t) => {
  const b = await early(t, 'に'), node = b.editor.firstChild;
  node.data = '日'; b.editor.dispatchEvent(new Event('input')); assert.deepEqual([b.editor.childNodes, caret.node], [[node], node]);
  b.go(); await b.comes({script: false}); b.editor.focus(); letter('本', b.editor); const its = caret.node;
  b.script(); assert.equal(b.text, '日本'); assert.ok(caret.node === its && b.editor.lastChild === its && its.data === '本');
});
test('… the page said that it goes, and stayed: they are taken over once', async (t) => {
  const b = await early(t, 'hello');
  b.go(['beforeunload']); await b.type('!'); await b.livesKept(); assert.equal(b.text, 'hello!');
});
test('… Back turned the address to another bot before the page was live, and it goes live as that one: its box is empty, and they wait for their own', async (t) => {
  const b = await early(t, 'for Ada'), old = b.editor;
  b.go(['popstate']); b.bot = 'bea'; await b.lives({}, new El('DIV')); old.isConnected = false; assert.equal(b.text, '');
  await b.picks('ada'); assert.equal(b.text, 'for Ada');
});
test('… drawn anew in another box as it goes live: the box that went keeps nothing more', async (t) => {
  const b = await early(t, 'hello'), old = b.editor, fresh = new El('DIV');
  await b.lives({onSend: () => {}}, fresh); assert.equal(fresh.innerText, 'hello');
  old.append('hello'); old.isConnected = false; b.go(); assert.doesNotMatch([...b.kept.values()].join(), /hello/);
});

// ── Enter before the box can send ──
const NOT_SENT = 'This message was not sent: it is still here.';
const NOT_TO_SEND = [['Shift+Enter', {shiftKey: true}], ['an Enter that ends a composed word', {isComposing: true}], ['an Enter held since before', {repeat: true}], ['a plain Enter when Command+Enter sends', {}, {sendWithCmd: true}]];
/** Enter as the live box gets it. */
const press = async (b, {isComposing, ...more} = {}) => { b.prompt().onKeyDown({key: 'Enter', nativeEvent: {isComposing}, preventDefault() {}, currentTarget: b.editor, ...more}); await b.draw(); };

for (const [what, anew] of [['the server\'s box', false], ['a box drawn anew', true]]) test(`Enter before the page is live: ${what} says that the message was not sent, and has every word and line of it`, async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await early(t, 'hello'); b.enterEarly(); await b.type('you');
  await b.lives({}, anew ? new El('DIV') : undefined);
  assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'hello\nyou', []]);
  if (anew) return;
  await b.type('!'); assert.equal(b.quiet, null, 'it goes as they write on');
  await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, ['hello\nyou!']]);
});
test('… it is gone when the box is emptied', async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await early(t, 'hello'); b.enterEarly(); await b.lives(); assert.equal(b.quiet, NOT_SENT);
  await b.empties(); assert.equal(b.quiet, null);
});
test('… also Command+Enter when that sends, whatever Enter was pressed after it', async (t) => {
  clock(t, 1_800_000_000_000);
  for (const after of [false, true]) {
    const b = await early(t, 'hello'); b.enterEarly({metaKey: true}); if (after) b.enterEarly();
    await b.lives({sendWithCmd: true}); assert.equal(b.quiet, NOT_SENT, after ? 'then a line' : 'alone');
  }
});
test('… and who left the box before the page is live is left where they are', async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await early(t, 'hello'); b.enterEarly(); document.activeElement = document.body;
  await b.lives(); assert.deepEqual([b.quiet, b.on], [NOT_SENT, 'the page']);
});
for (const [what, key, more] of NOT_TO_SEND) test(`… control: ${what} says nothing`, async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await early(t, 'hello'); b.enterEarly(key); await b.lives(more); assert.deepEqual([b.quiet, b.text.trim()], [null, 'hello']);
});
test('… control: an Enter in the empty box, one whose words were taken out again, also with others written since, and no Enter say nothing', async (t) => {
  clock(t, 1_800_000_000_000);
  for (const what of ['empty', 'taken out', 'others since', 'none']) {
    const b = await early(t, what === 'empty' ? '' : 'hello');
    if (what !== 'none') b.enterEarly();
    if (what === 'empty') await b.type('hello'); else if (what !== 'none') await b.empties();
    if (what === 'others since') { Object.assign(caret, {node: b.editor, at: 0}); b.editor.replaceChildren(); await b.type('bye'); }
    await b.lives(); assert.equal(b.quiet, null, what);
  }
});
for (const [what, selected] of [['a word', 'one'], ['all of it', 'one two']]) test(`Enter with ${what} selected before the page is live: the box holds the same, and says that the message was not sent`, async (t) => {
  clock(t, 1_800_000_000_000);
  for (const keys of [[{}], [{}, {repeat: true}], [{metaKey: true}]]) {
    const b = await early(t, 'one two'); b.at.selected = selected;
    for (const key of keys) b.enterEarly(key);
    assert.equal(b.text, 'one two');
    await b.lives(); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'one two', []], JSON.stringify(keys));
  }
});
test('… control: Shift+Enter makes a line there, and a plain Enter when Command+Enter sends says nothing', async (t) => {
  clock(t, 1_800_000_000_000);
  let b = await early(t, 'one two'); b.at.selected = ' '; b.enterEarly({shiftKey: true});
  await b.lives(); assert.deepEqual([b.quiet, b.text], [null, 'one\ntwo']);
  b = await early(t, 'one two'); b.at.selected = 'one'; b.enterEarly();
  await b.lives({sendWithCmd: true}); assert.deepEqual([b.quiet, b.text], [null, 'one two']);
});
for (const lines of [1, 3]) test(`words with looks of their own and ${lines} empty line${lines > 1 ? 's' : ''} after them: plain words, the same lines, and what is typed goes on in the last`, async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await early(t, ''), bold = new El('B'); bold.append('word');
  b.editor.replaceChildren(bold, ...Array.from({length: lines + 1}, () => new El('BR'))); // the last one holds its line open
  Object.assign(caret, {node: b.editor, at: lines + 1}); b.editor.dispatchEvent(new Event('input'));
  const was = b.text; assert.equal(was, `word${'\n'.repeat(lines + 1)}`);
  await b.lives(); assert.deepEqual([b.text, b.editor.querySelectorAll('b').length], [was, 0]);
  await b.type('more'); assert.equal(b.text.replace(/\n$/, ''), `word${'\n'.repeat(lines)}more`);
  await b.enter(); assert.deepEqual(b.sent, [`word${'\n'.repeat(lines)}more`]);
});

/** The page is loaded again as `hel` was written in its box, and is live before that draft is read. `typed` came since. */
async function awaiting(t, typed, more) {
  const b = await wrote(t, 'hel');
  await b.comes(); await b.type(typed); await b.lives(more);
  return b;
}
test('Enter before the kept draft is read: the box says at once that the message was not sent, and still when all of it is there', async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await awaiting(t, 'lo'); assert.equal(b.quiet, null);
  await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'lo', []]);
  await b.reads('hel'); assert.deepEqual([b.quiet, b.text, b.sent, b.on], [NOT_SENT, 'hello', [], 'the box']);
  await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, ['hello']]);
});
test('… and if no draft ever comes, it stands there till the next Enter, which sends', async (t) => {
  const pass = clock(t, 1_800_000_000_000), b = await awaiting(t, 'new');
  await b.enter(); pass(2000); await b.draw(); assert.deepEqual([b.quiet, b.sent], [NOT_SENT, []]);
  await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, ['new']]);
});
const READING = `${NOT_SENT} Your earlier draft is still being read.`;
for (const [what, opens, whole] of [
  ['loaded again', (t) => awaiting(t, 'lo', {looked: false}), 'hello'],
  ['opened in a new tab', async (t) => { const b = await early(t, 'lo'); await b.lives({looked: false}); return b; }, 'hel\nlo'],
]) test(`the kept draft comes late, on a page ${what}: the line says so at Enter, and then all of it goes as one`, async (t) => {
  const pass = clock(t, 1_800_000_000_000), b = await opens(t);
  await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'lo', []], 'at once');
  pass(3000); await b.draw(); await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [READING, 'lo', []], 'after three seconds');
  await b.reads('hel', {looked: true}); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, whole, []], 'it is read');
  await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, [whole]]);
});
/** A bot is picked, `lo` is written as it opens, and Enter pressed there (WaitBox.tsx). Then its page is here. */
async function opening(t, more) {
  const b = await early(t, 'lo'); b.kept.clear();
  b.editor.barkbotWait = {focused: false, caret: null, enter: true, composing: false};
  await b.lives(more, new El('DIV'));
  return b;
}
test('Enter as the bot opens, and the kept draft comes late: no line says that it can go before it can', async (t) => {
  const pass = clock(t, 1_800_000_000_000), b = await opening(t, {looked: false});
  assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'lo', []], 'as it is here');
  await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'lo', []], 'at the next Enter');
  pass(3000); await b.draw(); await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [READING, 'lo', []], 'after three seconds');
  await b.reads('hel', {looked: true}); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'hel\nlo', []], 'it is read');
  await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, ['hel\nlo']]);
});
test('… also when an answer that held it ends first', async (t) => {
  let why = 'Still answering.';
  const pass = clock(t, 1_800_000_000_000), b = await opening(t, {looked: false, stays: () => why}); assert.equal(b.quiet, why);
  why = null; pass(1000); await b.draw(); assert.equal(b.quiet, NOT_SENT);
  await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [NOT_SENT, 'lo', []]);
  await b.reads('hel', {looked: true}); assert.deepEqual([b.quiet, b.text], [NOT_SENT, 'hel\nlo']);
});
test('… control: with nothing left to read the line says that it can go, and the next Enter sends', async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await opening(t, {looked: true}); assert.deepEqual([b.quiet, b.text, b.sent], ['You can send this now.', 'lo', []]);
  await b.enter(); assert.deepEqual(b.sent, ['lo']);
});
test('… it is read late, and there was none: the next Enter sends', async (t) => {
  const pass = clock(t, 1_800_000_000_000), b = await early(t, 'new'); await b.lives({looked: false});
  pass(3000); await b.draw(); await b.enter(); assert.deepEqual([b.quiet, b.text, b.sent], [READING, 'new', []]);
  await b.type('er'); assert.equal(b.quiet, null, 'it goes as they write on');
  await b.draw({looked: true}); await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, ['newer']]);
});
for (const [what, key, more] of NOT_TO_SEND) test(`… control: ${what} says nothing before the draft is read`, async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await awaiting(t, 'lo', more); await press(b, key); assert.deepEqual([b.quiet, b.text, b.sent], [null, 'lo', []]);
});
test('… control: an Enter in the empty box says nothing before the draft is read', async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await awaiting(t, ''); await b.enter(); assert.deepEqual([b.quiet, b.sent], [null, []]);
});
test('… control: a line that stands there already stays', async (t) => {
  clock(t, 1_800_000_000_000);
  let page; const b = await awaiting(t, 'lo', {onBox: (box) => { page = box ?? page; }});
  page.say(() => 'Another line.'); await b.draw(); assert.equal(b.quiet, 'Another line.');
  await b.enter(); assert.equal(b.quiet, 'Another line.');
});
for (const when of ['the page is live', 'the draft is read']) test(`Enter before ${when}, and the draft comes with the word that it may have gone: the quiet line speaks of this time only`, async (t) => {
  clock(t, 1_800_000_000_000);
  const b = await wrote(t, 'hel'), live = when === 'the draft is read';
  await b.comes(); await b.type('lo'); if (!live) b.enterEarly(); await b.lives(); if (live) await b.enter();
  await b.reads('hel', {line: 'This message may have been sent. Look in the conversation before sending it again.'});
  assert.deepEqual([b.quiet, b.sent], ['This time it was not sent: it is still here.', []]);
});

// ── The line goes as the person changes the message, and not by what the page does ──
/** The box says that `hello` was not sent: Enter came before the page was live, or before the kept draft was read. */
const SAID = [['the page is live', async (t) => { const b = await early(t, 'hello'); b.enterEarly(); return b; }, (b, more) => b.lives(more)], ['the draft is read', (t) => awaiting(t, 'hello'), (b) => b.enter()]];
/** Files are read at once, and a picture that was pasted is there to fetch. */
function reads(t) {
  globalThis.FileReader = class { readAsDataURL(f) { this.result = `data:;base64,${btoa(f.name)}`; queueMicrotask(() => this.onload()); } };
  t.after(() => delete globalThis.FileReader);
  t.mock.method(globalThis, 'fetch', async () => ({blob: async () => new Blob(['x'], {type: 'image/png'})}));
}
const note = (name) => new File([name], name, {type: 'text/plain'});
for (const [when, before, says] of SAID) {
  test(`Enter before ${when}: one letter more takes the line away, and sends nothing`, async (t) => {
    clock(t, 1_800_000_000_000);
    const b = await before(t); await says(b); assert.equal(b.quiet, NOT_SENT);
    await b.type('!'); assert.deepEqual([b.quiet, b.sent], [null, []]);
  });
  test(`Enter before ${when}: a file added takes the line away, and one that cannot be sent does not`, async (t) => {
    clock(t, 1_800_000_000_000); reads(t);
    const b = await before(t); await says(b); assert.equal(b.quiet, NOT_SENT);
    await b.adds(new File(['x'], 'a.zip', {type: 'application/zip'})); assert.deepEqual([b.quiet, b.waits], [NOT_SENT, []]);
    await b.adds(note('a.txt')); assert.deepEqual([b.quiet, b.waits, b.sent], [null, ['a.txt'], []]);
  });
  test(`Enter before ${when}: control: the draft read back, with a file of its own, does not take the line away`, async (t) => {
    clock(t, 1_800_000_000_000);
    const b = await before(t); await says(b); assert.equal(b.quiet, NOT_SENT);
    await b.reads('hel', {files: [{id: 'kept', name: 'kept.txt', size: '1 KB', data: 'eA=='}]});
    assert.deepEqual([b.quiet, b.waits, b.sent], [NOT_SENT, ['kept.txt'], []]);
  });
}
test('Enter before the draft is read: a file taken out takes the line away, and so does Undo; the next Enter on the same message says it again', async (t) => {
  clock(t, 1_800_000_000_000); reads(t);
  const b = await awaiting(t, 'lo'); await b.adds(note('a.txt'));
  await b.enter(); assert.equal(b.quiet, NOT_SENT);
  await b.enter(); assert.equal(b.quiet, NOT_SENT, 'Enter again, with nothing changed');
  await b.takesOut(); assert.deepEqual([b.quiet, b.waits], [null, []], 'taken out');
  await b.enter(); assert.equal(b.quiet, NOT_SENT);
  await b.putsBack(); assert.deepEqual([b.quiet, b.waits, b.sent], [null, ['a.txt'], []], 'put back');
});
test('Enter before the page is live: control: a picture pasted before that, and read after, does not take the line away', async (t) => {
  clock(t, 1_800_000_000_000); reads(t);
  const b = await early(t, 'hello'), img = new El('IMG'); img.src = 'data:image/png;base64,eA=='; b.editor.append(img);
  b.enterEarly(); await b.lives();
  assert.deepEqual([b.quiet, b.waits, b.sent], [NOT_SENT, ['image.png'], []]);
});
test('control: another quiet line stays while they write and as they add a file', async (t) => {
  clock(t, 1_800_000_000_000); reads(t);
  let page; const b = await early(t, 'hello'); await b.lives({onBox: (box) => { page = box ?? page; }});
  page.say(() => 'Another line.'); await b.draw(); assert.equal(b.quiet, 'Another line.');
  await b.type('!'); assert.equal(b.quiet, 'Another line.');
  await b.adds(note('a.txt')); assert.deepEqual([b.quiet, b.waits], ['Another line.', ['a.txt']]);
});
