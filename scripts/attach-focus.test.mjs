// Attach files in the + menu: the menu shuts, the file chooser is asked for in the same press, and the focus goes to Prompt (to Find
// while that is open), so Enter sends the message with the file. The real overlay host and menu (overlays/index.tsx, Menus.tsx) and
// the real toFind.ts, with a stand-in React and page: no browser. That a browser's file window leaves the focus there: lib/attach-focus.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire, registerHooks} from 'node:module';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {REACT} from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url), src = new URL('src/components/', app).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const REACTS = asData(`${REACT}${/\buseId\b/.test(REACT) ? '' : "\nexport const useId = () => 'id'"}`);
const JSX = asData('export const jsx = (type, props, key) => ({type, props, key}), jsxs = jsx, Fragment = "fragment"');
const DRAWN = /\/overlays\/(index|Menus)\.tsx/;

class El {
  constructor(more) { Object.assign(this, {props: {}, parent: null, isConnected: true, dataset: {}}, more); }
  get up() { return [this, ...(this.parent?.up ?? [])]; }
  is(q) { return q.split(/, */).some((x) => x === this.tag || x === `[role=${this.props.role}]` || x === this.name); }
  closest(q) { return this.up.find((x) => x.is(q)) ?? null; }
  contains(x) { return !!x?.up?.includes(this); }
  get inside() { return (this.kids ?? []).flatMap((k) => [k, ...k.inside]); }
  querySelectorAll(q) { return this.inside.filter((x) => x.is(q)); }
  querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
  getAttribute(n) { return this.props[n] ?? null; }
  setAttribute() {} removeAttribute() {} scrollIntoView() {} select() {} matches() { return false; }
  classList = {contains: () => false};
  getBoundingClientRect() { return {height: 0}; }
  focus() { if (!this.up.some((x) => x.inert)) document.activeElement = this; }
  click() { this.pressed(0); }
}

/** The page with its + and Prompt. `waits`: the last message has not gone; `viewer`: the + is the picture viewer's, over an inert page. */
async function page(t, {waits, viewer = false, find = false} = {}) {
  const {transformWithOxc} = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const convo = new El({inert: viewer, is: (q) => viewer && q === '[inert]'}), body = new El();
  const prompt = new El({parent: convo, words: 'First half,', ownerDocument: null}), field = new El();
  const doc = Object.assign(new EventTarget(), {body, activeElement: prompt, querySelector: (q) => (find && q.includes('.find-field') ? field : null), querySelectorAll: () => []});
  prompt.ownerDocument = doc;
  // The caret stands after "First". Focus without it in Prompt puts it first in this stand-in.
  let caret = {node: prompt, at: 5};
  prompt.focus = function () { El.prototype.focus.call(this); if (doc.activeElement === this && !this.contains(caret.node)) caret = {node: this, at: 0}; };
  const getSelection = () => ({focusNode: caret.node, selectAllChildren(node) { caret = {node, at: 0}; }, collapseToEnd() { caret.at = caret.node.words.length; }});
  const plus = new El({tag: 'button', props: {'aria-label': 'Composer actions'}, parent: viewer ? new El({name: '.viewer'}) : convo});
  if (viewer) doc.activeElement = plus;
  const given = {ATTACH_EVENT: 'barkbot:attach', promptHere: () => prompt, ComposerSettings: {value: {waits}}};
  const was = {window: globalThis.window, document: globalThis.document, addEventListener: globalThis.addEventListener, removeEventListener: globalThis.removeEventListener};
  Object.assign(globalThis, {window: Object.assign(new EventTarget(), {getSelection}), document: doc, addEventListener() {}, removeEventListener() {}, __attach: (n) => given[n] ?? (() => null)});
  let chosen = 0;
  window.addEventListener('barkbot:attach', () => { chosen++; });
  const run = `?${Math.random()}`, code = new Map(), asks = new Map();
  for (const f of ['overlays/index.tsx', 'overlays/Menus.tsx']) {
    const js = (await transformWithOxc(readFileSync(new URL(f, src), 'utf8'), f, {jsx: {runtime: 'automatic'}})).code;
    code.set(src + f + run, js);
    asks.set(src + f + run, new Map([...js.matchAll(/^import \{([^}]*)\} from ['"]([^'"]+)['"]/gm)].map(([, list, from]) => [from, list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean)])));
  }
  const hooks = registerHooks({
    resolve(from, context, next) {
      if (from === 'react') return next(REACTS, context);
      if (!DRAWN.test(context.parentURL ?? '')) return next(from, context);
      if (from === 'react/jsx-runtime') return next(JSX, context);
      if (from === './Menus') return {url: `${src}overlays/Menus.tsx${run}`, shortCircuit: true};
      if (from === '../toFind') return next('../toFind.ts', context);
      return next(asData((asks.get(context.parentURL).get(from) ?? []).map((n) => `export const ${n} = globalThis.__attach('${n}')`).join('\n') + `\n// ${from}${run}`), context);
    },
    load: (url, context, next) => (code.has(url) ? {format: 'module', shortCircuit: true, source: code.get(url)} : next(url, context)),
  });
  const {Overlay} = await import(`${src}overlays/index.tsx${run}`), {render, reset, unmountChildren} = await import(REACTS);
  t.after(() => { reset(); hooks.deregister(); Object.assign(globalThis, was); });
  let els = new Map(), root;
  const draw = () => render(() => {
    const now = new Map();
    root = new El({parent: body, kids: []});
    const walk = (x, at, parent) => {
      if (Array.isArray(x)) return x.forEach((y, i) => walk(y, `${at}/${i}`, parent));
      if (!x || typeof x !== 'object') return typeof x === 'string' ? void (parent.words = (parent.words ?? '') + x) : undefined;
      if (typeof x.type === 'function') {
        // React unwraps one unkeyed fragment at the top. The row keeps slot 0 when its note appears beside it.
        const result = x.type(x.props);
        const children = result?.type === 'fragment' && result.key == null ? result.props.children : result;
        return walk(Array.isArray(children) ? children : [children], at, parent);
      }
      if (x.type === 'fragment') return walk(x.props.children, at, parent);
      const path = `${at}/${x.type}`, el = els.get(path) ?? new El({pressed(detail) { press(this, detail); }});
      Object.assign(el, {tag: x.type, props: x.props, parent, kids: [], words: ''});
      now.set(path, el); parent.kids.push(el);
      if (x.props.ref) x.props.ref.current = el;
      walk(x.props.children, path, el);
    };
    walk({type: Overlay, props: {}}, '', root);
    unmountChildren();
    for (const [path, el] of els) if (!now.has(path)) {
      el.isConnected = false;
      if (document.activeElement === el) document.activeElement = body; // as a browser has it when what had the focus goes
    }
    els = now;
  });
  const at = (type, el, more) => { const e = Object.assign(new Event(type, {cancelable: true}), more), path = el.up; Object.defineProperties(e, {target: {value: el}, composedPath: {value: () => path}}); document.dispatchEvent(e); return e; };
  const up = (el, kind, e) => { for (const x of el.up) x.props[kind]?.(e); };
  const press = (el, detail) => { up(el, 'onClick', {target: el, detail}); at('click', el, {detail}); };
  draw(); draw();
  return {
    prompt, plus, field, body,
    row: (words) => root.inside.find((x) => x.props.role === 'menuitem' && x.inside.some((y) => y.words === words)),
    get caret() { return caret.node === prompt ? caret.at : 'not in Prompt'; },
    mouse(el) { at('pointerdown', el); if (el !== plus) document.activeElement = el.closest('[role=menuitem]') ?? body, caret = {node: el, at: 0}; press(el, 1); draw(); draw(); }, // the + keeps the focus where it was
    key(key) {
      const el = document.activeElement;
      let held = false;
      up(el, 'onKeyDown', {key, target: el, nativeEvent: {isComposing: false}, preventDefault() { held = true; }});
      if (!held) at('keydown', el, {key});
      if (!held && el === plus && key === 'Enter') press(el, 0);
      draw(); draw();
    },
    get now() { const f = document.activeElement; return {focus: f === prompt ? 'Prompt' : f === plus ? '+' : f === field ? 'Find' : f === body ? 'the page' : 'the menu', menu: root.inside.some((x) => x.props.role === 'menu'), chosen, words: prompt.words}; },
  };
}
const is = (focus, chosen, menu = false) => ({focus, menu, chosen, words: 'First half,'});
const byKey = (p) => { p.plus.focus(); p.key('Enter'); assert.deepEqual(p.now, is('the menu', 0, true), 'the menu is open'); };
const attach = (p) => { p.key('ArrowDown'); p.key('Enter'); };

test('Attach files by the keyboard: the focus is in Prompt, the menu is shut, the chooser was pressed once', async (t) => {
  const p = await page(t);
  byKey(p); attach(p);
  assert.deepEqual(p.now, is('Prompt', 1));
});
test('Attach files by the mouse, the focus on a button before: the same', async (t) => {
  const p = await page(t);
  p.plus.focus(); p.mouse(p.plus); p.mouse(p.row('Attach files'));
  assert.deepEqual(p.now, is('Prompt', 1));
});
test('Attach files with Find open: the focus is in Find, as after every such step', async (t) => {
  const p = await page(t, {find: true});
  byKey(p); attach(p);
  assert.deepEqual(p.now, is('Find', 1));
});
test('+ and Attach files by the mouse from Prompt: the caret is after the words, so what is typed next comes last', async (t) => {
  const p = await page(t);
  p.mouse(p.plus); p.mouse(p.row('Attach files'));
  assert.deepEqual([p.now, p.caret], [is('Prompt', 1), 'First half,'.length]);
});
test('control: Attach files by the keyboard leaves a caret in the middle of the words where it was', async (t) => {
  const p = await page(t);
  byKey(p); attach(p);
  assert.deepEqual([p.now.chosen, p.caret], [1, 5]);
});
test('control: Escape goes back to +, also after an Attach files; the words in Prompt stand', async (t) => {
  const p = await page(t);
  byKey(p); attach(p);
  p.plus.focus(); p.key('Enter'); p.key('Escape');
  assert.deepEqual(p.now, is('+', 1));
});
test('control: a press outside leaves the focus on the page', async (t) => {
  const p = await page(t);
  byKey(p); p.mouse(p.body);
  assert.deepEqual(p.now, is('the page', 0));
});
test("control: in the picture viewer the focus goes back to the viewer's own +", async (t) => {
  const p = await page(t, {viewer: true});
  byKey(p); attach(p);
  assert.deepEqual(p.now, is('+', 1));
});
test('control: while the last message waits the focus goes back to +', async (t) => {
  const p = await page(t, {waits: 'Your last message has not gone yet.'});
  byKey(p); attach(p);
  assert.deepEqual(p.now, is('+', 1));
});
test('control: Teach a task keeps the menu open and asks for no file', async (t) => {
  const p = await page(t);
  byKey(p); p.key('ArrowDown'); p.key('ArrowDown'); p.key('Enter');
  assert.deepEqual(p.now, is('the menu', 0, true));
});
