// The conversation's hook (app/src/chat/useConversation.ts) as a mounted component, its streams and the bot's state in the
// test's hands. Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';

// Stand-in React with hook slots that keep their values, memos and effects across renders, so the hook
// runs as a mounted component: an effect runs after its render when its deps changed, its cleanup first.
export const REACT = `
  let slots = []
  let index = 0, effects = [], early = false
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  export function reset() { for (const s of slots) s?.cleanup?.(); slots = [] }
  // When a parent renders alone, release only the hooks of the children it stopped drawing.
  export function unmountChildren() { slots.splice(index).forEach((s) => s?.cleanup?.()) }
  export function render(f) { index = 0; effects = []; const out = f(); for (const run of effects) run(); return out }
  // Drawn once more with what it had, before what was set since is drawn: a drawing React may make in between.
  export function drawnEarly(f) { early = true; try { index = 0; effects = []; return f() } finally { early = false } }
  export function useState(initial) {
    const i = index++
    if (!(i in slots)) { const box = {value: typeof initial === 'function' ? initial() : initial}; box.set = (v) => { box.value = typeof v === 'function' ? v(box.value) : v }; slots[i] = box }
    const box = slots[i]
    if (!early || !('drawn' in box)) box.drawn = box.value
    return [box.drawn, box.set]
  }
  let nextId = 0
  export function useId() { return useState(() => 'id-' + ++nextId)[0] }
  export function useRef(v) { const i = index++; if (!(i in slots)) slots[i] = {current: v}; return slots[i] }
  export function useCallback(f, deps) { const i = index++; if (!(i in slots) || !same(slots[i].deps, deps)) slots[i] = {f, deps}; return slots[i].f }
  export function useMemo(f, deps) { const i = index++; if (!(i in slots) || !same(slots[i].deps, deps)) slots[i] = {value: f(), deps}; return slots[i].value }
  // How often a mounted component was told to read again.
  export let heard = 0
  export function useSyncExternalStore(listen, read) { const i = index++; if (!(i in slots)) slots[i] = {cleanup: listen(() => { heard++ })}; return read() }
  export const createContext = (value) => ({value, Provider: 'provider'}), useContext = (c) => c?.value, memo = (f) => f, Fragment = 'fragment', createElement = (type, props, ...children) => ({type, props: {...props, children}})
  // Every effect once more, as StrictMode's trial run does: a test gives its refs only after the first drawing.
  export function effectsAgain() { for (const s of slots) if (s?.run) { s.cleanup?.(); s.cleanup = s.run() } }
  export function useLayoutEffect(f, deps) { useEffect(f, deps) }
  export function useEffect(f, deps) {
    const i = index++
    const was = slots[i]
    if (was && deps && same(was.deps, deps)) return
    slots[i] = {deps, cleanup: was?.cleanup, run: f}
    effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = f() })
  }
`;
const API = 'export const answerApproval = () => { throw Error("unexpected API call") }; export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval';
export const AT = '2026-12-21T10:00:00Z';
/** `ms` of the page's time, and some for a busy machine, whose timers run late. */
export const pause = (ms) => new Promise((ok) => setTimeout(ok, ms + 250));

/** `send`, `answer`, `choose`: the transport's own, where a test sends or answers an ask. `auto` false: the test plays every stream itself.
 *  `crosses`: every message goes at once, as one does that is on its way when a turn begins (bot-busy.ts holds no one). */
export async function harness(t, {react = REACT, send = assert.fail, answer = async () => ({}), choose = assert.fail, auto = true, crosses = false} = {}) {
  const stubs = {react, './api': API};
  if (crosses) stubs['./bot-busy'] = `export * from '${new URL('../../app/src/chat/bot-busy.ts', import.meta.url)}'; export const heldBy = () => null, rest = () => 0`;
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
      if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
      return next(name, context);
    },
    load(url, context, next) {
      if (!url.split('?')[0].endsWith('/chat/useConversation.ts')) return next(url, context);
      const source = readFileSync(new URL(url.split('?')[0]), 'utf8').replaceAll('import.meta.env.DEV', 'false');
      return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source)};
    },
  });
  t.after(() => hooks.deregister());
  const frames = new Map();
  let frame = 0;
  const streams = [], db = []; // db: the stored rows, as Barkpark keeps them
  const row = (r) => new MessageEvent('message', {data: JSON.stringify(r), lastEventId: String(r.seq)});
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {localStorage: {getItem: () => null, setItem: () => {}}}),
    document: Object.assign(new EventTarget(), {hidden: false, visibilityState: 'visible'}),
    requestAnimationFrame: (f) => (frames.set(++frame, f), frame),
    cancelAnimationFrame: (id) => frames.delete(id),
    EventSource: class extends EventTarget {
      static CLOSED = 2;
      readyState = auto ? 1 : 0;
      constructor(url) {
        super(); this.url = url; streams.push(this);
        // The page's extra ask for the rows (it sets no onopen) is answered with all of them, as Barkpark does.
        if (auto) setTimeout(() => { if (!this.onopen) for (const r of [...db]) if (this.readyState !== 2) this.dispatchEvent(row(r)); }, 5);
      }
      close() { this.readyState = 2; }
    },
  });
  const {render, reset} = await import('react');
  const {useConversation} = await import(`../../app/src/chat/useConversation.ts${crosses ? '?crosses' : ''}`); // the module is kept: one of each
  (await import('../../app/src/chat/bot-busy.ts')).owed?.clear(); // a page of its own
  t.after(() => {
    reset();
    for (const k of ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventSource']) delete globalThis[k];
  });
  const transport = {events: () => '/events', send, upload: assert.fail, answer, choose};
  // The bot's state as the page's fleet stream says it (useFleet), handed to the hook.
  let state = null, session = 'session';
  // `frames` false: the page is rendered, but the browser has drawn no frame meanwhile.
  const view = ({frames: drawn = true} = {}) => {
    for (let n = 0; drawn && frames.size && n < 50; n++) { const due = [...frames.values()]; frames.clear(); due.forEach((f) => f(0)); }
    return render(() => useConversation(session, transport, state));
  };
  view();
  // The conversation's own stream: the first one opened. The browser opens it again itself after a drop, or the
  // page opens a new one once it is shut for good (`shut`).
  let main = streams[0];
  const say = (kind, more = {}) => main.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})}));
  // `keep`: the row is stored and not said: only a stream that opens hears it.
  const keep = (r) => { db.push(r); };
  const stored = (r) => { keep(r); main.dispatchEvent(row(r)); };
  const textEnds = () => say('item_completed', {native: {params: {item: {type: 'text'}}}});
  const drop = () => { main.readyState = 0; main.onerror(); };
  // The browser's own reconnect asks for the rows after the last it heard; a new stream hears all of them again.
  const reopen = () => {
    const anew = main.readyState === 2, had = [...db];
    if (anew) main = streams.findLast((s) => s.onopen);
    main.readyState = 1; main.onopen();
    if (anew) for (const r of had) main.dispatchEvent(row(r));
  };
  const shut = () => { main = streams.findLast((s) => s.onopen); main.readyState = 2; main.onerror(); };
  const pick = (id) => { session = id; view(); };
  const fleet = (s) => { state = s; return view(); };
  const replies = (h) => h.bubbles.filter((b) => b.role === 'assistant' && !b.answered).map((b) => `${b.text}${b.seq === undefined ? '' : `@${b.seq}`}`);
  const line = (h) => (h.working && !h.working.ended && !h.working.leaving ? h.working.label : null);
  if (auto) reopen();
  if (auto) stored({seq: 1, role: 'user', source_markdown: 'Tidy the folder', inserted_at: AT, metadata: {}});
  return {transport, view, say, stored, keep, row, textEnds, drop, shut, reopen, pick, fleet, replies, line, streams, db, main: () => main};
}
