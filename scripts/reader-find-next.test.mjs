// With the find open in an open file (app/src/components/TextFile.tsx), Command+G steps to the next match and Shift+Command+G to the
// one before (Ctrl off a Mac), wherever the focus is in the reader, as they do in the conversation (FindBar.tsx).
// The real TextFile.tsx with a stand-in React and page: no browser. In a browser: scripts/lib/reader-find-next.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url), file = new URL('src/components/TextFile.tsx', app).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const STUBS = {
  react: asData(REACT),
  'react/jsx-runtime': asData('export const jsx = (type, props, key) => ({type, props, key}), jsxs = jsx, Fragment = "fragment"'),
  'react-dom': asData('export const createPortal = (drawn) => drawn'),
  './Composer': asData('export const Icon = () => null'),
  './overlays/copied': asData('export const useCopy = () => [null, async () => {}]'),
  './findText': new URL('src/components/findText.ts', app).href,
};

/** One thing in the page. It knows what it stands in, and answers the few selectors the reader asks with. */
class El {
  constructor(type, props = {}, up = null) { Object.assign(this, { type, props, up }); }
  matches(q) {
    return q.split(',').some((one) => {
      const [, tag, cls, attr, how, value] = one.trim().match(/^([a-z]+)?(?:\.([\w-]+))?(?:\[([\w-]+)(?:(\$?=)["']?([^"'\]]+)["']?)?\])?$/) ?? assert.fail(`the page is asked for ${q}`);
      const has = attr && this.props[attr];
      return (!tag || this.type === tag) && (!cls || (this.props.className ?? '').split(' ').includes(cls))
        && (!attr || (has !== undefined && has !== false && (!how || (how === '=' ? String(has) === value : String(has).endsWith(value)))));
    });
  }
  closest(q) { for (let x = this; x; x = x.up) if (x.matches(q)) return x; return null; }
  contains(x) { for (; x; x = x.up) if (x === this) return true; return false; }
  querySelector(q) { return [...this.page()].find((x) => x !== this && this.contains(x) && x.matches(q)) ?? null; }
  querySelectorAll(q) { return [...this.page()].filter((x) => x !== this && this.contains(x) && x.matches(q)); }
  hasAttribute(a) { return a in this.props; }
  setAttribute(a, v) { this.props[a] = v === '' ? true : v; }
  removeAttribute(a) { delete this.props[a]; }
  get classList() { return { contains: (c) => this.matches(`.${c}`) }; }
  focus() { document.activeElement = this; }
  select() {}
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0 }; }
  scrollTop = 0;
  clientHeight = 700;
}
const setGlobal = (undo, name, value) => {
  const was = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  undo.push(() => { if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name]; });
};
const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const { code } = await transformWithOxc(readFileSync(new URL(file), 'utf8'), 'TextFile.tsx', { jsx: { runtime: 'automatic' } });

/** The reader open on `text`. */
async function reader(t, text, platform = 'MacIntel') {
  // Put back last to first: the reader is taken down while its page still stands.
  const undo = [];
  t.after(() => { for (const back of undo.reverse()) back(); });
  const nodes = new Map(), body = new El('body'), behind = new El('div', {}, body);
  let drawn = [];
  El.prototype.page = () => drawn.map((x) => x.node);
  body.children = [behind];
  setGlobal(undo, 'Element', El);
  setGlobal(undo, 'window', Object.assign(new EventTarget(), { innerHeight: 700 }));
  setGlobal(undo, 'document', { body, activeElement: body });
  setGlobal(undo, 'navigator', { platform });
  setGlobal(undo, 'getSelection', () => null);
  setGlobal(undo, 'ResizeObserver', class { observe() {} disconnect() {} });
  setGlobal(undo, 'fetch', async () => new Response(text));

  const hooks = registerHooks({
    resolve: (from, context, next) => (from in STUBS && (from.startsWith('react') || context.parentURL?.startsWith(file)) ? next(STUBS[from], context) : next(from, context)),
    load: (url, context, next) => (url.startsWith(file) ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
  });
  undo.push(() => hooks.deregister());
  const { TextFile } = await import(`${file}?${Math.random()}`), { render, reset } = await import('react');
  undo.push(reset);

  // The reader and its Lines, drawn as one. A thing drawn again is the same one in the page, and has its ref before the effects run.
  const walk = (el, up) => {
    if (Array.isArray(el)) return el.flatMap((x) => walk(x, up));
    if (!el || typeof el !== 'object') return [];
    if (el.type === 'fragment') return walk(el.props.children, up);
    if (typeof el.type === 'function') return el.type.name === 'Lines' ? walk(el.type(el.props), up) : [];
    const id = `${up.id ?? ''}/${el.type} ${el.props.className} ${el.props['aria-label']} ${el.key}`;
    const fresh = !nodes.has(id) || !drawn.concat(now).some((x) => x.node === nodes.get(id));
    if (fresh) nodes.set(id, new El(el.type, {}, up));
    const node = Object.assign(nodes.get(id), { id });
    Object.assign(node.props, el.props);
    if (el.props.ref) el.props.ref.current = node;
    if (fresh && el.props.autoFocus) node.focus();
    const mine = { el, node };
    now.push(mine);
    return [mine, ...walk(el.props.children, node)];
  };
  let now = [];
  const draw = () => { for (let n = 0; n < 4; n++) render(() => { now = []; drawn = walk(TextFile({ name: 'notes.txt', size: '1 KB', href: '/file', onClose() {} }), body); body.children = [behind, drawn[0].node]; }); };
  const of = (q) => drawn.find((x) => x.node.matches(q));
  const words = (el) => (Array.isArray(el) ? el.map(words).join('') : el && typeof el === 'object' ? words(el.props.children) : String(el ?? ''));

  draw();
  for (let n = 0; n < 50 && !of('.reader-text'); n++) { await new Promise((ok) => setTimeout(ok, 10)); draw(); }
  assert.ok(of('.reader-text'), 'the file is shown');
  const me = {
    body,
    scroll(metrics) {
      const box = of('.reader-text').node;
      Object.assign(box, metrics);
      box.props.onScroll();
      draw();
      return of('.reader-text').el.props.children.props.style;
    },
    focus: (q) => (of(q) ?? assert.fail(`no ${q}`)).node.focus(),
    /** A key where the focus is: what it stands in hears it first, then the window. True: the page took it. */
    press(key, more = {}) {
      const e = Object.assign(new Event('keydown', { cancelable: true }), { key, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, isComposing: false, nativeEvent: { isComposing: false } }, more);
      for (let x = document.activeElement; x; x = x.up) drawn.find((d) => d.node === x)?.el.props.onKeyDown?.(e);
      window.dispatchEvent(e);
      draw();
      return e.defaultPrevented;
    },
    click(q) { (of(q) ?? assert.fail(`no ${q}`)).el.props.onClick(); draw(); },
    open(query) {
      assert.equal(me.press('f', platform === 'MacIntel' ? { metaKey: true } : { ctrlKey: true }), true, 'the reader opens its find');
      of('.find-field').el.props.onChange({ target: { value: query } });
      draw();
    },
    get find() { return !!of('.reader-find'); },
    /** The count, and the number of the line whose match is the current one. */
    get at() {
      const row = of('.find-current')?.node.closest('.reader-line');
      return [words(of('.find-count')?.el), row ? words(row.props.children[0]) : null];
    },
  };
  return me;
}

const TWO = 'oak\nfir\noak\n', THREE = 'oak\nfir\noak\nelm\noak\n';
const G = { metaKey: true }, BACK = { metaKey: true, shiftKey: true };

test('the last column of a tab-separated report stays in reach while only short rows are drawn', async (t) => {
  const columns = '1\t'.repeat(80);
  const me = await reader(t, columns + '5\n' + '2\n'.repeat(999) + columns + '9');
  // With 8px cells, the final digit ends at column 641. Include the 56px gutter and 20px end padding.
  const width = 641 * 8 + 76;
  const middle = me.scroll({ clientWidth: 800, scrollWidth: width, scrollLeft: width - 800, scrollTop: 10000 });
  const rows = me.body.querySelectorAll('.reader-code');
  assert.ok(rows.length > 0 && rows.every((row) => row.props.children === '2'));
  assert.ok(middle.minWidth.includes(`${width}px`), `the spacer should keep the measured ${width}px, got ${middle.minWidth}`);
});

test('two matches, the focus in the text: Command+G goes to the second', async (t) => {
  const me = await reader(t, TWO);
  me.open('oak');
  me.focus('.reader-text');
  assert.deepEqual(me.at, ['1 of 2', '1']);
  assert.equal(me.press('g', G), true, 'the key is taken');
  assert.deepEqual(me.at, ['2 of 2', '3']);
});

test('three matches: Shift+Command+G goes to the one before, and from the first round to the last', async (t) => {
  const me = await reader(t, THREE);
  me.open('oak');
  me.focus('.reader-text');
  me.press('g', G);
  assert.deepEqual(me.at, ['2 of 3', '3']);
  assert.equal(me.press('G', BACK), true, 'the key is taken');
  assert.deepEqual(me.at, ['1 of 3', '1']);
  me.press('G', BACK);
  assert.deepEqual(me.at, ['3 of 3', '5']);
});

test('two matches: Shift+Command+G from the second is back on the first', async (t) => {
  const me = await reader(t, TWO);
  me.open('oak');
  me.focus('.reader-text');
  me.press('g', G);
  assert.deepEqual(me.at, ['2 of 2', '3']);
  me.press('G', BACK);
  assert.deepEqual(me.at, ['1 of 2', '1']);
});

test('off a Mac it is Ctrl+G and Shift+Ctrl+G', async (t) => {
  const me = await reader(t, TWO, 'Win32');
  me.open('oak');
  me.focus('.reader-text');
  assert.equal(me.press('g', { ctrlKey: true }), true, 'the key is taken');
  assert.deepEqual(me.at, ['2 of 2', '3']);
  me.press('G', { ctrlKey: true, shiftKey: true });
  assert.deepEqual(me.at, ['1 of 2', '1']);
});

// Three matches, so two steps for one press could not look like one.
test('the focus in the search field: Command+G steps once, not twice', async (t) => {
  const me = await reader(t, THREE);
  me.open('oak');
  assert.ok(document.activeElement.matches('.find-field'), 'the field has the focus');
  me.press('g', G);
  assert.deepEqual(me.at, ['2 of 3', '3']);
});

test('control: with the find closed Command+G is left to the browser, before it was open and after', async (t) => {
  const me = await reader(t, TWO);
  me.focus('.reader-text');
  assert.equal(me.press('g', G), false);
  me.open('oak');
  me.focus('.reader-text');
  me.press('Escape');
  assert.equal(me.find, false, 'Escape closed the find');
  assert.equal(me.press('g', G), false);
  assert.equal(me.press('G', BACK), false);
});

test('control: Enter, Shift+Enter and the buttons step as before', async (t) => {
  const me = await reader(t, THREE);
  me.open('oak');
  const seen = [me.at[0]];
  for (const act of [() => me.press('Enter'), () => me.press('Enter', { shiftKey: true }), () => me.click('[aria-label="Next match"]'), () => me.click('[aria-label="Previous match"]')]) { act(); seen.push(me.at[0]); }
  assert.deepEqual(seen, ['1 of 3', '2 of 3', '1 of 3', '2 of 3', '1 of 3']);
});

test('control: with no match, or no words yet, Command+G breaks nothing', async (t) => {
  const me = await reader(t, TWO);
  me.open('');
  me.press('g', G);
  assert.deepEqual(me.at, ['', null]);
  me.open('pine');
  for (const more of [G, BACK]) me.press('g', more);
  assert.deepEqual(me.at, ['No matches', null]);
  me.open('oak');
  assert.deepEqual(me.at, ['1 of 2', '1'], 'the next words start on their first match');
});

test('control: a dialog on top of the reader keeps its Command+G, and other keys and an input method are left alone', async (t) => {
  const me = await reader(t, TWO);
  me.open('oak');
  const same = (what) => assert.deepEqual(me.at, ['1 of 2', '1'], what);
  me.focus('.reader-text');
  me.press('g', { ...G, altKey: true }); same('with Option');
  me.press('g', { ctrlKey: true }); same('Ctrl+G on a Mac');
  me.press('g', { ...G, isComposing: true }); same('while an input method is composing');
  new El('button', {}, new El('div', { role: 'dialog' }, me.body)).focus();
  assert.equal(me.press('g', G), false, 'the focus is in another dialog');
  same('the focus in another dialog');
  me.focus('.reader-text');
  document.activeElement.closest('.text-reader').setAttribute('inert', '');
  assert.equal(me.press('g', G), false, 'the reader is inert');
  same('the reader behind something');
});
