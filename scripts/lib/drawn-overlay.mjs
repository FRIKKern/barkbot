// The menus and Settings (app/src/components/overlays/) drawn from their real code with a small stand-in React, and pressed:
// what a test needs to ask what a press does. A press goes from the button outwards as a browser's does, and a key first to
// the key handlers. Node only: no browser, so nothing here says how it looks or what a screen reader reads.
import {existsSync, readFileSync} from 'node:fs';
import {createRequire, registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';

const app = new URL('../../app/', import.meta.url), here = new URL('src/components/overlays/', app).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const nothing = new Proxy(function () {}, {get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' || k === Symbol.iterator ? undefined : nothing), apply: () => undefined});

// One component at a time is being drawn (now.at); its hooks keep their places in its own list.
const REACT = asData(`
const now = globalThis.__drawing;
const own = (make) => { const at = now.at, i = at.i++; return (at.kept[i] ??= make()); };
export const useState = (first) => { const s = own(() => ({v: typeof first === 'function' ? first() : first})); return [s.v, (n) => { s.v = typeof n === 'function' ? n(s.v) : n; }]; };
export const useRef = (first) => own(() => ({current: first}));
export const useId = () => own(() => ({id: 'id' + now.ids++})).id;
export const useEffect = () => {}, useLayoutEffect = useEffect;
export const useMemo = (f) => f(), useCallback = (f) => f, memo = (f) => f;
export const useSyncExternalStore = (_, read) => read();
export const createContext = (first) => { const c = {held: [first]}; c.Provider = {context: c}; return c; };
export const useContext = (c) => c.held.at(-1);
export const Fragment = 'fragment', flushSync = (f) => f();
`);
const jsx = (file) => asData(`export const jsx = (type, props, key) => ({type, props, key, file: ${JSON.stringify(file)}}), jsxs = jsx, Fragment = 'fragment';`);

// What lies outside the folder is stood in for, but the two that keep Theme and Text size; the dialogs with tests of their own too.
const REAL = /\/chat\/(theme|text-size)$/, AWAY = /^\.\/(VoiceDialog|NewBotDialog|ConnectApps|GetMobile|Shortcuts)$/;
const GIVEN = {
  arrange: (bots) => bots, useNotifyPermission: () => ['granted', () => {}], useHidden: () => [], useHiddenNotes: () => [], filler: (n) => 'x'.repeat(n),
  ATTACH_EVENT: 'attach', copyText: async () => (globalThis.__drawing.acts.push('clipboard'), true), askToNotify: async () => {},
  checkForUpdate: async () => (globalThis.__drawing.acts.push('asked for the build'), {state: 'current'}),
};
let graphs = 0;

/** The folder's `file`, its source changed first by `edit` ({file: (source) => source}), and what its presses did outside it. */
export async function overlays(t, edit = {}) {
  const graph = `?${++graphs}`, acts = [], drawing = (globalThis.__drawing ??= {ids: 0});
  drawing.acts = acts;
  const {transformWithOxc} = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const store = new Map(), page = {
    window: Object.assign(new EventTarget(), {innerWidth: 1040, innerHeight: 760, open: () => void acts.push('window'), dispatchEvent: (e) => (acts.push(e.type), true)}),
    document: nothing, localStorage: {getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k)},
    navigator: {userAgent: 'test', platform: 'MacIntel', clipboard: {writeText: async () => void acts.push('clipboard'), write: async () => void acts.push('clipboard')}},
    __BARKBOT_VERSION__: '1', __BARKBOT_CHANGES__: null, __given: (n) => (n in GIVEN ? GIVEN[n] : /^[A-Z][a-z]/.test(n) ? () => null : nothing),
  };
  for (const [name, value] of Object.entries(page)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, writable: true, value});
    t.after(() => (was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]));
  }
  const code = new Map();
  /** A file of the folder as plain code, and those it asks for. */
  const read = async (file) => {
    if (code.has(file)) return;
    const from = readFileSync(new URL(file, here), 'utf8'), source = edit[file]?.(from) ?? from;
    if (edit[file] && source === from) throw new Error(`the change to ${file} changed nothing`);
    code.set(file, (await transformWithOxc(source, file, {jsx: {runtime: 'automatic', development: false}})).code);
    for (const [, next] of code.get(file).matchAll(/from ['"](\.\/[^'"]+)['"]/g)) if (!AWAY.test(next)) await read(named(next));
  };
  const named = (from) => ['.tsx', '.ts'].map((x) => from.slice(2) + x).find((f) => existsSync(new URL(f, here)));
  const fileOf = (url) => (url?.startsWith(here) && url.endsWith(graph) ? url.slice(here.length, -graph.length) : null);
  const hooks = registerHooks({
    resolve(from, context, next) {
      const file = fileOf(context.parentURL);
      if (!file) return next(from, context);
      if (from === 'react' || from === 'react-dom') return next(REACT, context);
      if (from === 'react/jsx-runtime') return next(jsx(file), context);
      if (from.startsWith('./') && !AWAY.test(from)) return {url: here + named(from) + graph, shortCircuit: true};
      if (REAL.test(from)) return next(`${from}.ts`, context);
      const asked = [...code.get(file).matchAll(/import \{([^}]*)\} from ['"]([^'"]+)['"]/g)].filter(([, , x]) => x === from).flatMap(([, list]) => list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean));
      return next(asData(`${asked.map((n) => `export const ${n} = globalThis.__given('${n}');`).join('\n')}\n// ${file}${graph}`), context);
    },
    load: (url, context, next) => (fileOf(url) ? {format: 'module', shortCircuit: true, source: code.get(fileOf(url))} : next(url, context)),
  });
  t.after(() => hooks.deregister());
  /** `name` of `file` on the page with those props. */
  const mount = async (file, name, props = {}) => {
    await read(file);
    const type = (await import(here + file + graph))[name];
    return stage(drawing, {type, props, file: 'test'}, acts);
  };
  return {acts, mount, act: (what) => () => void acts.push(what)};
}

function stage(drawing, root, acts) {
  const made = new Map(), els = new Map(), shown = [];
  let all, top;
  const draw = () => {
    const seen = new Set(), fresh = [];
    all = [];
    const walk = (el, path, parent, by) => {
      if (el === null || el === undefined || typeof el === 'boolean') return;
      if (Array.isArray(el)) return el.forEach((x, i) => walk(x, `${path}/${x?.key ?? i}`, parent, by));
      if (typeof el !== 'object') return void parent?.children.push(String(el));
      // A piece of SettingsParts.tsx belongs to the file that uses it.
      const file = el.file === 'SettingsParts.tsx' ? by : el.file, kids = el.props?.children;
      if (el.type === 'fragment') return walk(kids, `${path}/f`, parent, by);
      if (el.type?.context) {
        el.type.context.held.push(el.props.value);
        walk(kids, `${path}/c`, parent, by);
        return void el.type.context.held.pop();
      }
      const at = `${path}/${el.type.name ?? el.type}`, isNew = !made.has(at);
      seen.add(at);
      if (isNew) made.set(at, {kept: []});
      if (typeof el.type === 'function') {
        drawing.at = Object.assign(made.get(at), {i: 0});
        return walk(el.type(el.props), at, parent, file);
      }
      const node = {tag: el.type, props: el.props, file, parent, children: [], at};
      all.push(node);
      parent?.children.push(node);
      if (isNew && typeof el.props.ref === 'function') fresh.push(node);
      walk(kids, at, node, by);
    };
    top = {children: [], props: {}};
    walk(root, '', top, 'test');
    for (const at of made.keys()) if (!seen.has(at)) made.delete(at);
    els.clear();
    // A hidden file field pressed from the code asks the browser for its file chooser.
    for (const node of fresh) node.props.ref({scrollIntoView: () => void shown.push(words(node)), click: () => void acts.push(node.props.type === 'file' ? 'file chooser' : 'click')});
  };
  const words = (node) => (typeof node === 'string' ? node : node.children.map(words).join(''));
  const role = (node) => node.props.role ?? node.tag;
  const label = (node) => node.props['aria-label'] ?? words(node);
  const up = function* (node) { for (let n = node; n && n !== top; n = n.parent) yield n; };
  /** Everything a person could be shown, as text. */
  const picture = () => JSON.stringify(top.children, (k, v) => (k === 'parent' || k === 'file' || k === 'at' || k === 'ref' || (k === 'children' && !Array.isArray(v)) ? undefined : k === 'props' ? {...v, children: undefined} : v));
  const send = (node, kind, more) => {
    let stopped = false;
    const e = {target: el(node), defaultPrevented: false, nativeEvent: {isComposing: false}, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { stopped = true; }, ...more};
    for (const n of up(node)) {
      n.props[kind]?.(Object.assign(e, {currentTarget: el(n)}));
      if (stopped) break;
    }
    return e;
  };
  const click = (node, detail) => { if (!node.props.disabled) send(node, 'onClick', {detail}); };
  const el = (node) => {
    if (!els.has(node)) els.set(node, {
      focus() {}, click: () => click(node, 0), contains: (x) => x === els.get(node), classList: {contains: () => false},
      closest: (q) => { for (const n of up(node)) if (q.includes(`[role=${n.props.role}]`)) return el(n); return null; },
      querySelectorAll: (q) => all.filter((n) => q.includes(`[role=${n.props.role}]`) && [...up(n)].includes(node) && n !== node).map(el),
    });
    return els.get(node);
  };
  draw();
  return {
    acts, words, role, label, picture, shown,
    all: () => all,
    find: (name, of) => all.find((n) => label(n) === name && (!of || role(n) === of)),
    /** Pressed with the pointer, or with a key while it has the focus: a button's own press by key, or what a key handler makes of it. */
    press(node, how = 'pointer') {
      if (how === 'pointer') click(node, 1);
      else {
        const e = send(node, 'onKeyDown', {key: how});
        if (node.tag === 'button' && !e.defaultPrevented) click(node, 0);
      }
      draw();
    },
    change(node, value) { node.props.onChange({target: {value}}); draw(); },
    /** The not-here lines that show: their words, and what stands right over each. */
    lines: () => all.filter((n) => /(^| )(menu|set)-note( |$)/.test(n.props.className ?? '')).map((n) => ({
      says: words(n), status: n.props.role === 'status' && n.props['aria-live'] === 'polite', over: n.parent.children[n.parent.children.indexOf(n) - 1],
    })),
  };
}
