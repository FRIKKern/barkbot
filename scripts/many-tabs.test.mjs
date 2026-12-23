// One message in one, two or three tabs, a few thousand orders of events, each from a seed (lib/tabs.mjs: the real modules,
// each tab with its own copy of localStorage and late news of the others). On a clock of its own, so a seed is always the same
// run. Whatever the order:
//  - it runs again only for an Enter over a line that says it may have been sent (`twice`), never over one that says again is safe (`safe`)
//    (where the store the tabs share does not work, a tab knows only what it has heard)
//  - the words are where they were sent, or in a box, or there again after a reload (`lost`)
//  - an Enter that sends nothing asks its person to look first, once a tab for each try of another, and once where the store does not answer (`stopped`)
//  - with one tab and a store that works, each Enter sends (`one tab`), and no line speaks of a try that is known (`a line too many`)
// RUNS=<n> for more, SEED=<n> for one alone with its story, MODE=<name> for one kind.
import assert from 'node:assert/strict';
import {test} from 'node:test';

const real = {setTimeout, setImmediate, now: Date.now};
let clock = 1_800_000_000_000, queue = [], order = 0;
globalThis.setTimeout = (f, ms = 0) => { const t = {at: clock + Math.max(0, ms || 0), n: ++order, f}; queue.push(t); return t; };
globalThis.clearTimeout = globalThis.clearInterval = (t) => { if (t) queue = queue.filter((x) => x !== t && x.t !== t); };
globalThis.setInterval = (f, ms) => { const t = {}; const go = () => { const x = setTimeout(() => { f(); go(); }, ms); x.t = t; }; go(); return t; };
globalThis.setImmediate = (f) => setTimeout(f, 0);
Date.now = () => clock;
const {W, server, tab, reset, close, sleep, OLD} = await import('./lib/tabs.mjs');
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
const MAY = /may have been sent/, SAFE = /again is safe/;
const ENDS = ['ok', '500', 'refuse', 'lost', 'kept', 'silent', 'busy', 'drop'];
/** The kinds: how many tabs, and what does not work. */
const MODES = {
  'one tab': {tabs: 1}, 'one tab, loaded again and again': {tabs: 1, reload: true}, 'two or three tabs': {}, 'two or three tabs, loaded again and again': {reload: true}, 'a store that refuses': {store: 'fail'}, 'a store that is slow': {store: 'slow'}, 'only the notes\' store refuses': {store: 'notes'}, 'a store that fails now and then': {store: 'some'}, 'full storage': {full: true},
  // With OLD=<app/src/chat of the version before>: its pages and these, after each other and side by side.
  ...(OLD && {'one tab, the version before and this one': {tabs: 1, reload: true, mixed: true}, 'tabs of the version before and this one': {reload: true, mixed: true}, 'one tab, only the version before': {tabs: 1, reload: true, mixed: 'old'}, 'tabs of only the version before': {reload: true, mixed: 'old'}}),
};
async function one(mode, seed) {
  reset(); queue = [];
  const r = random(seed * 7919 + 13), pick = (a) => a[Math.floor(r() * a.length)], m = MODES[mode], story = [], bad = new Set();
  const say = (x) => story.push(`${clock % 1e6} ${x}`);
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
  if (m.full) { const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0), max = used(tabs[0]) + pick([0, 50, 200, 500, 1000]); W.quota = (k, v, t) => used(t) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; }
  const all = [...tabs];
  /** The page is loaded again, now and then with its message on its way. */
  const again = async (t, at) => {
    if (r() < 0.5) { void press(t, pick(ENDS)); await sleep(r() * 25); }
    close(t); say(`tab ${t.n} closed`); await sleep(r() * 5);
    const next = await (await tab(t.session, tabs.find((x) => x.open) ?? t, old())).start();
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
  return {bad: [...bad], story, had, back, ran: last, double};
}
const {RUNS = 40, SEED, MODE} = process.env;
for (const mode of Object.keys(MODES).filter((x) => !MODE || x === MODE)) test(`${mode}: ${SEED ? `seed ${SEED}` : `${RUNS} orders`}`, async (t) => {
  const all = {}; let n = 0, kept = 0, had = 0; const doubles = [];
  for (let seed = SEED ? +SEED : 1; seed <= (SEED ? +SEED : +RUNS); seed++) {
    let got;
    await run(one(mode, seed).then((x) => (got = x)));
    n++; if (got.had) { had++; if (got.back) kept++; }
    if (got.double) doubles.push(seed);
    for (const b of got.bad) (all[b] ??= []).push(seed);
    if (SEED) t.diagnostic(got.story.join('\n'));
  }
  t.diagnostic(`${n} orders; words in a box at the end ${had}, there after a reload ${kept}, twice there ${doubles.length} (${doubles.slice(0, 4)}); ${JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.length])))}`);
  assert.deepEqual(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, `${v.length}: seeds ${v.slice(0, 5)}`])), {});
});
