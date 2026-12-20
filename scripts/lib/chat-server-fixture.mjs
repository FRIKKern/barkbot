import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';

// Run the real TS modules and handler bodies without Start's Vite transform or a browser.
const source = new URL('../../app/src/', import.meta.url).href;
export const replayRoute = source + 'routes/api/gate-b.$trace.ts';
const start = `export function createServerFn() {
  return { validator: validate => ({ handler: handle => ({data}) => handle({data: validate(data)}) }) }
}`;
// ESM checks named imports before any handler runs. Allow the React hooks
// even when a UI change adds imports, but fail if a server test calls one.
const react = `
  function hook() { throw new Error('React hooks cannot run in the chat server fixture') }
  export {
    hook as use, hook as useActionState, hook as useCallback, hook as useContext,
    hook as useDebugValue, hook as useDeferredValue, hook as useEffect, hook as useEffectEvent,
    hook as useId, hook as useImperativeHandle, hook as useInsertionEffect, hook as useLayoutEffect,
    hook as useMemo, hook as useOptimistic, hook as useReducer, hook as useRef,
    hook as useState, hook as useSyncExternalStore, hook as useTransition
  }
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
