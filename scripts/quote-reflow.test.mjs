// The real QuoteSelection, with the hook stand-in and the rectangles a browser supplies.
// A short conversation fits both ways: toggling details changes neither scrollTop nor the selection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url);
const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const source = readFileSync(new URL('src/components/QuoteSelection.tsx', app), 'utf8');
const { code } = await transformWithOxc(source, 'QuoteSelection.tsx', { jsx: { runtime: 'automatic', development: false } });
const data = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === 'react') return next(data(REACT), context);
    if (name === 'react/jsx-runtime') return next(data('export const jsx = (type, props) => ({type, props})'), context);
    return next(name, context);
  },
});
const { render, reset } = await import('react');
const { QuoteSelection } = await import(data(code));
hooks.deregister();

function transcript(t) {
  const observers = new Set();
  class ResizeObserver {
    targets = new Set();
    constructor(read) { this.read = read; }
    observe(el) { observers.add(this); this.targets.add(el); }
    disconnect() { observers.delete(this); }
  }
  class Element { closest(selector) { return selector === '.bubble-assistant' ? this : null; } }
  const reply = new Element(), box = new EventTarget(), within = { current: box };
  const button = { style: {}, getBoundingClientRect: () => ({ width: 60 }) };
  let right = 640, words = { left: 240, width: 50, top: 286, bottom: 304 };
  box.contains = (el) => el === reply;
  box.getBoundingClientRect = () => ({ left: 88, right, top: 0, bottom: 800 });
  const range = { startContainer: reply, endContainer: reply, getBoundingClientRect: () => words };
  const selection = { rangeCount: 1, getRangeAt: () => range, toString: () => 'harbour' };
  const window = Object.assign(new EventTarget(), { getSelection: () => selection }), document = new EventTarget();
  const globals = { window, document, Element, ResizeObserver };
  const before = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  Object.assign(globalThis, globals);
  t.after(() => {
    reset();
    for (const [key, was] of before) {
      if (was) Object.defineProperty(globalThis, key, was);
      else delete globalThis[key];
    }
    assert.equal(observers.size, 0);
  });
  const draw = () => render(() => {
    const view = QuoteSelection({ within });
    if (view) view.props.ref.current = button;
    return view;
  });
  const read = () => {
    const view = draw();
    return view && [parseFloat(button.style.left), view.props.style.top];
  };
  assert.equal(draw(), null);
  document.dispatchEvent(new Event('selectionchange'));
  assert.deepEqual(read(), [265, 286]);
  return (edge, left, top) => {
    right = edge;
    words = { left, width: 50, top, bottom: top + 18 };
    for (const watch of [...observers]) if (watch.targets.has(box)) watch.read([{ target: box }]);
    return read();
  };
}

test('Quote follows the same selected word up and across when details closes without a window resize', (t) => {
  const resize = transcript(t);
  assert.deepEqual(resize(960, 410, 242), [435, 242], 'Quote stayed behind when the reply rewrapped');
  assert.deepEqual(resize(640, 240, 286), [265, 286]);
});

test('reflow alone can put the word out of sight and bring Quote back with it', (t) => {
  const resize = transcript(t);
  assert.equal(resize(512, 210, 810), null);
  assert.deepEqual(resize(640, 240, 286), [265, 286]);
});
