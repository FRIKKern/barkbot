// Each bot's picture in the Voice window stands on the voice that bot uses (chat/voice.ts loadVoices and
// voiceHomes, drawn by VoiceDialog.tsx). The real server functions run against a stand-in Barkpark, and the
// real window is drawn by a small stand-in for React's hooks, so a press is the button's own onClick. No browser: the
// places in points, and the page end to end, are voice-window.mjs' in the behaviour run.
// Last, what saveVoice leaves a new bot when two picks on two bots overlap: one whole pick, the newest, also when the older
// one's write was given up and lands after it.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire, registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const app = new URL('../app/', import.meta.url), src = new URL('src/', app).href;
const at = (name) => pathToFileURL(createRequire(new URL('package.json', app)).resolve(name)).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const { transformWithOxc } = await import(at('vite'));
const DIALOG = `${src}components/overlays/VoiceDialog.tsx`;
const dialogCode = (await transformWithOxc(readFileSync(new URL(DIALOG), 'utf8'), 'VoiceDialog.tsx', { jsx: { runtime: 'automatic', development: false } })).code;

// The hooks of one component, kept from drawing to drawing; effects run after it, as React's do.
const R = (globalThis.__hooks = { cells: [], n: 0, effects: [], redraw: () => {} });
const REACT = asData(`const R = globalThis.__hooks;
const cell = (make) => { const i = R.n++; return R.cells[i] ??= make(); };
export const useState = (v) => { const c = cell(() => ({ v: typeof v === 'function' ? v() : v })); return [c.v, (n) => { c.v = typeof n === 'function' ? n(c.v) : n; }]; };
export const useRef = (v) => cell(() => ({ current: v }));
export const useId = () => 'id';
export const useEffect = (run, deps) => { const c = cell(() => ({})); if (!c.deps || !deps || deps.some((d, i) => d !== c.deps[i])) { c.deps = deps; R.effects.push(() => { c.off?.(); c.off = run(); }); } };
export const useLayoutEffect = () => {};
export const useSyncExternalStore = (sub, get) => { cell(() => ({ off: sub(() => {}) })); return get(); };
export const createContext = () => ({});`);
const SERVER_FN = asData(`export const createServerFn = () => ({ validator: (v) => ({ handler: (h) => async ({ data }) => { globalThis.__calls.push(data); return h({ data: v(data) }); } }) })`);
globalThis.__calls = [];
registerHooks({
  resolve(from, context, next) {
    if (from === '@tanstack/react-start') return next(SERVER_FN, context);
    if (from === '@tanstack/react-start/server-only') return next('data:text/javascript,', context);
    if (from === 'react' && context.parentURL?.startsWith(src)) return next(REACT, context);
    if (from === 'react/jsx-runtime' && context.parentURL === DIALOG) return next(at('react/jsx-runtime'), context);
    if (context.parentURL === DIALOG && ['../Composer', '../parts', './Pickers'].includes(from))
      return next(asData(`export const Icon = 'icon', FacePicture = 'picture', LanguagePicker = 'list', PICK_CHEVRON = '', fit = () => ({}), useRowFoot = () => ({ current: null });`), context);
    if (context.parentURL?.startsWith(src) && from.startsWith('.') && !/\.tsx?$/.test(from)) return next(`${from}.ts`, context);
    return next(from, context);
  },
  load(url, context, next) {
    if (url === DIALOG) return { format: 'module', shortCircuit: true, source: dialogCode };
    if (!url.startsWith(src) || !url.endsWith('.ts')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' }) };
  },
});
Object.assign(process.env, { BARKPARK_URL: 'https://voices.invalid', BARKPARK_TOKEN: 'fixture', BARKPARK_WORKSPACE: 'default', BARKPARK_PROJECT: 'default', BARKPARK_DATASET: 'production', BARKBOT_HOST_NAME: 'Test Host' });

const { homes, loadVoice, loadVoices, saveVoice } = await import(`${src}chat/voice.ts`);
const { WRITE_MS } = await import(`${src}server/bots.ts`);
const { setHidden } = await import(`${src}chat/hidden.ts`);
const { setRailOrder } = await import(`${src}chat/railOrder.ts`);
const { VoiceDialog } = await import(DIALOG);
console.warn = () => {}; // the refusals below are meant

let made = 0;
const bot = (name, more) => ({ id: `b0000000-0000-4000-8000-${String(++made).padStart(12, '0')}`, name, ...more });
const card = (voice) => ({ voice, speed: 1, language: 'Auto-detect' });
const tick = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };

/** Barkpark's prefs: `kept` by bot id or 'default'; `fails` says which "GET <id>" or "PATCH <id>" it refuses.
 *  `hold` {who, lands}: the first write to `who` is answered only by `hold.go()`, and lands 'before' that, 'then', or 'never' (refused);
 *  `hold.came` is its answer. With `hold.crosses` it goes just as the next write to `who` comes in, before that one lands.
 *  A stored value has its tag, and a PUT that names another is refused (412) when it lands; not with `tags` false, an older Barkpark.
 *  `moves`: another BarkBot server changes the default before each PUT of it lands. */
const tagOf = (value) => (value ? `"${createHash('sha256').update(JSON.stringify(Object.entries(value).sort())).digest('hex').slice(0, 32)}"` : null);
function barkpark(t, kept, fails = new Set(), hold = null, { tags = true, moves = false } = {}) {
  const asked = [];
  const no = (status, code) => Response.json({ error: { code, message: 'no' } }, { status });
  t.mock.method(globalThis, 'fetch', async (href, { method, body, headers }) => {
    const key = decodeURIComponent(new URL(href).pathname.split('/').at(-1)), who = key.replace('barkbot.voice.', '');
    asked.push(`${method} ${who}`);
    if (fails.has(`${method} ${who}`)) return no(400, 'refused');
    const answer = () => Response.json({ key, dataset: 'production', value: kept[who] ?? null }, { headers: tags && kept[who] ? { etag: tagOf(kept[who]) } : {} });
    const land = () => {
      if (moves && method === 'PUT') kept[who] = { ...card('Iris'), mark: `other ${asked.length}` };
      const now = tagOf(kept[who]), over = headers['if-match'], unset = headers['if-none-match'];
      if (tags && ((over && over !== now) || (unset && now))) return no(412, 'precondition_failed');
      const { field, item, value } = JSON.parse(body);
      kept[who] = method === 'PUT' ? value : { ...kept[who], [field]: item };
      return answer();
    };
    if (method === 'GET') return answer();
    if (hold?.who === who && !hold.go) {
      const landed = hold.lands === 'before' ? land() : null;
      return new Promise((ok) => (hold.go = () => ok((hold.came ??= landed ?? (hold.lands === 'never' ? no(400, 'refused') : land())))));
    }
    if (hold?.crosses && hold.who === who) hold.go();
    return land();
  });
  return asked;
}

const all = (node, is, found = []) => {
  if (Array.isArray(node)) node.forEach((n) => all(n, is, found));
  else if (node?.props) { if (is(node)) found.push(node); all(typeof node.type === 'function' ? node.type(node.props) : node.props.children, is, found); }
  return found;
};
const cls = (name) => (n) => n.props.className === name;
const words = (node) => (Array.isArray(node) ? node.map(words).join('') : node?.props ? words(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '');

/** The window as the page opens it for `open`, one of `bots`. */
function window_(t, bots, open, picked) {
  R.cells = []; R.effects = [];
  globalThis.__calls.length = 0;
  const props = { picked, bot: open, bots, onPick: (voice) => (w.saved = saveVoice({ data: { id: open.id, ...card(voice) } }).then(() => 'kept', () => 'refused')) };
  const draw = () => { R.n = 0; const tree = VoiceDialog(props); for (const run of R.effects.splice(0)) run(); return tree; };
  const w = {
    props,
    /** Voice by voice: who stands there (the shape says who), who a screen reader hears, and the ring. */
    see() {
      const out = {};
      for (const v of all(draw(), cls('voice'))) {
        const own = all(v, cls('voice-mark')), others = all(v, cls('voice-others')), ring = all(v, (n) => n.props.role === 'radio')[0].props['aria-checked'];
        const who = all(v, (n) => n.type === 'picture').map((p) => p.props.shape), more = all(v, cls('voice-more')).map(words);
        if (who.length || ring) out[words(all(v, cls('voice-name')))] = { who: [...who, ...more].join(' '), says: others[0]?.props['aria-label'], ring: ring || undefined, own: own.length ? true : undefined };
      }
      return out;
    },
    press: (voice) => all(draw(), (n) => n.props.role === 'radio').find((r) => words(r).startsWith(voice)).props.onClick(),
  };
  t.after(() => R.cells.forEach((c) => c.off?.()));
  return w;
}
const ada = (more) => bot('Ada', { shape: 'A', ...more }), bea = () => bot('Bea', { shape: 'B' }), cat = () => bot('Cat', { shape: 'C' });
const mine = (who = 'A') => ({ who, says: undefined, ring: true, own: true });
const theirs = (who, says) => ({ who, says: `Used by ${says}`, ring: undefined, own: undefined });

test('two bots: the other one\'s picture is on its own voice with no ring, and the window is up before the voices are read', async (t) => {
  const a = ada(), b = bea();
  barkpark(t, { [a.id]: card('Helix'), [b.id]: card('Liora') });
  const w = window_(t, [a, b], a, 'Helix');
  assert.deepEqual(w.see(), { Helix: mine() }, 'before the answer');
  await tick();
  assert.deepEqual(w.see(), { Helix: mine(), Liora: theirs('B', 'Bea') });
});

test('three bots, two on one voice: side by side; on the open bot\'s own card its picture is the first', async (t) => {
  const a = ada(), b = bea(), c = cat(), kept = { [a.id]: card('Helix'), [b.id]: card('Liora'), [c.id]: card('Liora') };
  barkpark(t, kept);
  const w = window_(t, [c, b, a], a, 'Helix');
  w.see(); await tick();
  assert.deepEqual(w.see(), { Helix: mine(), Liora: theirs('C B', 'Cat, Bea') });
  kept[b.id] = card('Helix');
  const again = window_(t, [c, b, a], a, 'Helix');
  again.see(); await tick();
  assert.deepEqual(again.see(), { Helix: { ...mine('A B'), says: 'Used by Bea' }, Liora: theirs('C', 'Cat') });
});

test('on one voice they stand as in the rail: the main bot first, then as the tiles were moved', async (t) => {
  const a = ada(), b = bea(), c = cat(), m = bot('Main', { shape: 'M', main: true });
  barkpark(t, Object.fromEntries([b, c, m].map((x) => [x.id, card('Liora')])));
  setRailOrder([c.id, b.id]);
  t.after(() => setRailOrder([]));
  const w = window_(t, [a, b, c, m], a, 'Helix');
  w.see(); await tick();
  assert.deepEqual(w.see().Liora, theirs('M C B', 'Main, Cat, Bea'));
});

test('more than fit beside Play: three pictures and the number of the rest, and how many is said', async (t) => {
  const a = ada(), many = Array.from({ length: 5 }, (_, i) => bot(`Bot ${i}`, { shape: String(i) }));
  const kept = Object.fromEntries(many.map((b) => [b.id, card('Liora')]));
  barkpark(t, kept);
  const w = window_(t, [a, ...many], a, 'Helix');
  w.see(); await tick();
  assert.deepEqual(w.see().Liora, theirs('0 1 2 +2', '5 other bots'));
  many.forEach((b) => (kept[b.id] = card('Helix')));
  const again = window_(t, [a, ...many], a, 'Helix');
  again.see(); await tick();
  assert.deepEqual(again.see(), { Helix: { ...mine('A 0 1 +3'), says: 'Used by 5 other bots' } });
});

test('a bot with no voice of its own is on the account\'s default, and on Helix when there is none', async (t) => {
  const a = ada(), b = bea(), kept = { [a.id]: card('Eve'), default: card('Luna') };
  barkpark(t, kept);
  assert.deepEqual(await loadVoices({ data: [b.id] }), { [b.id]: 'Luna' });
  kept.default = null;
  assert.deepEqual(await loadVoices({ data: [b.id] }), { [b.id]: 'Helix' });
  kept[b.id] = { voice: 'Nobody' };
  assert.deepEqual(await loadVoices({ data: [b.id] }), { [b.id]: 'Helix' });
});

test('a pick moves the open bot\'s picture and the ring at once; once kept, a bot on the default follows it and one with its own voice stays', async (t) => {
  const a = ada(), b = bea(), c = cat();
  barkpark(t, { [a.id]: card('Helix'), [b.id]: card('Liora'), default: card('Helix') });
  const w = window_(t, [a, b, c], a, 'Helix');
  w.see(); await tick();
  assert.deepEqual(w.see(), { Helix: { ...mine('A C'), says: 'Used by Cat' }, Liora: theirs('B', 'Bea') });
  w.press('Eve');
  assert.deepEqual(w.see(), { Helix: theirs('C', 'Cat'), Eve: mine(), Liora: theirs('B', 'Bea') }, 'at once');
  assert.equal(await w.saved, 'kept'); await tick();
  assert.deepEqual(w.see(), { Eve: { ...mine('A C'), says: 'Used by Cat' }, Liora: theirs('B', 'Bea') }, 'once kept');
});

test('a refused pick: the open bot\'s picture stays with the ring, no other picture moves, and the refusal still reaches the page', async (t) => {
  const a = ada(), b = bea(), c = cat();
  barkpark(t, { [a.id]: card('Helix'), [b.id]: card('Liora'), default: card('Helix') }, new Set([`PATCH ${a.id}`]));
  const w = window_(t, [a, b, c], a, 'Helix');
  w.see(); await tick();
  w.press('Eve');
  assert.equal(await w.saved, 'refused'); await tick();
  assert.deepEqual(w.see(), { Helix: theirs('C', 'Cat'), Eve: mine(), Liora: theirs('B', 'Bea') });
  // Seen from another bot, it is on the voice Barkpark holds for it, not on the refused one.
  assert.equal((await loadVoices({ data: [a.id] }))[a.id], 'Helix');
  assert.equal(homes.now()[a.id], undefined);
  await assert.rejects(saveVoice({ data: { id: a.id, ...card('Eve') } }), /before anything was written/);
});

test('a bot removed is gone from the window, and one hidden from the rail is not shown, but the open one is', async (t) => {
  const a = ada(), b = bea(), c = cat();
  barkpark(t, { [a.id]: card('Helix'), [b.id]: card('Liora'), [c.id]: card('Luna') });
  const w = window_(t, [a, b, c], a, 'Helix');
  w.see(); await tick();
  assert.deepEqual(Object.keys(w.see()).sort(), ['Helix', 'Liora', 'Luna']);
  w.props.bots = [a, c];
  assert.deepEqual(w.see(), { Helix: mine(), Luna: theirs('C', 'Cat') });
  await setHidden(c.id, true); await setHidden(a.id, true);
  assert.deepEqual(w.see(), { Helix: mine() });
});

test('one call from the page for all the other bots, none for a scene\'s; a bot whose voice could not be read is not drawn', async (t) => {
  const a = ada(), b = bea(), c = cat();
  const asked = barkpark(t, { [a.id]: card('Helix'), [b.id]: card('Liora'), [c.id]: card('Luna') }, new Set([`GET ${c.id}`]));
  const w = window_(t, [a, b, c], a, 'Helix');
  w.see(); w.see(); await tick();
  assert.deepEqual(w.see(), { Helix: mine(), Liora: theirs('B', 'Bea') });
  assert.deepEqual(globalThis.__calls, [[b.id, c.id]]);
  assert.deepEqual(asked.sort(), ['GET default', ...[b, c].map((x) => `GET ${x.id}`)].sort());
  // The default not read either: nothing is guessed for a bot that has no voice of its own.
  const d = bot('Dot');
  barkpark(t, {}, new Set(['GET default']));
  assert.deepEqual(await loadVoices({ data: [d.id, 'Oracle', 7] }), {});
  const scene = window_(t, [{ id: 'Grookie', name: 'Grookie', shape: 'G', main: true }, { id: 'Oracle', name: 'Oracle', shape: 'O' }], { id: 'Oracle', shape: 'O' }, 'Helix');
  scene.see(); await tick();
  assert.deepEqual(scene.see(), { Helix: mine('O') });
  assert.deepEqual(globalThis.__calls, []);
});

test('a read that a kept pick has overtaken is not shown, and a closed window reads nothing more', async (t) => {
  const { voiceHomes } = await import(`${src}chat/voice.ts`);
  const a = ada(), waits = [];
  const h = voiceHomes(() => new Promise((ok) => waits.push(ok)));
  const shut = h.watch([a.id]);
  h.saved(a.id, 'Eve');
  assert.equal(waits.length, 1, 'one read at a time');
  waits[0]({ [a.id]: 'Helix' }); await tick();
  assert.deepEqual(h.now(), { [a.id]: 'Eve' });
  assert.equal(waits.length, 2);
  waits[1]({ [a.id]: 'Eve' }); await tick();
  shut();
  h.saved(a.id, 'Luna'); await tick();
  assert.equal(waits.length, 2);
  assert.deepEqual(h.now(), { [a.id]: 'Luna' });
});

const LUNA = { voice: 'Luna', speed: 1.3, language: 'Danish' }, EVE = card('Eve');
const pickOn = (b, voice) => saveVoice({ data: { id: b.id, ...voice } });
/** Waits for a state, turn by turn, never by the clock; one that does not come fails the test with `what()`. */
const until = async (is, what) => {
  for (let i = 0; i < 2000; i++) { if (is()) return; await new Promise((r) => setImmediate(r)); }
  assert.fail(what());
};

/** Luna 1.3x in Danish is picked on Ada, and her first write to `who` ('own' or 'default') is held. Eve 1.0x is then picked on
 *  Bea and has its answer while Ada's is held. Then Ada's goes on, and the default comes to `last`: a new bot, Cat, opens on it. */
async function overlap(t, { who, lands, last, refuseBea = false }) {
  const a = ada(), b = bea(), c = cat(), kept = { [a.id]: card('Helix'), [b.id]: card('Helix'), default: card('Helix') };
  const hold = { who: who === 'own' ? a.id : 'default', lands };
  barkpark(t, kept, new Set(refuseBea ? [`PATCH ${b.id}`] : []), hold);
  const first = pickOn(a, LUNA);
  let answer;
  try {
    await until(() => hold.go, () => `Ada's first write to ${hold.who} never came`);
    pickOn(b, EVE).then(() => (answer = 'kept'), () => (answer = 'refused'));
    await until(() => answer, () => "Bea's pick had no answer while Ada's was held");
  } finally {
    hold.go?.();
  }
  await first; await tick();
  await until(() => kept.default.voice === last.voice, () => `the default never came to ${JSON.stringify(last)}: it is ${JSON.stringify(kept.default)}`);
  assert.deepEqual(await loadVoice({ data: c.id }), last, 'a new bot opens on one whole pick');
  assert.equal(answer, refuseBea ? 'refused' : 'kept');
  assert.deepEqual([kept[a.id], kept[b.id]], [LUNA, refuseBea ? card('Helix') : EVE], "each bot's own voice is what was picked on it");
}

test('two picks that overlap, the older one\'s default landed and its answer slow: a new bot gets the newer pick, voice, speed and language', (t) => overlap(t, { who: 'default', lands: 'before', last: EVE }));
test('two picks that overlap, the older one\'s default slow to land: a new bot still gets the newer pick', (t) => overlap(t, { who: 'default', lands: 'then', last: EVE }));
test('an older pick whose own save is slow does not take the default back from a newer one', (t) => overlap(t, { who: 'own', lands: 'then', last: EVE }));
test('control: a newer pick that was refused does not keep the older one from the default', (t) => overlap(t, { who: 'own', lands: 'then', last: LUNA, refuseBea: true }));
test('control: a default that was refused is no error of its pick, and does not keep the next one from the default', (t) => overlap(t, { who: 'default', lands: 'never', last: EVE }));

test('control: of two picks one after the other, a new bot gets the first whole, then the second whole', async (t) => {
  const a = ada(), b = bea(), c = cat(), kept = {};
  barkpark(t, kept);
  await pickOn(a, LUNA);
  assert.deepEqual(await loadVoice({ data: c.id }), LUNA);
  await pickOn(b, EVE);
  assert.deepEqual(await loadVoice({ data: c.id }), EVE);
  assert.deepEqual([kept[a.id], kept[b.id]], [LUNA, EVE]);
});

/** Luna 1.3x in Danish is picked on Ada. Barkpark takes the write of the default and does not answer, so it is given up at its bound and
 *  the pick has its answer. Then `next` is picked on Bea and is the default. Only then does Ada's land (or, with `crosses`, just as Bea's
 *  comes in). A new bot, Cat, then opens on `next`; on Luna when nothing newer was picked. `stood`: the default before all this. */
async function late(t, { stood, next, crosses = false }) {
  const a = ada(), b = bea(), c = cat(), kept = stood ? { default: stood } : {}, hold = { who: 'default', lands: 'then', crosses }, answer = {};
  barkpark(t, kept, new Set(), hold);
  const pick = async (who, voice) => {
    pickOn(who, voice).then(() => (answer[who.name] = 'kept'), (e) => (answer[who.name] = e.message));
    if (who === a) {
      await until(() => hold.go, () => "Ada's write of the default never came");
      t.mock.timers.tick(WRITE_MS);
    }
    await until(() => answer[who.name], () => `${who.name}'s pick had no answer`);
    assert.equal(answer[who.name], 'kept');
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await pick(a, LUNA);
    assert.equal(hold.came, undefined, "Ada's write was given up, and has not landed");
    assert.deepEqual(kept.default, stood);
    if (next) {
      await pick(b, next);
      assert.deepEqual(await loadVoice({ data: c.id }), next, 'the newer pick is the default');
      assert.equal(!!hold.came, crosses, "when Ada's lands");
    }
  } finally {
    t.mock.timers.reset();
    hold.go?.();
  }
  assert.ok(hold.came, "Ada's write has landed or been refused");
  assert.deepEqual(await loadVoice({ data: c.id }), next ?? LUNA, 'what a new bot opens on once the late write has come');
  assert.deepEqual([kept[a.id], kept[b.id]], [LUNA, next], "each bot's own voice is what was picked on it");
}

test('a default given up after 10 s that lands after a newer pick does not write over it', (t) => late(t, { stood: card('Helix'), next: EVE }));
test('... nor when the newer pick is the very card that was the default before both', (t) => late(t, { stood: EVE, next: EVE }));
test('... nor when there was no default before both', (t) => late(t, { next: EVE }));
test('control: one that lands between the newer pick\'s read and its write is written over by the newer pick', (t) => late(t, { stood: card('Helix'), next: EVE, crosses: true }));
test('control: one that was given up and lands late with no newer pick is the default', (t) => late(t, { stood: card('Helix') }));

test('control: a Barkpark that knows no tags keeps two picks in order, the first with no default before it', async (t) => {
  const a = ada(), b = bea(), c = cat(), kept = {};
  barkpark(t, kept, new Set(), null, { tags: false });
  await pickOn(a, LUNA);
  assert.deepEqual(await loadVoice({ data: c.id }), LUNA);
  await pickOn(b, EVE);
  assert.deepEqual(await loadVoice({ data: c.id }), EVE);
  assert.deepEqual([kept[a.id], kept[b.id]], [LUNA, EVE]);
});

test('control: a default that another server changes under each try is given up after the second, and the pick is still kept', async (t) => {
  const a = ada(), kept = { default: card('Helix') };
  const asked = barkpark(t, kept, new Set(), null, { moves: true });
  await pickOn(a, LUNA);
  const puts = asked.filter((x) => x === 'PUT default').length;
  assert.ok(puts === 1 || puts === 2, `the default was written ${puts} times`);
  assert.deepEqual(kept[a.id], LUNA);
});
