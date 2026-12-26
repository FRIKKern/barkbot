// One message in one, two or three tabs, a few thousand orders of events, each from a seed (lib/tabs.mjs: the real modules,
// each tab with its own copy of localStorage and late news of the others). On a clock of its own, so a seed is always the same
// run. Whatever the order:
//  - it runs again only for an Enter over a line that says it may have been sent (`twice`), never over one that says again is safe (`safe`)
//    (where the store the tabs share does not work, a tab knows only what it has heard)
//  - the words are where they were sent, or in a box, or there again after a reload (`lost`)
//  - an Enter that sends nothing asks its person to look first, once a tab for each try of another, and once where the store does not answer (`stopped`)
//  - with one tab and a store that works, each Enter sends (`one tab`), and no line speaks of a try that is known (`a line too many`)
// None of these in any order. Two orders far out break it, 1 of 1200 of their kind (seeds 1 to 1200, 26 Dec 2026), in main 6485c7d8 and in 938c2253: known, old and not mended.
//  - seed 734 of «two or three tabs, loaded again and again»: the message runs twice (`twice` in 938c2253, `safe` in main). A tab opened just as another sends gets the words as unsent
//  - seed 923 of «a store that fails now and then»: it runs again over a line that says again is safe (`safe` in both, the same story)
// They are not in the first 40, and no exception is made for them: RUNS=1200 would be red.
// RUNS=<n> for more, from FROM, SEED=<n> for one alone with its story, MODE=<name> for one kind.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';

const real = {setTimeout, setImmediate, now: Date.now};
let clock = 1_800_000_000_000, queue = [], order = 0;
globalThis.setTimeout = (f, ms = 0) => { const t = {at: clock + Math.max(0, ms || 0), n: ++order, f}; queue.push(t); return t; };
globalThis.clearTimeout = globalThis.clearInterval = (t) => { if (t) queue = queue.filter((x) => x !== t && x.t !== t); };
globalThis.setInterval = (f, ms) => { const t = {}; const go = () => { const x = setTimeout(() => { f(); go(); }, ms); x.t = t; }; go(); return t; };
globalThis.setImmediate = (f) => setTimeout(f, 0);
Date.now = () => clock;
Object.defineProperty(performance, 'now', {value: () => clock, configurable: true}); // this-tab.ts asks how long ago a tab was loaded again
const {W, server, tab, writer, reset, close, sleep, OLD} = await import('./lib/tabs.mjs');
// Two tabs may load at once: no clock runs till both are there.
let loads = 0;
Object.defineProperty(W, 'loading', {get: () => loads > 0, set: (on) => void (loads += on ? 1 : -1)});
/** Runs the clock till `p` is done. */
async function run(p) {
  let done = false, bad;
  p.then(() => (done = true), (e) => { done = true; bad = e; });
  for (;;) {
    await new Promise(real.setImmediate);
    if (done) break;
    if (W.loading) continue;
    if (!queue.length) throw Error('nothing left to happen');
    let i = 0;
    for (let j = 1; j < queue.length; j++) if (queue[j].at < queue[i].at || (queue[j].at === queue[i].at && queue[j].n < queue[i].n)) i = j;
    const [t] = queue.splice(i, 1);
    clock = Math.max(clock, t.at);
    t.f();
  }
  if (bad) throw bad;
}
const random = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// The ids of pages, messages and drafts, in a row of random numbers of their own. How long the text of one is differs (own-draft.ts `ofPage`: a number of 1 to 5 figures), and where the
// storage is nearly full one letter decides whether a write has room. With ids that nobody chose, a seed was now and then another story.
let ids = random(0), base = 0, tale = createHash('sha256');
Object.defineProperty(crypto, 'randomUUID', {configurable: true, value: () => {
  const h = Array.from({length: 4}, () => Math.floor(ids() * 2 ** 32).toString(16).padStart(8, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[parseInt(h[16], 16) % 4]}${h.slice(17, 20)}-${h.slice(20)}`;
}});
/** An order begins: nothing is left of the one before, and the clock and the ids are its own. */
function fresh(seed) {
  reset(); queue = []; clock = 1_800_000_000_000; // how long a time is in writing counts where the storage is full
  ids = random(seed * 15485863 + 29); base = W.tabs.length; tale = createHash('sha256'); server.again = false; W.log = undefined;
  room(() => false);
}
/** `full`: whether there is no room for a write. Each write goes into the hash of the story, whole and with its ids. */
const room = (full) => void (W.quota = (k, v, t) => { const no = full(k, v, t); tale.update(`${clock} ${t.n - base} ${no} ${k} ${v}\n`); return no; });
/** A tab is named by its place in the story, not by how many were open in other orders before. */
const teller = (story) => (x) => void story.push(`${clock % 1e6} ${x.replace(/\btab (\d+)/g, (_, n) => `tab ${n - base}`)}`);
/** All of a story in one hash: what the tabs showed, each write to the storage, and what the server was asked. */
const hashed = (story) => tale.update(JSON.stringify([story, server.asked.map(({session, key, body}) => [session, key, body])])).digest('hex').slice(0, 16);
const allOf = (tales) => createHash('sha256').update(String(tales)).digest('hex').slice(0, 16);
const MAY = /may have been sent/, SAFE = /again is safe/;
const ENDS = ['ok', '500', 'refuse', 'lost', 'kept', 'silent', 'busy', 'drop'];
/** The kinds: how many tabs, and what does not work. */
const MODES = {
  'one tab': {tabs: 1}, 'one tab, loaded again and again': {tabs: 1, reload: true}, 'two or three tabs': {}, 'two or three tabs, loaded again and again': {reload: true}, 'a store that refuses': {store: 'fail'}, 'a store that is slow': {store: 'slow'}, 'only the notes\' store refuses': {store: 'notes'}, 'a store that fails now and then': {store: 'some'}, 'full storage': {full: true},
  // With OLD=<app/src/chat of the version before>: its pages and these, after each other and side by side.
  ...(OLD && {'one tab, the version before and this one': {tabs: 1, reload: true, mixed: true}, 'tabs of the version before and this one': {reload: true, mixed: true}, 'one tab, only the version before': {tabs: 1, reload: true, mixed: 'old'}, 'tabs of only the version before': {reload: true, mixed: 'old'}}),
};
async function one(mode, seed) {
  fresh(seed);
  const r = random(seed * 7919 + 13), pick = (a) => a[Math.floor(r() * a.length)], m = MODES[mode], story = [], bad = new Set();
  const say = teller(story);
  const late = pick([0, 2, 10, 40]), own = r() < 0.4, file = r() < 0.4;
  W.late = () => r() * late;
  server.again = r() < 0.5; // no answer is heard of a second try either
  server.ms = r() * 8; server.slow = r() * 10;
  const files = file ? [{id: `f${seed}`, name: 'note.txt', size: '3B', data: 'bm8='}] : [];
  const old = () => m.mixed === 'old' || (!!m.mixed && r() < 0.5);
  const tabs = [await (await tab('s0', undefined, old())).start()], words = 'the words';
  await tabs[0].type(words, structuredClone(files)); await sleep(100);
  const press = async (t, end) => {
    if (!t.box.text.includes(words)) return;
    const asked = server.asked.length, line = t.box.line, id = t.box.id; let own = 0;
    server.next = []; t.end = end;
    say(`tab ${t.n}${t.old ? ' (before)' : ''} Enter, ${end}, ${t.box.id.slice(0, 4)} [${line ?? ''}]`);
    const why = await t.enter();
    if (!t.open) return;
    own = server.asked.slice(asked).filter((x) => x.by?.tab === t.n).length;
    say(`tab ${t.n} ${why === null ? 'gone' : `back: ${why}`}`);
    if (own && ['500', 'lost', 'silent', 'drop'].includes(end)) t.unknown = true;
    if (mode === 'one tab' && why !== null && MAY.test(t.box.line ?? '') && !t.unknown) bad.add('a line too many');
    if (why !== null && !own) { (t.stops ??= []).push(why); if (!MAY.test(why)) bad.add('silent'); }
    void id;
  };
  if (r() < 0.5) { await press(tabs[0], 'refuse'); await sleep(100); }
  for (let n = m.tabs ?? (r() < 0.3 ? 3 : 2); n > 1; n--) { tabs.push(await (await tab(own ? `s${n}` : 's0', tabs[0], old())).start()); await sleep(5); }
  if (m.store) W.idbMode = (what, _tab, name) => (m.store === 'notes' ? (name === 'barkbot-tries' ? 'fail' : 'ok') : what !== 'readwrite' ? 'ok' : m.store === 'fail' ? 'fail' : m.store === 'slow' ? {late: 2500} : r() < 0.4 ? 'fail' : 'ok');
  if (m.full) { const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0), max = used(tabs[0]) + pick([0, 50, 200, 500, 1000]); room((k, v, t) => used(t) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max); }
  const all = [...tabs];
  /** The page is loaded again, now and then with its message on its way. */
  const again = async (t, at) => {
    if (r() < 0.5) { void press(t, pick(ENDS)); await sleep(r() * 25); }
    close(t); say(`tab ${t.n} closed`); await sleep(r() * 5);
    const next = await (await tab(t.session, tabs.find((x) => x.open) ?? t, old(), t.ses)).start(); // the same tab, with what it had for itself
    say(`tab ${next.n}${next.old ? ' (before)' : ''} opened: ${JSON.stringify(next.box.text)} ${next.box.id.slice(0, 4)} [${next.box.line ?? ''}]`);
    all.push(next);
    return (tabs[at] = next);
  };
  await Promise.all(tabs.map(async (t, at) => {
    await sleep(r() < 0.5 ? r() * 2 : r() * 25);
    for (let i = 0; i < (m.reload ? 7 : 4); i++) { if (m.reload && r() < 0.35) t = await again(t, at); else if (r() < 0.75) await press(t, pick(ENDS)); await sleep(r() * 60 + (r() < 0.3 ? 100 : 0)); }
  }));
  await sleep(3000);
  server.ran.forEach((x, i) => { if (!i) return; if (m.mixed && !server.ran.slice(0, i).some((y) => y.by.id === x.by.id)) return; // that one gives the same words an id of their own in another conversation
    const who = x.by.old ? ' from the version before' : ''; if (SAFE.test(x.by.line ?? '')) bad.add(`safe${who}`); else if (!MAY.test(x.by.line ?? '') && !((m.store || m.mixed) && x.unheard)) bad.add(`twice${who}`); });
  for (const t of all) {
    const stops = t.stops?.length ?? 0;
    if (m.tabs === 1 && !m.mixed && stops) bad.add('one tab');
    if (stops > (m.store ? 1 : 0) + Math.max(1, server.asked.filter((x) => x.by.tab !== t.n).length)) bad.add('stopped');
    if (!m.store && !m.full && !m.mixed && server.ran.length && t.open && t.box.text === words && !MAY.test(t.box.line ?? '')) bad.add('no line');
  }
  // The page is loaded again: are the words where they were?
  const had = tabs.some((t) => t.box.text.includes(words)), last = server.ran.length;
  for (const t of tabs) close(t);
  clock += 120_000;
  const b = await (await tab('s0', tabs.at(-1), m.mixed === 'old')).start(); await sleep(50);
  const back = b.box.text.includes(words);
  if (!last && !had) bad.add('out of sight');
  if (!last && !back) bad.add('lost');
  const double = b.box.text.split(words).length > 2;
  say(`ran ${last}, after a reload: ${JSON.stringify(b.box.text)} [${b.box.line ?? ''}]`);
  return {bad: [...bad], story, tale: hashed(story), had, back, ran: last, double};
}
const {RUNS = 40, SEED, MODE, FROM = 1} = process.env;
for (const mode of Object.keys(MODES).filter((x) => !MODE || x === MODE)) test(`${mode}: ${SEED ? `seed ${SEED}` : `${RUNS} orders`}`, async (t) => {
  const all = {}, tales = []; let n = 0, kept = 0, had = 0; const doubles = [];
  for (let seed = +(SEED ?? FROM); seed < (SEED ? +SEED + 1 : +FROM + +RUNS); seed++) {
    let got;
    await run(one(mode, seed).then((x) => (got = x)));
    n++; tales.push(got.tale); if (got.had) { had++; if (got.back) kept++; }
    if (got.double) doubles.push(seed);
    for (const b of got.bad) (all[b] ??= []).push(seed);
    if (SEED) t.diagnostic(got.story.join('\n'));
  }
  t.diagnostic(`${n} orders; words in a box at the end ${had}, there after a reload ${kept}, twice there ${doubles.length} (${doubles.slice(0, 4)}); ${JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.length])))}; as one hash ${allOf(tales)}`);
  assert.deepEqual(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, `${v.length}: seeds ${v.slice(0, 5)}`])), {});
});

// Words that are written and not sent, with a bot open in several tabs: each tab's person writes, corrects, deletes, sends, goes
// to another bot and back, loads the page again and closes it. Each word is written once, so it can be found again. In the end
// all tabs are closed and one is opened. Counted:
//  - `gone`: a word never sent and never deleted, that is in no bot's box then; `files`: the same of files
//  - `twice`: a word that stands two times in one box, at any time. Two tabs that both wrote on with it have a draft each, and both are kept: most of these
//  - `alone`: the same of a word that no two tabs had in drafts of their own at the same time: here it is the app that doubled it
//  - `unsaid` and `twiceUnsaid`: the same of `files` and `twice`, and no line ever told its person of it (`askedFor`, `TWICE_TOLD`). These are the hard rule: none, whatever else moves
//  - `untold`: a word that is `gone`, and never stood under the line that nothing is kept; `believed`: that line was not there as the last tab closed that had it in its open box
//  - `nothingKept`: a file gone that no line asks for by its name, but that stood under that line
//  - `back`: a word that was deleted where it stood, and stands in a box again
//  - `again`: a word that was sent and taken, or (`undone`) deleted in one tab while another showed it, and stands in a box at the end
//    with no line over it (`SAID`), though nobody wrote on with it in the other tab; `againSaid`, `undoneSaid`: it came with such a line
// In all kinds but `same` a tab that is opened again after it was closed is a new one. There it is that tab, loaded again, now and then with all the others in the same moment.
// Without locks (plain http that is not localhost) a page says itself that it goes, or, now and then, has no moment for that.
const WRITING = {'one tab': {tabs: 1}, 'two tabs': {tabs: 2}, 'three tabs': {tabs: 3}, 'tabs loaded again and again': {reload: true}, 'full storage': {full: true}, 'a store that is slow': {store: 'slow'}, 'a store that fails': {store: 'fail'}, 'one tab, full storage': {tabs: 1, full: true}, 'one tab, a store that is slow': {tabs: 1, store: 'slow'}, 'one tab, a store that fails': {tabs: 1, store: 'fail'}, 'one tab, no locks': {tabs: 1, reload: true, nolocks: true}, 'two tabs, no locks': {tabs: 2, reload: true, nolocks: true}, 'tabs that are loaded again and are themselves': {reload: true, same: true}};
const COUNTS = ['gone', 'files', 'twice', 'back', 'again', 'undone', 'againSaid', 'undoneSaid', 'alone', 'unsaid', 'twiceUnsaid', 'knownFault', 'nothingKept', 'untold', 'believed'];
const SAID = /\S/;
// What counts as told, for the hard rule: of a file only a line that asks for it by its name, and of words that stand twice only a line
// that says some of them were written in, or sent from, another tab, or that they may have been sent, and to look first.
const askedFor = (line = '') => [...line.matchAll(/add again: .*/g)].flatMap(([all]) => all.match(/n\d+\.txt/g) ?? []), TWICE_TOLD = /written in another tab|sent from another tab|of this was sent|may have been sent/;
/** All that the lines of one order have asked for; it hears a line, and nothing of what was sent. */
const listens = () => { const asked = new Set(); return {asked, hears: ([, {line}]) => askedFor(line).forEach((f) => asked.add(f))}; };
// KNOWN FAULT, a job of its own (SEEN-IN-CODE.md of BB-1TIL1-ROD-1356; app/src/chat/outbox.ts `left`, its `gone`), and nothing wider: the store is slow, the file was sent with no words, and the tab
// that sent it closed before the store had it, within two of the store's writes (one before it, and its own) of the moment it was picked. `open`: how long that tab stood then.
// Its silence was no slip: bfcf38b0 chose it («If it may have gone, nothing is said»). Since then it is decided that it is to be said, as it is where words stand beside the file.
const isKnownFault = ({store, sent, alone, had, open}) => store === 'slow' && !!sent && !!alone && !had && open <= 2 * 2500;
// The limits of the first 40 orders. Person and delays draw from one row of random numbers, so one write to the storage more or less makes other orders of these 40: a limit must
// have room for that. So each is the highest of 46 to 48 blocks of 40 orders (seeds from 1 up to 1840 to 1920), of main 6485c7d8 and of 938c2253, 26 Dec 2026. [lowest, highest]
// block of the two, in orders; the highest is the limit. What is not named here was 0 in every block, and is asked for with 0; but for these:
//  - `unsaid`, `twiceUnsaid`, `gone`, `untold` where there is room: lost, or twice, without a word. 0 in the first 40, whatever was measured. Farther out both versions have some, at most
//    2 in a block: `unsaid` 980, 1609 (one tab, a store that fails); `gone`, `untold` and `believed` 820 (tabs loaded again and again); `twiceUnsaid` 3 of the 1840 to 1880 orders of two tabs (main 4), 2 of three tabs, 2 of
//    tabs loaded again and again, 3 of a slow store, 4 of tabs that are themselves, 9 of two tabs with no locks. An app that loses no more can so be red after a harmless change: read the seed's story
//  - `knownFault`: 1. 6 orders where a store is slow (75, 662, 814, 933, 968, 1564) and 4 with one tab there (88, 204, 1081, 1384), never 2 in a block
//  - `untold`, `nothingKept` and `believed` with a full storage: of 938c2253 only. Main has no line that says that nothing is kept
// With a full storage the first 40 have 2 `untold` today and 11 are allowed: up to nine orders more are not seen here.
const MOST = {
  'one tab': {},
  'two tabs': {twice: [3, 12], back: [0, 1], undone: [0, 2], alone: [0, 1]},
  'three tabs': {twice: [7, 27], back: [0, 1], undone: [0, 2], alone: [0, 2]},
  'tabs loaded again and again': {twice: [3, 13], back: [0, 1], undone: [0, 1], alone: [0, 1]},
  'full storage': {gone: [14, 28], files: [0, 2], twice: [1, 10], back: [0, 1], again: [0, 1], undone: [0, 3], alone: [0, 3], unsaid: [0, 2], twiceUnsaid: [0, 7], untold: [1, 11], nothingKept: [0, 1], believed: [0, 5]},
  'a store that is slow': {files: [3, 14], twice: [6, 18], back: [0, 3], again: [0, 1], undone: [0, 2], alone: [0, 2]},
  'a store that fails': {files: [4, 15], twice: [5, 14], back: [0, 1], again: [0, 1], undone: [0, 1], alone: [0, 1]},
  'one tab, full storage': {gone: [0, 9], files: [0, 1], twice: [0, 2], back: [0, 1], alone: [0, 2], unsaid: [0, 1], twiceUnsaid: [0, 1], nothingKept: [0, 1]},
  'one tab, a store that is slow': {files: [0, 6]},
  'one tab, a store that fails': {files: [1, 10]},
  'one tab, no locks': {twice: [0, 2], back: [0, 4], undone: [0, 2], alone: [0, 2]},
  'two tabs, no locks': {twice: [2, 16], back: [0, 5], undone: [0, 3], alone: [0, 3]},
  'tabs that are loaded again and are themselves': {twice: [1, 12], back: [0, 2], undone: [0, 2], alone: [0, 1]},
};
/** Whether the line «This browser can't keep what you write.» is drawn: over the open bot's box only, and only with words in it (routes/index.tsx `unkept`, Composer.tsx `shown`). Main has none. */
const cantKeep = (t) => !!t.m.box.text.trim() && !!t.notKept?.(t.m.bot);
const notKeptOf = async (t) => { W.loading = true; try { return (await import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href)).notKept; } finally { W.loading = false; } };
async function unsent(kind, seed) {
  fresh(seed);
  const r = random(seed * 104729 + 7), pick = (a) => a[Math.floor(r() * a.length)], m = WRITING[kind], story = [];
  const say = teller(story);
  const late = pick([0, 2, 10, 40]), calm = r() < 0.5; // calm: one person, who does one thing at a time
  W.late = () => r() * late; W.nolocks = !!m.nolocks;
  server.ms = r() * 40; server.slow = r() * 10;
  let words = 0;
  const written = new Map(), deleted = new Set(), either = new Set(), twice = new Set(), back = new Set();
  const word = () => { const w = `w${++words}.`; written.set(w, clock); return w; };
  const names = (b) => [...(b?.text.match(/w\d+\./g) ?? []), ...(b?.files.map((f) => f.name) ?? [])];
  const sent = () => new Set(server.ran.flatMap((x) => [...names({text: x.content, files: []}), ...x.by.names]));
  const open = [], boxes = (t) => [t.m.box, ...Object.entries(t.drafts).filter(([b]) => b !== t.m.bot).map(([, d]) => d)];
  const began = new Map(), before = new Map(); // the drafts each box, and each draft, began from
  // A box may be filled a while after its bot was opened: what it shows then is what it began from.
  const filled = (t) => { const {id} = t.m.box; if (id && byHand.get(id) !== t.n && !began.get(`${t.n} ${t.m.bot}`)?.has(id)) begins(t); };
  // What was sent and taken or deleted, and comes into a box: with a line its person knows it from there on, without one that is what is counted.
  const silent = new Set(), told = new Set(), stood = (t) => { const went = took(); for (const w of names(t.m.box)) if ((went.has(w) || deleted.has(w)) && !wrote.has(w)) { const said = SAID.test(says(t, t.m.bot, t.m.box)); (said ? wrote : silent).add(w); if (said) told.add(w); } };
  const took = () => new Set(server.ran.filter((x) => x.by.end === 'ok').flatMap((x) => [...names({text: x.content, files: []}), ...x.by.names])), says = (t, bot, b) => `${b.line ?? ''} ${t.lost(bot, b)}`;

  // The words that two tabs had in drafts of their own at the same time, or one tab and one that was closed and has left its draft.
  const both = new Set(), met = () => { const its = [...shut.map((x) => [x.bot, x.names]), ...open.flatMap((t) => all(t).filter(([bot]) => touched.has(of(t, bot))).map(([bot, b]) => [bot, names(b)]))]; its.forEach(([bot, a], i) => its.slice(i + 1).forEach(([b2, b]) => { if (bot === b2) for (const w of a) if (b.includes(w)) both.add(w); })); };
  const {asked, hears} = listens(), tried = new Map(); // `tried`: the files that were sent
  const storeHad = new Set(), closed = new Map(); // the files the store has taken, and when each tab closed
  W.log = (t, rows) => { if (t.open) for (const x of rows.values()) for (const f of x?.files ?? []) storeHad.add(f.name); };
  const warned = new Set(), closing = new Map(); // what stood under the line that nothing is kept, and whether that line was there as the last tab closed that had it in its open box
  const warns = (t) => { if (cantKeep(t)) names(t.m.box).forEach((w) => warned.add(w)); }, closes = (t) => { warns(t); for (const w of names(t.m.box)) closing.set(w, cantKeep(t)); };
  const toldTwice = new Set(); // twice in a box with a line over it that says why
  const look = () => { met(); open.forEach(warns); open.forEach(filled); for (const t of open) all(t).forEach(hears); for (const t of open) before.set(t.m.box.id, new Set([...(before.get(t.m.box.id) ?? []), ...(began.get(`${t.n} ${t.m.bot}`) ?? [])])); for (const t of open) for (const b of boxes(t)) { const all = names(b); all.forEach((w, i) => { if (all.indexOf(w) !== i) twice.add(w), TWICE_TOLD.test(says(t, b === t.m.box ? t.m.bot : Object.keys(t.drafts).find((x) => t.drafts[x] === b), b)) && toldTwice.add(w); if (deleted.has(w)) back.add(w); }); } };
  const going = new Map();
  /** Deleted, if it stood nowhere else: in another tab, or in a message on its way, it is still there. */
  // What a person has changed, by tab and bot; and what closed tabs had of that, till its bot is opened.
  const byHand = new Map(), wrote = new Set(); // the drafts a person wrote, and the words they wrote on beside
  const touched = new Set(), of = (t, b) => `${t.n} ${b}`, all = (t) => [[t.m.bot, t.m.box], ...Object.entries(t.drafts).filter(([b]) => b !== t.m.bot)];
  let shut = [];
  const shown = (bot) => { if (m.same) return; /* what waits for its own tab is there still: `begins` takes away what came */ shut = shut.filter((x) => x.bot !== bot || clock - x.at < 60_000); }; // a page that had no moment to say that it went
  const shuts = (t) => { filled(t); closes(t); const at = m.nolocks && r() < 0.2 ? clock : -Infinity; close(t, at > 0); closed.set(t.n, clock); for (const [k, names] of going) if (k.t === t) { shut.push({bot: k.bot, names, at, ses: t.ses}); going.delete(k); } for (const [bot, b] of all(t)) if (touched.has(of(t, bot))) shut.push({bot, id: b.id, names: names(b), at, ses: t.ses}); };
  // Another tab only shows it, as it was read from here, or it is a draft this one began from: either is right.
  /** A box is filled as its bot is shown. What no other open tab shows is this tab's own; else it is that tab's, only shown here. */
  const begins = (t) => { stood(t); shut = shut.filter((x) => x.bot !== t.m.bot || !(x.names.every((w) => names(t.m.box).includes(w)) || (m.same && x.ses === t.ses))); const k = of(t, t.m.bot), id = t.m.box.id, was = !!began.get(k)?.has(id); began.set(k, new Set([...(began.get(k) ?? []), id, ...(before.get(id) ?? [])])); if (was) return; if (open.some((x) => x !== t && (byHand.get(id) === x.n || boxes(x).some((b) => b.id === id)))) touched.delete(k); else touched.add(k); };
  const remove = (t, gone) => { const from = began.get(of(t, t.m.bot)); for (const w of gone) if (shut.some((x) => !from?.has(x.id) && x.names.includes(w)) || open.some((x) => all(x).some(([bot, b]) => touched.has(of(x, bot)) && !from?.has(b.id) && names(b).includes(w)))) continue; else if (shut.some((x) => x.names.includes(w)) || open.some((x) => boxes(x).some((b) => names(b).includes(w)))) either.add(w); else if (!open.some((x) => boxes(x).some((b) => names(b).includes(w))) && ![...going.values()].some((n) => n.includes(w))) deleted.add(w); };
  const start = async (bot, ses) => { shown(bot); const t = await writer(bot, false, m.same ? ses : undefined); t.notKept = await notKeptOf(t); open.push(t); begins(t); hears([bot, t.m.box]); say(`tab ${t.n} opened, ${bot}: ${JSON.stringify(t.m.box.text)} [${t.m.box.line ?? ''}]`); return t; };
  // Emptied, an exact copy of it that another tab still shows is that tab's no more, till its person writes on.
  const copies = (t, was) => { const from = began.get(of(t, t.m.bot)); for (const x of open) if (x !== t) for (const [bot, b] of all(x)) if (bot === t.m.bot && (b.id === was.id || from?.has(b.id)) && b.text === was.text && String(b.files.map((f) => f.id)) === String(was.files.map((f) => f.id))) touched.delete(of(x, bot)); };
  const step = async (t) => {
    filled(t); all(t).forEach(hears); warns(t);
    const x = r(), box = t.m.box, has = names(box), of = box.text.split(' ').filter(Boolean);
    const mine = () => { touched.add(`${t.n} ${t.m.bot}`); names(t.m.box).forEach((w) => either.delete(w)); };
    const write = (...all) => { t.write(...all); byHand.set(t.m.box.id, t.n); const went = sent(); for (const w of names(t.m.box)) if (!silent.has(w) && (went.has(w) || [...going].some(([k, n]) => k.t !== t && n.includes(w)))) wrote.add(w); };
    // Another tab's person has written on with these words: they stay there.
    const theirs = (w) => { const from = began.get(`${t.n} ${t.m.bot}`), own = (b) => byHand.has(b.id) && !from?.has(b.id) && (b.text === undefined ? b.names : names(b)).includes(w); return shut.some(own) || open.some((x) => x !== t && boxes(x).some(own)); };
    if (x < 0.45) { const w = word(); mine(); write([box.text, w].filter(Boolean).join(' ')); say(`tab ${t.n} ${t.m.bot} writes ${w}`); }
    else if (x < 0.52) { const w = word(); mine(); write([w, box.text].filter(Boolean).join(' ')); say(`tab ${t.n} ${t.m.bot} writes ${w} first`); }
    else if (x < 0.57) { if (box.files.length > 3) return; const w = `n${++words}.txt`; written.set(w, clock); mine(); write(box.text, [...box.files, {id: `f${seed}-${words}`, name: w, size: '3B', data: 'bm8='}]); say(`tab ${t.n} ${t.m.bot} adds ${w}`); }
    else if (x < 0.63) { if (of.length < 2) return; const i = Math.floor(r() * of.length); const cut = of[i].match(/w\d+\./g) ?? []; mine(); write(of.filter((_, j) => j !== i).join(' ')); remove(t, cut); say(`tab ${t.n} ${t.m.bot} deletes ${cut}`); }
    else if (x < 0.69) { if (!has.length) return; mine(); write('', []); copies(t, box); remove(t, has); say(`tab ${t.n} ${t.m.bot} empties its box of ${has}`); }
    else if (x < 0.84) { if (!has.length) return; for (const w of has) if (theirs(w)) wrote.add(w); const end = pick(ENDS), k = {t, bot: t.m.bot}; going.set(k, has); for (const w of has) if (w.endsWith('.txt')) tried.set(w, {tab: t.n, alone: has.every((x) => x.endsWith('.txt'))}); say(`tab ${t.n} ${t.m.bot} sends ${has}, ${end}`); const n = server.ran.length; mine(); const p = t.send(end).finally(() => { going.delete(k); say(`tab ${t.n} ${end}: ${JSON.stringify(t.m.box.text)} [${t.m.box.line ?? ''}]`); }); void n; if (calm || r() < 0.5) await Promise.race([p, sleep(200)]); }
    else { const to = t.m.bot === 'ada' ? 'bo' : 'ada'; shown(to); const p = t.show(to); if (calm || r() < 0.7) await Promise.race([p, sleep(3000)]); if (!t.open) return; begins(t); say(`tab ${t.n} goes to ${to}: ${JSON.stringify(t.m.box.text)} [${t.m.box.line ?? ''}]`); }
  };
  const first = await start('ada');
  const n = m.tabs ?? pick([2, 2, 3]);
  if (r() < 0.6) { const w = word(); first.write(w); byHand.set(first.m.box.id, first.n); say(`tab ${first.n} writes ${w}`); await sleep(r() * 200); }
  while (open.length < n) { await start(r() < 0.8 ? 'ada' : 'bo'); await sleep(r() * 20); }
  if (m.store) { const some = r() < 0.5; W.idbMode = (what) => (what !== 'readwrite' ? 'ok' : m.store === 'slow' ? {late: 2500} : !some || r() < 0.4 ? 'fail' : 'ok'); }
  if (m.full) { const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0), max = used(first) + pick([0, 50, 200, 500, 1000]); room((k, v, t) => used(t) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max); }
  const turns = (calm ? 7 : 5) * n;
  const act = async (at) => {
    if (m.nolocks && r() < 0.15) await sleep(70_000);
    const t = open[at];
    if (!t) return;
    if (r() < (m.reload ? 0.3 : 0.08)) {
      const bot = t.m.bot; shuts(t); open.splice(open.indexOf(t), 1); met(); say(`tab ${t.n} closed`);
      if (m.same && calm && r() < 0.5) {
        const its = [t, ...open.splice(0)], now = []; for (const x of its) if (x !== t) shuts(x), say(`tab ${x.n} closed too`);
        await sleep(r() * 10); await Promise.all(its.map(async (x, i) => { now[i] = await start(x.m.bot, x.ses); })); open.splice(0, open.length, ...now);
      } else if (r() < 0.75 || !open.length) { await sleep(r() * 10); await start(bot, t.ses); }
    } else await step(t);
    look();
  };
  if (calm) for (let i = 0; i < turns; i++) { await sleep(150 + r() * 500); await act(Math.floor(r() * open.length)); }
  else await Promise.all(Array.from({length: n}, async (_, at) => { for (let i = 0; i < 5; i++) { await sleep(r() * 60 + (r() < 0.2 ? 150 : 0)); await act(at % Math.max(1, open.length)); } }));
  await sleep(r() < 0.5 ? r() * 50 : 3000); look();
  const last = open.map((t) => `tab ${t.n} ${t.m.bot} ${JSON.stringify(t.m.box.text)}${cantKeep(t) ? ' [not kept]' : ''}`);
  for (const t of open.splice(0)) closes(t), close(t), closed.set(t.n, clock);
  say(`all closed: ${last.join('; ')}`);
  await sleep(3000); clock += 120_000;
  const t = await start('ada'); await sleep(50); await t.show('bo'); await sleep(50); filled(t); hears([t.m.bot, t.m.box]); const bo = t.m.box.line; await t.show('ada'); await sleep(50); look(); all(t).forEach(hears);
  const seen = new Set(boxes(t).flatMap(names)), went = sent();
  const gone = [...written.keys()].filter((w) => !deleted.has(w) && !either.has(w) && !went.has(w) && !seen.has(w));
  say(`then: ada ${JSON.stringify(t.m.box.text)}, bo ${JSON.stringify(t.drafts.bo?.text ?? '')}; gone ${gone}; twice ${[...twice]}; back ${[...back]} [${t.m.box.line ?? ''}] [${t.drafts.bo?.line ?? bo ?? ''}]`);
  const file = (w) => w.endsWith('.txt'), unnamed = gone.filter((w) => file(w) && !asked.has(w)), silentFiles = unnamed.filter((w) => !warned.has(w));
  const knownFault = silentFiles.filter((w) => isKnownFault({store: m.store, sent: tried.has(w), alone: tried.get(w)?.alone, had: storeHad.has(w), open: closed.get(tried.get(w)?.tab) - written.get(w)}));
  const lines = new Map([[t.m.bot, t.m.box], ...Object.entries(t.drafts).filter(([b]) => b !== t.m.bot)].flatMap(([bot, b]) => names(b).map((w) => [w, SAID.test(says(t, bot, b))])));
  const stands = (all, said) => [...all].filter((w) => lines.get(w) === said && !wrote.has(w)), off = new Set([...deleted, ...either].filter((w) => !went.has(w)));
  const unsent = [...written.keys()].filter((w) => !deleted.has(w) && !went.has(w) && !either.has(w));
  return {story, tale: hashed(story), nothingKept: unnamed.filter((w) => warned.has(w)), untold: gone.filter((w) => !file(w) && !warned.has(w)), believed: gone.filter((w) => !file(w) && closing.get(w) === false), calm, left: unsent.filter((w) => !file(w)).length, leftFiles: unsent.filter(file).length, gone: gone.filter((w) => !file(w)), files: gone.filter(file), unsaid: silentFiles.filter((w) => !knownFault.includes(w)), knownFault, twice: [...twice], twiceUnsaid: [...twice].filter((w) => !toldTwice.has(w)), alone: [...twice].filter((w) => !both.has(w)), back: [...back], again: stands(took(), false), againSaid: [...new Set([...stands(took(), true), ...told])].filter((w) => went.has(w)), undone: stands(off, false), undoneSaid: [...new Set([...stands(off, true), ...told])].filter((w) => !went.has(w)), n: written.size};
}
for (const kind of Object.keys(WRITING).filter((x) => !MODE || `words, ${x}` === MODE)) test(`words, ${kind}: ${SEED ? `seed ${SEED}` : `${RUNS} orders`}`, async (t) => {
  const sum = {}, tales = []; let n = 0, all = 0, files = 0;
  for (let seed = +(SEED ?? FROM); seed < (SEED ? +SEED + 1 : +FROM + +RUNS); seed++) {
    let got;
    await run(unsent(kind, seed).then((x) => (got = x)));
    n++; tales.push(got.tale); all += got.left; files += got.leftFiles;
    for (const what of COUNTS) if (got[what].length) { const s = (sum[what] ??= {orders: 0, calm: 0, words: 0, seeds: []}); s.orders++; s.words += got[what].length; if (got.calm) s.calm++; if (s.seeds.length < (process.env.ALL ? 1e9 : 12)) s.seeds.push(seed + (got.calm ? 'c' : '')); }
    if (SEED) t.diagnostic(got.story.join('\n'));
  }
  t.diagnostic(`${kind}: ${n} orders, ${all} unsent words, ${files} files; ${JSON.stringify(sum)}; as one hash ${allOf(tales)}`);
  // The first 40 orders are always the same, as long as the app does the same. `againSaid` and `undoneSaid` came with a line, and have no limit.
  if (!SEED && +RUNS === 40 && +FROM === 1) {
    const over = COUNTS.filter((x) => !/Said$/.test(x)).flatMap((what) => { const most = what === 'knownFault' ? 1 : MOST[kind][what]?.[1] ?? 0, got = sum[what]?.orders ?? 0; return got > most ? [`${what}: ${got} orders, at most ${most}, seeds ${sum[what].seeds}`] : []; });
    assert.ok(!over.length, over.join('; '));
  }
});
// The known fault itself, by hand and not by seeds, which another write to the store would make other orders of. Mended in the app, the first of these is red: then ask for its line here, and take `knownFault` away.
if (!SEED && !MODE) test('KNOWN FAULT: a file sent with no words, its tab closed before a slow store had it, is gone with no word of it; its nearest neighbours are told of, or kept', async (t) => {
  // The store is at its first write as the file is picked, so the file's own waits: 2.5 s, and then 2.5 s more.
  const after = async ({words = '', send = true, stay}) => { let b; await run((async () => {
    fresh(1); W.idbMode = (what) => (what === 'readwrite' ? {late: 2500} : 'ok'); server.next = [() => new Promise(() => {})];
    const a = await writer('bo'); await sleep(50); a.write(words, [{id: 'f1', name: 'n1.txt', size: '3B', data: 'bm8='}]); await sleep(300); if (send) void a.send(); await sleep(stay); close(a); await sleep(9000);
    b = await writer('bo'); await sleep(50);
  })()); return [b.m.box.files.map((f) => f.name), b.m.box.text, askedFor(b.m.box.line), MAY.test(b.m.box.line ?? '')]; };
  assert.deepEqual(await after({stay: 600}), [[], '', [], false], 'the known fault: not met any more');
  t.diagnostic('KNOWN FAULT met: SEEN-IN-CODE.md of BB-1TIL1-ROD-1356');
  assert.deepEqual(await after({stay: 600, words: 'w1.'}), [[], 'w1.', ['n1.txt'], true], 'with words');
  assert.deepEqual(await after({stay: 600, send: false}), [[], '', ['n1.txt'], false], 'not sent');
  assert.deepEqual(await after({stay: 6000}), [['n1.txt'], '', [], true], 'the store had it');
});
if (!SEED && !MODE) test('what counts as told, and what is the known fault', () => {
  const may = 'This message had no answer from Barkpark, so it may have been sent: look in the conversation before sending it again.', again = 'Not kept, so add again: n4.txt.';
  assert.deepEqual(askedFor(may), []); assert.deepEqual(askedFor('This message was not sent.'), []); assert.deepEqual(askedFor(`This message was not sent. Not kept, so add again: n4.txt, n14.txt. Look in the conversation.`), ['n4.txt', 'n14.txt']);
  const {asked, hears} = listens(); for (const line of [may, 'This message was not sent.', again, undefined]) hears(['ada', {line}]); assert.deepEqual([...asked], ['n4.txt']);
  for (const line of [again, 'This message was not sent: the page was closed before it went. Send it again.', 'This message was not sent now: BarkBot is open in another tab.', 'It could not be stored, so nothing was sent.']) assert.doesNotMatch(line, TWICE_TOLD);
  for (const line of [may, 'Some of this was written in another tab.', 'A later version of this was sent.', 'This was sent from another tab.', 'Some of this was sent already.']) assert.match(line, TWICE_TOLD);
  const it = {store: 'slow', sent: true, alone: true, had: false, open: 5000}; assert.ok(isKnownFault(it));
  for (const other of [{store: 'fail'}, {store: undefined}, {sent: false}, {alone: false}, {had: true}, {open: 5001}, {open: NaN}]) assert.ok(!isKnownFault({...it, ...other}), JSON.stringify(other));
});
if (!SEED && !MODE) test('a seed is the same story each time, whatever ran before it', async () => {
  const told = async (f, kind, seed) => { let x; await run(f(kind, seed).then((got) => (x = got.tale))); return x; };
  for (const [f, kind] of [[unsent, 'full storage'], [unsent, 'a store that is slow'], [unsent, 'two tabs, no locks'], [unsent, 'tabs that are loaded again and are themselves'], [one, 'a store that is slow'], [one, 'full storage']]) {
    const first = await told(f, kind, 31), other = await told(one, 'a store that fails now and then', 2);
    assert.equal(await told(f, kind, 31), first, kind); assert.notEqual(other, first);
  }
});
