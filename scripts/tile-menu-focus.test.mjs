// Run the bot tile's close callback and the shared menu's listeners with a moving tile.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const source = readFileSync(new URL('../app/src/components/TileMenu.tsx', import.meta.url), 'utf8');
function between(start, end, sourceText = source) {
  const a = sourceText.indexOf(start), b = sourceText.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return sourceText.slice(a, b);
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

test('holding Enter on More picture actions does not choose Download', () => {
  const actions = readFileSync(new URL('../app/src/components/MessageActions.tsx', import.meta.url), 'utf8');
  // Run the transcript's listeners before the shared menu's own key handler.
  const mountActions = new Function('document', 'Element', 'button', 'onAct', `
    const within = {current: new EventTarget()}, timer = {}, sayReady = () => {};
    const useEffect = run => run();
    ${stripTypeScriptTypes(between('  useEffect(() => {\n    sayReady()', '  // While the menu', actions))}
    ${stripTypeScriptTypes(between('const PICTURE_ITEMS', 'const WIDTH', actions))}
    const items = PICTURE_ITEMS;
    ${stripTypeScriptTypes(between('  const keys = ', '  return createPortal('))}
    return keys;
  `);
  class Item {
    closest(selector) { return selector === '.msg-menu' ? this : null; }
  }
  let expanded = true;
  const download = new Item(), more = {hasAttribute: name => expanded && name === 'aria-expanded'};
  const picked = [];
  let capture;
  const doc = {
    activeElement: download,
    addEventListener(type, f, before) { if (type === 'keydown' && before) capture = f; },
  };
  const keys = mountActions(doc, Item, {current: more}, action => picked.push(action));
  function enter(target, repeat) {
    let stopped = false, prevented = false;
    const event = {key: 'Enter', target, repeat, currentTarget: {querySelectorAll: () => [download]},
      stopPropagation() { stopped = true; }, preventDefault() { prevented = true; }};
    capture?.(event);
    if (!stopped && target === download) keys(event);
    return prevented;
  }
  enter(download, true);
  assert.deepEqual(picked, [], 'the opening press must leave Download waiting');
  enter(download, false);
  assert.deepEqual(picked, ['save']);
  expanded = false;
  assert.equal(enter(more, true), true, 'holding the selection must not reopen More');
  assert.equal(enter(more, false), false);
  assert.equal(enter(new Item(), true), false, 'the viewer has a separate menu');
});

test('hiding a bot in another window while its menu has focus returns the arrows to the open bot', () => {
  const edges = readFileSync(new URL('../app/src/components/railEdges.tsx', import.meta.url), 'utf8');
  const draw = new Function('document', 'list', 'focusQuietly', 'bots', `
    const keyed = {current: true};
    const useRef = () => ({current: 2});
    let layout;
    const useLayoutEffect = fn => { layout = fn; };
    ${stripTypeScriptTypes(between('  const at = typeof document', '  const go = ', edges))}
    return layout;
  `);
  const open = {}, rail = {querySelector: () => open};
  const list = {current: {closest: () => rail}};
  for (const cause of ['hidden', 'still open', 'focus moved', 'message menu', 'ordinary close']) {
    const row = {
      isConnected: true,
      matches: () => false, // The menu row is neither a tile nor a rail edge button.
      closest: selector => selector === '.tile-menu:not(.msg-menu)' && cause !== 'message menu' ? {} : null,
    };
    const document = {activeElement: row, body: {}};
    const focused = [];
    const layout = draw(document, list, (tile, options) => focused.push([tile, options]), cause === 'ordinary close' ? 2 : 1);
    row.isConnected = cause === 'still open';
    if (!row.isConnected) document.activeElement = cause === 'focus moved' ? {} : document.body;
    layout();
    assert.deepEqual(focused, cause === 'hidden' ? [[open, {preventScroll: true}]] : [], cause);
  }
});
