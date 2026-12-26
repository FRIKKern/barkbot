// The open bot's page (routes/index.tsx, Home), its message box (Composer.tsx) and its conversation as drawn (Transcript.tsx), each as mounted components, with a stand-in
// React and every module they import stood in for, but the outbox and what it stands on. The test holds the conversation
// (`convo`: is the stream open, how a send ends) and reads what the page gives the box. Node only: no browser, no Barkpark.
import {readFileSync} from 'node:fs';
import {createRequire, registerHooks, stripTypeScriptTypes} from 'node:module';
import {pathToFileURL} from 'node:url';
import {REACT} from './conversation-hook.mjs';

const app = new URL('../../app/', import.meta.url);
const vite = createRequire(new URL('package.json', app)).resolve('vite');
const PAGES = {'routes/index.tsx': 'Home', 'components/Composer.tsx': 'Composer', 'components/Transcript.tsx': 'Transcript', 'components/Cards.tsx': 'QuestionCard', 'components/Attachments.tsx': 'Attachments'};
// rowsFirst.ts too: it says which rows are drawn, and its null is "all of them". A stand-in's undefined was taken for "some are left".
const REAL = /\/chat\/(outbox|sent-notes|waiting-kept|composer-refusal|cut|notOwn|bot-busy|status-line|scroll-end)(\.ts)?$|\/rowsFirst(\.ts)?$/;
let turns = 0;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);

/** The page's timers and clock in the test's hands: gives back what lets `ms` pass. (Node's own stand-in for timers loses one
 *  when another is cleared.) */
export function clock(t, start) {
  let now = 0, id = 0;
  t.mock.timers.enable({apis: ['Date'], now: start});
  const due = new Map(), real = {setTimeout, clearTimeout, setInterval, clearInterval};
  const set = (every) => (f, ms = 0) => { due.set(++id, {at: now + ms, f, every: every && ms}); return id; }, clear = (x) => void due.delete(x);
  Object.assign(globalThis, {setTimeout: set(false), setInterval: set(true), clearTimeout: clear, clearInterval: clear});
  t.after(() => Object.assign(globalThis, real));
  const to = (at) => { t.mock.timers.tick(at - now); now = at; };
  return (ms) => {
    for (const end = now + ms; ;) {
      const [next, x] = [...due].sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
      if (!x || x.at > end) return to(end);
      to(x.at);
      if (x.every) x.at += x.every; else due.delete(next);
      x.f();
    }
  };
}
/** `given`: what a stood-in name is, by name; the rest answer nothing. `stood`: a module of REAL that is stood in for too.
 *  `live`: the page has its own conversation (chat/useConversation.ts); only what that asks the server for is stood in for. */
export async function pages(t, given = {}) {
  const nothing = new Proxy(function () {}, {get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : nothing), apply: () => undefined});
  const parts = new Map(); // a component stood in for, by name: what the page draws it with is read there
  let drawnKeys = 0;
  given = {flushSync: (f) => f(), key: () => `local-${++drawnKeys}`, ...given};
  globalThis.__pages = (name) => (name in given ? given[name] : /^[A-Z][a-z]/.test(name) ? (parts.get(name) ?? parts.set(name, Object.assign(() => null, {part: name, Provider: 'provider'})).get(name)) : nothing);
  const turn = ++turns;
  const names = new Map(); // what is asked of each stood-in module
  const {transformWithOxc} = await import(pathToFileURL(vite).href);
  const code = {};
  for (const page of Object.keys(PAGES)) code[page] = (await transformWithOxc(readFileSync(new URL(`src/${page}`, app), 'utf8').replaceAll('import.meta.env', '({})'), page, {jsx: {runtime: 'automatic'}})).code;
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === 'react') return next(asData(REACT), context);
      if (name === 'react/jsx-runtime') return next(asData('export const jsx = (type, props, key) => ({type, props, key}); export const jsxs = jsx; export const Fragment = "fragment"'), context);
      if (!context.parentURL?.includes('/app/src/')) return next(name, context);
      // Each page has an outbox of its own, with all that stands on it, as a page loaded has: `page`.
      if (given.live && name === '../chat/useConversation') return next(`${name}.ts?page=${turn}`, context);
      if (name === './api' && context.parentURL.includes('/useConversation.ts')) return next(asData(['answerApproval', 'answerQuestion', 'sendMessage', 'uploadAttachment'].map((n) => `export const ${n} = (...x) => globalThis.__pages('${n}')(...x)`).join('\n')), context);
      const page = names.has(context.parentURL) ? turn : /\/chat\/[\w-]+\.ts\?page=([\d.]+)/.exec(context.parentURL)?.[1];
      if (!names.has(context.parentURL) || (REAL.test(name) && !given.stood?.includes(name))) return next(name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts${page ? `?page=${page}` : ''}` : name, context);
      const asked = names.get(context.parentURL)?.get(name) ?? [];
      return next(asData(asked.map((n) => `export const ${n} = globalThis.__pages('${n}')`).join('\n') + `\n// ${turn}`), context); // each test's own
    },
    load(url, context, next) {
      if (given.live && url.includes('/chat/useConversation.ts?')) return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url.split('?')[0]), 'utf8').replaceAll('import.meta.env.DEV', 'false'))};
      const page = Object.keys(PAGES).find((p) => url.startsWith(new URL(`src/${p}`, app).href));
      if (!page) return next(url, context);
      const js = code[page];
      const asked = new Map();
      for (const [, list, from] of js.matchAll(/^import (?:\{([^}]*)\}|\* as \w+) from ['"]([^'"]+)['"]/gm)) asked.set(from, (list ?? '').split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean));
      for (const [, as, from] of js.matchAll(/^import \* as (\w+) from ['"]([^'"]+)['"]/gm)) asked.set(from, Object.keys(given[as] ?? {}));
      names.set(url, asked);
      for (const [from, as] of [...js.matchAll(/^import \* as (\w+) from ['"]([^'"]+)['"]/gm)].map(([, a, f]) => [f, a])) if (given[as]) Object.assign(given, given[as]);
      return {format: 'module', shortCircuit: true, source: js.replace(/^export \{[^}]*\};?$/gm, '') + (new RegExp(`export function ${PAGES[page]}\\b`).test(js) ? '' : `\nexport {${PAGES[page]}}`)};
    },
  });
  t.after(() => hooks.deregister());
  const kept = new Map(), win = new EventTarget();
  const storage = {getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k)};
  Object.assign(globalThis, {
    window: Object.assign(win, {localStorage: new Proxy(storage, {ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({enumerable: true, configurable: true})}), getSelection: () => null}),
    document: Object.assign(new EventTarget(), {hidden: false, visibilityState: 'visible', querySelector: () => null}),
  });
  const {render, reset, drawnEarly} = await import('react');
  t.after(() => { reset(); for (const k of ['window', 'document', '__pages']) delete globalThis[k]; });
  const flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...Object.values(el.props ?? {}).flatMap((v) => (v && typeof v === 'object' ? flat(v) : []))]);
  const mount = async (page) => {
    const mod = await import(new URL(`src/${page}?${Math.random()}`, app).href);
    let props = {};
    const draw = (more = {}) => { props = {...props, ...more}; let tree; for (let i = 0; i < 4; i++) tree = render(() => mod[PAGES[page]](props)); const all = flat(tree); return {all, part: (name) => all.find((x) => x.type?.part === name)?.props}; };
    return {draw, kept, early: () => void drawnEarly(() => mod[PAGES[page]](props))};
  };
  /** Does leaving the page ask first? */
  const asks = () => { const e = new Event('beforeunload', {cancelable: true}); win.dispatchEvent(e); return e.defaultPrevented; };
  return {mount, asks, turn, soon: async () => { for (let i = 0; i < 30; i++) await null; }};
}
