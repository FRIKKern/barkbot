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
  querySelectorAll(q) { return q === '*' ? this.children.flatMap((c) => [c, ...c.querySelectorAll('*')]) : []; }
  closest() { return null; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  focus() { if (document.activeElement !== this) { document.activeElement = this; Object.assign(caret, {node: this, at: 0}); } }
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
  const kept = new Map(), of = {}, sent = [];
  const names = ['given', 'justOf', 'leaves', 'leftIn', 'used'];
  const p = await pages(t, {newId: () => `n${++turn}`, sentList: () => ['sent before'], addSent() {}, idsOf: (a, b) => [...a, ...b].map((x) => x.id).join(), finding: () => !!at.find, toFind: () => !!at.find, ...Object.fromEntries(names.map((n) => [n, (...x) => of.on[n](...x)]))});
  window.sessionStorage = {getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k)};
  const at = {front: true, coarse: false, find: false, menu: false, selected: false};
  document.createElement = (n) => new El(n.toUpperCase());
  document.body = new El('BODY');
  document.hasFocus = () => at.front;
  document.createRange = () => ({selectNodeContents() {}, collapse() {}});
  window.matchMedia = () => ({matches: at.coarse});
  window.getSelection = () => ({get isCollapsed() { return !at.selected; }, selectAllChildren(n) { Object.assign(caret, {node: n, at: 0}); }, collapseToEnd() { caret.at = caret.node.childNodes.length; }, collapse(node, i) { Object.assign(caret, {node, at: i}); }});
  let editor, v, box;
  document.querySelector = (q) => (q.endsWith('.prompt') ? editor : q.startsWith('[role=dialog]') && at.menu ? {} : null);
  const {effectsAgain, reset} = await import('react');
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  const draw = async (more) => { for (let i = 0; i < 3; i++) { v = box.draw(more); more = undefined; await p.soon(); } };
  const press = (key) => { const e = Object.assign(new Event('keydown', {cancelable: true}), {key}); Object.defineProperty(e, 'target', {value: document.activeElement}); window.dispatchEvent(e); };
  const live = () => !!box;
  const b = {
    at, kept, sent, prompt, draw, press, get editor() { return editor; },
    get on() { return document.activeElement === editor ? 'the box' : document.activeElement === document.body ? 'the page' : 'elsewhere'; },
    get text() { return editor.innerText; }, get before() { return before(editor); },
    /** The document is there: the server's box, and the script right after it. The page is not live. */
    comes: async ({bot = 'ada', script = true} = {}) => {
      box = null; b.bot = bot;
      editor = new El('DIV'); editor.dataset.bot = bot; document.activeElement = document.body; Object.assign(caret, {node: null, at: 0});
      of.on = await import(`../app/src/chat/typing-on.ts?${++turn}`);
      if (script) new Function('sessionStorage', 'document', 'getSelection', 'matchMedia', of.on.TYPING_SCRIPT)(window.sessionStorage, document, window.getSelection, window.matchMedia);
    },
    /** It is live, and its kept draft is not read yet. */
    lives: async (more) => {
      reset(); box = await p.mount('components/Composer.tsx');
      v = box.draw({placeholder: '', historyKey: b.bot, onSend: async (text) => (sent.push(text), null), ...more});
      prompt().ref.current = editor; effectsAgain(); await draw();
    },
    /** `pieces` as draft-kept.ts gives them for one draft: with its time. */
    reads: (draft, more) => draw({restored: {id: 'd', draft, pieces: [{at: 5, text: draft, items: []}], ...more}}),
    type: async (text) => { for (const x of text) { if (live()) press(x); if (b.on === 'the box') { letter(x, editor); if (live()) prompt().onInput({currentTarget: editor, nativeEvent: {}}); } } if (live()) await draw(); },
    enter: async () => { prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: editor}); await draw(); },
    go: () => { window.dispatchEvent(new Event('pagehide')); },
    front: async (yes) => { at.front = yes; window.dispatchEvent(new Event(yes ? 'focus' : 'blur')); await draw(); },
  };
  return b;
}
const tabOf = new WeakMap();
/** A page in which `words` were typed (none: the box is clicked), and that goes. */
async function wrote(t, words, last) {
  const b = tabOf.get(t) ?? await browser(t); // one for each test: used again, it is as new
  tabOf.set(t, b); b.kept.clear(); b.sent.length = 0; Object.assign(b.at, {front: true, coarse: false, find: false, menu: false, selected: false});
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
  if (script) { const on = await import(`../app/src/chat/typing-on.ts?${++turn}`); new Function('sessionStorage', 'document', 'getSelection', 'matchMedia', on.TYPING_SCRIPT)(window.sessionStorage, document, window.getSelection, window.matchMedia); }
  else await b.lives();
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
