// What is mended for Safari, as far as Node can tell. The key's script is run over a stand-in window with real events; the styles are
// read, not drawn. No browser: that Safari itself then does right is not shown here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COMPOSED_SCRIPT } from '../app/src/chat/composed-keys.ts';

const source = (file) => readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8');

/** A window that has run the script, then a listener of the page's own, as early as one can be: what of `keys` does it hear? */
function heard(keys, { safari = true } = {}) {
  const window = new EventTarget();
  if (safari) window.GestureEvent = class {};
  new Function('window', COMPOSED_SCRIPT)(window);
  const got = [];
  window.addEventListener('keydown', (e) => got.push(`${e.key} ${e.keyCode}`), true);
  for (const [key, keyCode, isComposing = false] of keys) {
    const e = Object.assign(new Event('keydown', { cancelable: true }), { key, keyCode, isComposing });
    window.dispatchEvent(e);
    assert.equal(e.defaultPrevented, false, 'the browser keeps its own use of the key');
  }
  return got;
}

test('Safari: the Enter or Escape that ends an input method\'s word reaches nothing in the page', () => {
  assert.deepEqual(heard([['Enter', 229], ['Escape', 229]]), []);
});

test('Safari: every other key does, a plain Enter and Escape first, and one marked as composing as in every browser', () => {
  assert.deepEqual(
    heard([['Enter', 13], ['Escape', 27], ['a', 65], ['k', 229], ['ArrowDown', 229], ['Enter', 229, true]]),
    ['Enter 13', 'Escape 27', 'a 65', 'k 229', 'ArrowDown 229', 'Enter 229'],
  );
});

test('another browser: nothing is taken', () => {
  assert.deepEqual(heard([['Enter', 229], ['Escape', 229], ['Enter', 13]], { safari: false }), ['Enter 229', 'Escape 229', 'Enter 13']);
});

test('the document runs it in its head, before the page\'s own code', () => {
  const root = source('routes/__root.tsx');
  const at = root.indexOf('__html: COMPOSED_SCRIPT');
  assert.ok(at > root.indexOf('<head>') && at < root.indexOf('</head>'));
});

test('what is not to be copied says so to Safari too: before 27.3 it knows only the prefixed name', () => {
  let n = 0;
  for (const file of ['styles/transcript.css', 'styles/cards.css'])
    for (const [rule] of source(file).matchAll(/\{[^{}]*[^-]user-select: none[^{}]*\}/g)) {
      n++;
      assert.match(rule, /-webkit-user-select: none; user-select: none/);
    }
  assert.ok(n >= 5, `${n} rules read`);
});

test('where the browser does not hold the reader\'s place, no row far up has a guessed height', () => {
  const css = source('styles/transcript.css');
  assert.match(css, /\.turn\.far:not\([^)]*\) \{ content-visibility: auto/, 'control: elsewhere it has');
  assert.match(css, /@supports not \(overflow-anchor: auto\) \{\s*\.transcript \.turn\.far \{ content-visibility: visible !important; \}\s*\}/);
});

test('a list that hides its scroll bar hides it in Safari before 18.2 too, which knows only the prefixed name', () => {
  let n = 0;
  for (const file of ['transcript', 'composer', 'rail', 'overlays', 'views', 'voice']) {
    const css = source(`styles/${file}.css`).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selector] of css.matchAll(/([^{}]+)\{[^{}]*scrollbar-width: none;[^{}]*\}/g)) {
      n++;
      assert.ok(css.includes(`${selector.trim()}::-webkit-scrollbar { display: none; }`), `${file}.css ${selector.trim()}`);
    }
  }
  assert.ok(n >= 6, `${n} lists read`);
});
