// The page with the picture viewer open, in Node: the real routes/index.tsx (LoadedPage and Home), Viewer.tsx and Composer.tsx over the real outbox,
// draft-kept and stores of lib/tabs.mjs, drawn by a small stand-in React that holds more than one component. Shell.tsx is stood in for by what it does with the
// viewer, read from its own line there. All else the page imports answers nothing. No browser, no Barkpark.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire, registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
import {W, close, server, sleep, tab, tick} from './tabs.mjs';

const app = new URL('../../app/', import.meta.url), src = (p) => readFileSync(new URL(`src/${p}`, app), 'utf8');
const {transformWithOxc} = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const PAGES = ['routes/index.tsx', 'components/Viewer.tsx', 'components/Composer.tsx', 'components/WaitBox.tsx'];
const REAL = /^\.\.\/chat\/(outbox|draft-kept|sent-notes|waiting-kept|sent-history|own-draft|drafts|typing-on|bot-busy|composer-refusal)$/;
const code = {};
for (const p of PAGES) code[p] = (await transformWithOxc(src(p).replaceAll('import.meta.env', '({})'), p, {jsx: {runtime: 'automatic'}})).code;
const data = (js) => 'data:text/javascript,' + encodeURIComponent(js);
/** What Shell gives the viewer of what the page gives it. */
const drawn = /<Viewer key=\{`\$\{viewing\.ids\.join\(\)\} \$\{viewing\.at\}`\} viewing=\{viewing\} [^\n]*onClose=\{closeViewer\}([^\n]*)\/>\}/.exec(src('components/Shell.tsx'))?.[1];
const GIVES = [...(drawn ?? '').matchAll(/ (on\w+)=\{(on\w+)\}/g)].map(([, to, from]) => [to, from]);
assert.ok(GIVES.some(([to, from]) => to === 'onLeft' && from === 'onAboutLeft'), 'Shell.tsx draws the viewer as this file has it');

// ── React, as much of it as these components ask for ──
let at = null; // the component that is being drawn
const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const slot = (make) => { const i = at.i++; return (at.slots[i] ??= make()); };
const effect = (kind) => (f, deps) => { const s = slot(() => ({kind})); if (s.deps && deps && same(s.deps, deps)) return; s.deps = deps; s.next = f; };
const React = {
  useState(first) { const me = at, s = slot(() => ({v: typeof first === 'function' ? first() : first})); s.set ??= (v) => { const next = typeof v === 'function' ? v(s.v) : v; if (Object.is(next, s.v)) return; s.v = next; me.root.soon(); }; return [s.v, s.set]; },
  useRef: (v) => slot(() => ({current: v})),
  useMemo(f, deps) { const s = slot(() => ({})); if (!same(s.deps, deps)) s.v = f(), s.deps = deps; return s.v; },
  useCallback: (f, deps) => React.useMemo(() => f, deps),
  useEffect: effect('after'), useLayoutEffect: effect('layout'),
  useSyncExternalStore(listen, get) { const {root} = at; React.useEffect(() => listen(() => root.soon()), []); return get(); },
  useId: () => slot(() => ({id: `id-${Math.random()}`})).id,
  createContext: (v) => { const c = {v}; c.Provider = {of: c}; return c; },
  useContext(c) { for (let x = at; x; x = x.up) if (x.gives?.has(c)) return x.gives.get(c); return c.v; },
};
/** Each with its place among the others, also when one of them is not drawn. */
const flat = (x, at = '') => (Array.isArray(x) ? x.flatMap((y, i) => flat(y, `${at}.${i}`)) : x && typeof x === 'object' ? [[x, at]] : []);
function rootOf(first) {
  const root = {all: new Map(), nodes: new Map(), due: false, busy: false, stopped: false};
  const walk = (el, up, path, gives, out, seen) => {
    flat(el).forEach(([x, i]) => {
      const key = `${path}/${x.key ?? i}`, {type, props} = x;
      if (typeof type === 'function') {
        const id = `${key}:${type.name}`;
        let c = root.all.get(id);
        if (!c) root.all.set(id, (c = {root, slots: [], name: type.name, id}));
        Object.assign(c, {i: 0, up, gives}); seen.add(id);
        const was = at; at = c;
        let its; try { its = type(props); } finally { at = was; }
        walk(its, c, id, undefined, out, seen);
      } else if (type?.of) {
        const id = `${key}:gives`, c = {up, gives: new Map([[type.of, props.value]]), name: ''};
        walk(props.children, c, id, undefined, out, seen);
      } else {
        const names = []; for (let y = up; y; y = y.up) if (y.name) names.push(y.name);
        out.push({type, props, in: names, key});
        walk(props?.children, up, key, undefined, out, seen);
      }
    });
  };
  const run = (c, kind) => { for (const s of c.slots) if (s?.kind === kind && s.next) { const f = s.next; s.next = undefined; s.off?.(); s.off = f() || undefined; } };
  root.draw = () => {
    if (root.busy || root.stopped) return void (root.due = true);
    root.busy = true;
    try {
      for (let n = 0; n < 60; n++) {
        root.due = false;
        const out = [], seen = new Set();
        walk(first(), null, '', undefined, out, seen);
        // What is not drawn any more goes, the outer first.
        const gone = [...root.all.values()].filter((c) => !seen.has(c.id));
        for (const c of gone) root.all.delete(c.id);
        for (const [key, node] of root.nodes) if (!out.some((x) => x.key === key)) root.nodes.delete(key), node.ref && (node.ref.current = null);
        for (const kind of ['layout', 'after']) for (const c of gone) for (const s of c.slots) if (s?.kind === kind) s.off?.();
        for (const x of out) if (x.props?.ref) {
          const node = root.nodes.get(x.key) ?? (x.props.className === 'prompt' ? new Editor() : new Node());
          if (typeof x.props.ref !== 'function') node.ref = x.props.ref, (x.props.ref.current = node);
          root.nodes.set(x.key, node); x.node = node;
        }
        root.out = out;
        const live = [...root.all.values()].reverse();
        for (const kind of ['layout', 'after']) for (const c of live) run(c, kind);
        if (!root.due) return;
      }
      throw new Error('it is drawn without end');
    } finally { root.busy = false; }
  };
  root.soon = () => { if (root.due) return; root.due = true; if (!root.busy) queueMicrotask(() => root.due && root.draw()); };
  return root;
}
class Paragraph { constructor(...lines) { this.lines = lines; } append(...x) { this.lines.push(...x); } get text() { return this.lines.map((x) => (typeof x === 'string' ? x : '\n')).join(''); } }
class Node extends EventTarget { querySelector() { return null; } querySelectorAll() { return []; } closest() { return null; } contains() { return false; } focus() {} removeAttribute() {} setAttribute() {} }
class Editor extends Node {
  children = [];
  get innerText() { return this.children.map((p) => p.text).join('\n'); }
  set innerText(t) { this.children = t ? [new Paragraph(t)] : []; }
  replaceChildren(...x) { this.children = x; }
  append(...x) { this.children.push(...x); }
  prepend(...x) { this.children.unshift(...x); }
}
globalThis.HTMLElement ??= Node; globalThis.Element ??= Node; globalThis.Text ??= class {};
globalThis.location ??= {origin: 'http://made-up', reload() {}};

const parts = new Map(), nothing = new Proxy(function () {}, {get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' || k === Symbol.iterator ? undefined : nothing), apply: () => undefined});
const GIVEN = {
  createFileRoute: () => () => ({}), useRouter: () => ({invalidate() {}}), useUnread: () => [], useKeptUnread: () => [], useFleet: () => () => 'idle', fleetTurns: () => ({working: new Map(), ended: new Map()}),
  useDescribe: () => ({lines: {}, notes: {}, describe() {}, again() {}}), shownLine: () => '', plainLine: () => '', lastMessage: async () => ({}), computerOnline: async () => ({online: true}), DEFAULT_PREFS: {}, languageTags: {},
  voiceSaver: () => ({mount() {}, pick() {}}), renamer: () => ({}), CreateRetry: class extends Error {}, isMuted: () => true, placeholderFor: undefined, finding: () => false, useHover: () => ({on: {}, box: null, hide() {}}), QUOTE_EVENT: 'made-up:quote',
  speaking: () => false, dictated: (x) => [x], pruneTries: undefined,
};
const pageOf = (url) => (url ? PAGES.find((p) => url.startsWith(new URL(`src/${p}`, app).href)) : undefined);
globalThis.__viewerPage = (n, name) => {
  const t = W.tabs[n];
  if (name in React) return React[name];
  if (name === 'flushSync') return (f) => { const out = f(); t.root.draw(); return out; };
  if (name === 'Shell') return t.Shell;
  if (name === 'useNavigate') return () => async ({search}) => t.pick(search.bot);
  if (name === 'useConversation') return () => t.convo;
  if (GIVEN[name] !== undefined) return GIVEN[name];
  if (t.conv[name] !== undefined) return t.conv[name];
  return /^[A-Z][a-z]/.test(name) ? (parts.get(name) ?? parts.set(name, () => null).get(name)) : nothing;
};
registerHooks({
  resolve(name, c, next) {
    const page = pageOf(c.parentURL);
    if (!page) return next(name, c);
    const n = new URL(c.parentURL).searchParams.get('tab');
    if (name === 'react/jsx-runtime') return next(data('export const jsx = (type, props, key) => ({type, props, key}), jsxs = jsx, Fragment = "fragment"'), c);
    if (REAL.test(name)) return {url: new URL(`src/chat/${name.split('/').at(-1)}.ts?page=${n}`, app).href, shortCircuit: true, format: 'module'};
    const other = PAGES.find((p) => new URL(`src/${p}`, app).href === `${new URL(name.startsWith('.') ? name : './none', c.parentURL.split('?')[0]).href}.tsx`);
    if (other) return {url: new URL(`src/${other}?tab=${n}`, app).href, shortCircuit: true, format: 'module'};
    const asked = [...code[page].matchAll(/^import \{([^}]*)\} from ['"]([^'"]+)['"]/gm)].filter(([, , from]) => from === name).flatMap(([, list]) => list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean));
    return next(data(`${asked.map((x) => `export const ${x} = globalThis.__viewerPage(${n}, '${x}')`).join('\n')}\n// ${n} ${page} ${name}`), c);
  },
  load(url, c, next) {
    const page = pageOf(url);
    if (!page) return next(url, c);
    const T = `globalThis.__tabs[${new URL(url).searchParams.get('tab')}]`;
    const js = code[page].replace(/\bBroadcastChannel\b/g, 'globalThis.none').replace(/\bwindow\b/g, `${T}.win`).replace(/\bdocument\b(?=[.)])/g, `${T}.doc`).replace(/\bsetTimeout\(/g, `${T}.later(`).replace(/\bsetInterval\(/g, `${T}.every(`);
    return {format: 'module', shortCircuit: true, source: page === PAGES[0] ? `${js}\nexport {LoadedPage}` : js};
  },
});

// ── A person at the page ──
export const NAMES = {north: 'north.png', south: 'south.png', east: 'image.png'};
/** How long a store that is slow is given after each step. */
export const pace = {ms: 0};
const drawing = async (t) => { for (let i = 0; i < 4; i++) { await tick(3); if (!i && pace.ms) await sleep(pace.ms); t.root.due && t.root.draw(); } };
/** A tab is opened, or loaded again (`ses`: what it had for itself). `sends`: how each message goes, in order: 'ok', 'refuse', 'lost' (it ran, and nobody heard), or a promise of one of those. */
export async function person({ses, bot = 'ada', settle = true} = {}) {
  const t = await tab(`s-${bot}`, {ls: W.disk}, false, ses);
  t.onstorage = undefined;
  t.win = Object.assign(new Node(), {localStorage: t.ls, sessionStorage: t.ss, indexedDB: t.idb, addEventListener: t.on, removeEventListener: (k, f) => void (t.listens = t.listens.filter((x) => x[0] !== k || x[1] !== f)), getSelection: () => null, matchMedia: () => ({matches: false}), innerWidth: 1200});
  t.fire = (kind, e) => { for (const [k, f] of [...t.listens]) if (k === kind) f(e); };
  t.doc = Object.assign(new Node(), {hidden: false, body: {}, activeElement: null, hasFocus: () => false, createElement: () => new Paragraph()});
  const live = (f) => () => { if (t.open) f(); };
  t.later = (f, ms) => { const x = setTimeout(live(f), ms); if (ms > 1500) x.unref(); return x; };
  t.every = (f, ms) => { const x = setInterval(live(f), ms); x.unref(); return x; };
  const post = {events: () => '/e', upload: async () => { throw new Error('nothing is uploaded'); }, async send(session, content, refs, key) {
    const a = await server.post(session, content, refs, key);
    if (a.s === 202) return {accepted: true, key, ...(a.replay && {replay: true})};
    if (a.s === 502) return {unsure: '502', again: 'look', key};
    return {failed: 'This message was not sent (runtime unavailable). Send it again when the computer is reachable.'};
  }};
  const its = (id) => ({bubbles: [], ready: true, botState: 'idle', turn: () => ({}), picture: (ref) => `/${id}/${ref}`, send: (...x) => t.conv.useConversation(id, post, null).send(...x)});
  let open = bot;
  const BOTS = [{id: 'ada', name: 'Ada'}, {id: 'bo', name: 'Bo'}];
  const page = () => ({bots: BOTS, sessions: {ada: 's-ada', bo: 's-bo'}, botId: open, bot: open, sessionId: `s-${open}`, startedAt: null, host: {id: 'h', online: true, name: 'made-up'}, settings: {}, voice: {}, asked: open, readAt: 0});
  t.convo = its(`s-${open}`);
  t.pick = (id) => { open = id; t.convo = its(`s-${id}`); t.root.soon(); };
  t.Shell = function Shell(props) {
    const [viewing, setViewing] = React.useState(null);
    t.pickBot = props.onPickBot;
    t.view = setViewing;
    const shut = () => { setViewing(null); t.root.draw(); };
    return [props.composer, viewing && {type: t.Viewer, key: `${viewing.ids.join()} ${viewing.at}`, props: {viewing, bot: null, onClose: shut, ...Object.fromEntries(GIVES.map(([to, from]) => [to, props[from]]))}}];
  };
  const {LoadedPage} = await import(new URL(`src/routes/index.tsx?tab=${t.n}`, app).href);
  t.Viewer = (await import(new URL(`src/components/Viewer.tsx?tab=${t.n}`, app).href)).Viewer;
  t.root = rootOf(() => ({type: LoadedPage, props: {data: page()}}));
  t.root.draw();
  if (settle) await drawing(t), await sleep(5), await drawing(t);
  const box = (viewer) => t.root.out.find((x) => x.props?.className === 'prompt' && x.in.includes('Viewer') === viewer);
  const says = (viewer) => {
    const b = box(viewer), mine = t.root.out.filter((x) => x.in.includes('Viewer') === viewer);
    return b && {text: b.node.innerText, line: mine.find((x) => x.props?.role === 'alert')?.props.children ?? null};
  };
  const type = async (viewer, text, now) => { const b = box(viewer); b.node.innerText = text; b.props.onInput({currentTarget: b.node, nativeEvent: {}}); if (!now) await drawing(t), await sleep(2); else t.root.draw(); };
  const enter = async (viewer, wait = true) => { const b = box(viewer); b.props.onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: b.node}); if (wait) await drawing(t), await sleep(12), await drawing(t); };
  const me = {
    t,
    /** The bot's own box: its words, its line, and its pictures by name and which they are. */
    get box() { return {...says(false), pictures: me.pictures.map((p) => `${p.name} ${p.ref}`)}; },
    get pictures() { return [...t.root.all.values()].filter((c) => c.name === 'Composer' && !(c.up?.id ?? '').includes('Viewer')).flatMap((c) => c.slots[3].v); },
    get viewer() { return says(true) ?? null; },
    type: (text) => type(false, text), enter: (wait) => enter(false, wait),
    up: async () => {
      const b = box(false);
      b.props.onKeyDown({key: 'ArrowUp', nativeEvent: {}, preventDefault() {}, currentTarget: b.node});
      await drawing(t);
    },
    /** Pictures of a message, open at the first of these or `at`. */
    look: async (ids, at = 0) => { t.view({ids, names: ids.map((x) => NAMES[x] ?? 'image.png'), at, picture: (x) => `/${x}`}); await drawing(t); },
    /** `now`: and nothing else has a moment to run before what comes next. */
    ask: (text, now) => type(true, text, now), send: (wait) => enter(true, wait),
    step: async (i) => { t.root.out.find((x) => x.props?.['aria-label']?.startsWith(`View media ${i + 1} of`)).props.onClick(); await drawing(t); await sleep(2); },
    shut: async () => { t.root.out.find((x) => x.props?.['aria-label'] === 'Back to chat').props.onClick(); await drawing(t); await sleep(3); await drawing(t); },
    open: async (id) => { t.pick(id); await drawing(t); await sleep(5); await drawing(t); },
    rest: async (ms = 5) => { await sleep(ms); await drawing(t); },
    /** The page goes, and nothing in it has a moment more. */
    gone: (killed) => { close(t, killed); t.root.stopped = true; },
    /** Loaded again: by hand, or by itself as the code is switched. */
    again: async (killed, more = {}) => { me.gone(killed); return person({ses: t.ses, bot: open, ...more}); },
  };
  return me;
}
