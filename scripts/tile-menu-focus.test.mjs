// Run the bot tile's close callback and the shared menu's listeners with a moving tile.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const source = readFileSync(new URL('../app/src/components/TileMenu.tsx', import.meta.url), 'utf8');
function between(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}
const mount = new Function('env', `
  const {tile, box, document, window, setAt, useEffect, MutationObserver, focusQuietly} = env;
  const useRef = current => ({current});
  ${stripTypeScriptTypes(between('  const close = ', '  const say = '))}
  const onClose = close;
  ${stripTypeScriptTypes(between('  const shut = useRef(onClose)', '  const keys = '))}
`);

function menu(rail = true) {
  const row = {}, document = new EventTarget(), window = new EventTarget();
  document.activeElement = row;
  const state = {open: true, top: 80, focused: []};
  const button = {
    getBoundingClientRect: () => ({left: 8, top: state.top}),
    closest: (selector) => selector === '.rail-list' ? {} : null,
    matches: (selector) => rail && selector === '.rail-tile',
    focus: (options) => state.focused.push(options),
  };
  mount({
    tile: {current: button}, box: {current: {contains: el => el === row}}, document, window,
    setAt: at => { state.open = at !== null; },
    useEffect: run => { state.cleanup = run(); },
    MutationObserver: class {
      constructor(check) { state.reorder = check; }
      observe() {}
      disconnect() {}
    },
    focusQuietly: (el, options) => el.focus(options),
  });
  return {state, document, window};
}

for (const cause of ['scroll', 'reorder', 'resize']) {
  test(`a ${cause} that closes the bot menu returns focus without scrolling the list back`, () => {
    const {state, document, window} = menu();
    document.dispatchEvent(new Event('scroll'));
    assert.equal(state.open, true, 'a scroll elsewhere leaves the menu alone');
    assert.deepEqual(state.focused, []);
    if (cause === 'resize') window.dispatchEvent(new Event('resize'));
    else {
      state.top -= 12;
      if (cause === 'scroll') document.dispatchEvent(new Event('scroll'));
      else state.reorder();
    }
    assert.equal(state.open, false);
    assert.deepEqual(state.focused, [{preventScroll: true}], 'the bot tile takes focus without undoing the scroll');
    state.cleanup();
  });
}

test('a press outside or focus already elsewhere leaves focus to the new target', () => {
  for (const cause of ['pointerdown', 'scroll']) {
    const {state, document} = menu();
    if (cause === 'scroll') document.activeElement = {};
    state.top += 20;
    document.dispatchEvent(new Event(cause));
    assert.equal(state.open, false);
    assert.deepEqual(state.focused, []);
    state.cleanup();
  }
});

test('the shared menu leaves other controls to their own close callbacks', () => {
  const {state, window} = menu(false);
  window.dispatchEvent(new Event('resize'));
  assert.equal(state.open, false);
  assert.deepEqual(state.focused, []);
  state.cleanup();
});
