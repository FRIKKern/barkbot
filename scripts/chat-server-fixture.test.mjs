// The chat server fixture's React stand-in (scripts/lib/chat-server-fixture.mjs): every public
// name of react@19.3.0 links, a misspelled one fails at import, definitions made at import run,
// and rendering or a hook throws.
import assert from 'node:assert/strict';
import test from 'node:test';
import './lib/chat-server-fixture.mjs';

const load = code => import(`data:text/javascript,${encodeURIComponent(code)}`);

// exports.* in react@19.3.0's cjs/react.production.js, without the internals
// (__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, __COMPILER_RUNTIME) and unstable_*.
// act and captureOwnerStack are only in the development build.
const NAMES = [
  'Activity', 'Children', 'Component', 'Fragment', 'Profiler', 'PureComponent', 'StrictMode', 'Suspense',
  'ViewTransition', 'addTransitionType', 'cache', 'cacheSignal', 'cloneElement', 'createContext',
  'createElement', 'createRef', 'forwardRef', 'isValidElement', 'lazy', 'memo', 'startTransition', 'use',
  'useActionState', 'useCallback', 'useContext', 'useDebugValue', 'useDeferredValue', 'useEffect',
  'useEffectEvent', 'useId', 'useImperativeHandle', 'useInsertionEffect', 'useLayoutEffect', 'useMemo',
  'useOptimistic', 'useReducer', 'useRef', 'useState', 'useSyncExternalStore', 'useTransition', 'version',
];

test('the React stand-in exports exactly the public names of react@19.3.0', async () => {
  const {React} = await load(`export * as React from 'react'`);
  assert.deepEqual(Object.keys(React).sort(), [...NAMES].sort());
  assert.equal(React.version, '19.3.0');
  const named = await load(`import {${NAMES.join(', ')}} from 'react'; export default [${NAMES.join(', ')}]`);
  assert.equal(named.default.length, NAMES.length);
});

test('a misspelled React import fails at import', async () => {
  for (const name of ['useStat', 'memos', 'createContexts', 'Fragments']) {
    await assert.rejects(load(`import {${name}} from 'react'`), {name: 'SyntaxError', message: new RegExp(`export named '${name}'`)});
  }
});

test('definitions a UI module makes at import run, and rendering or a hook throws', async () => {
  const ui = await load(`
    import {Component, PureComponent, cache, createContext, createRef, forwardRef, lazy, memo} from 'react';
    class Pane extends PureComponent {}
    export const pane = new Pane() instanceof Component;
    export const Theme = createContext('dark');
    export const Memo = memo(Pane);
    export const Field = forwardRef(() => null);
    export const Later = lazy(() => { throw new Error('lazy loaded at import'); });
    export const ref = createRef();
    export const plus = cache(n => n + 1);
  `);
  assert.equal(ui.pane, true);
  assert.equal(ui.Theme.Provider, ui.Theme);
  assert.equal(ui.Theme.Consumer._context, ui.Theme);
  assert.equal(ui.Memo.type.name, 'Pane');
  assert.deepEqual(ui.ref, {current: null});
  assert.equal(ui.plus(1), 2);
  const React = await import('react');
  for (const name of ['createElement', 'cloneElement', 'isValidElement', 'startTransition', 'addTransitionType', 'cacheSignal']) {
    assert.throws(() => React[name](), /React cannot render in the chat server fixture/, name);
  }
  for (const name of ['count', 'forEach', 'map', 'only', 'toArray']) {
    assert.throws(() => React.Children[name]([]), /React cannot render in the chat server fixture/, `Children.${name}`);
  }
  for (const name of NAMES.filter(name => /^use([A-Z]|$)/.test(name))) {
    assert.throws(() => React[name](), /React hooks cannot run in the chat server fixture/, name);
  }
});
