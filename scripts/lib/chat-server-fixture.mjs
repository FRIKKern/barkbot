import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';

// Run the real TS modules and handler bodies without Start's Vite transform or a browser.
const source = new URL('../../app/src/', import.meta.url).href;
export const replayRoute = source + 'routes/api/gate-b.$trace.ts';
const start = `export function createServerFn() {
  return { validator: validate => ({ handler: handle => ({data}) => handle({data: validate(data)}) }) }
}`;
// ESM checks named imports before any handler runs. Export the public names of react@19.3.0
// (cjs/react.production.js, the version app/pnpm-lock.yaml pins), so a UI change can add an
// import without breaking the server tests. The list stays closed, so a misspelled name still
// fails at import. Definitions a UI module makes at import (classes, createContext, memo,
// forwardRef, lazy, createRef, cache) give inert values. Rendering or a hook throws.
const react = `
  function hook() { throw new Error('React hooks cannot run in the chat server fixture') }
  function render() { throw new Error('React cannot render in the chat server fixture') }
  const type = name => Symbol.for('react.' + name)
  export {
    hook as use, hook as useActionState, hook as useCallback, hook as useContext,
    hook as useDebugValue, hook as useDeferredValue, hook as useEffect, hook as useEffectEvent,
    hook as useId, hook as useImperativeHandle, hook as useInsertionEffect, hook as useLayoutEffect,
    hook as useMemo, hook as useOptimistic, hook as useReducer, hook as useRef,
    hook as useState, hook as useSyncExternalStore, hook as useTransition,
    render as addTransitionType, render as cacheSignal, render as cloneElement, render as createElement,
    render as isValidElement, render as startTransition
  }
  export const Activity = type('activity'), Fragment = type('fragment'), Profiler = type('profiler'),
    StrictMode = type('strict_mode'), Suspense = type('suspense'), ViewTransition = type('view_transition')
  export const Children = Object.freeze({count: render, forEach: render, map: render, only: render, toArray: render})
  export class Component {}
  export class PureComponent extends Component {}
  export function createContext(value) {
    const context = {$$typeof: type('context'), _currentValue: value}
    context.Provider = context
    context.Consumer = {$$typeof: type('consumer'), _context: context}
    return context
  }
  export const createRef = () => Object.seal({current: null})
  export const forwardRef = render => ({$$typeof: type('forward_ref'), render})
  export const lazy = load => ({$$typeof: type('lazy'), _payload: load})
  export const memo = (type, compare = null) => ({$$typeof: Symbol.for('react.memo'), type, compare})
  export const cache = fn => fn
  export const version = '19.3.0'
`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'react') return next(`data:text/javascript,${encodeURIComponent(react)}`, context);
    if (specifier === '@tanstack/react-start/server-only') return next('data:text/javascript,', context);
    if (specifier === '@tanstack/react-start') return next(`data:text/javascript,${encodeURIComponent(start)}`, context);
    if (specifier === '@tanstack/react-router') return next('data:text/javascript,export const createFileRoute = () => options => options', context);
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith(source) && url.endsWith('.ts')) {
      let code = readFileSync(new URL(url), 'utf8');
      if (url === replayRoute) code = code.replaceAll('import.meta.env.DEV', 'true');
      return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(code, {mode: 'transform'})};
    }
    return next(url, context);
  },
});

Object.assign(process.env, {
  BARKPARK_URL: 'https://barkpark.invalid',
  BARKPARK_TOKEN: 'fixture',
  BARKPARK_WORKSPACE: 'default',
  BARKPARK_PROJECT: 'default',
  BARKPARK_DATASET: 'production',
  BARKBOT_HOST_NAME: 'Test Host',
});
