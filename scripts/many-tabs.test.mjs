// One message in one, two or three tabs, a few thousand orders of events, each from a seed (lib/tabs.mjs: the real modules,
// each tab with its own copy of localStorage and late news of the others). On a clock of its own, so a seed is always the same
// run. Whatever the order:
//  - it runs again only for an Enter over a line that says it may have been sent (`twice`), never over one that says again is safe (`safe`)
//    (where the store the tabs share does not work, a tab knows only what it has heard)
//  - the words are where they were sent, or in a box, or there again after a reload (`lost`)
//  - an Enter that sends nothing asks its person to look first, once a tab for each try of another, and once where the store does not answer (`stopped`)
//  - with one tab and a store that works, each Enter sends (`one tab`), and no line speaks of a try that is known (`a line too many`)
// RUNS=<n> for more (words: from FROM), SEED=<n> for one alone with its story, MODE=<name> for one kind.
import assert from 'node:assert/strict';
import {test} from 'node:test';

const real = {setTimeout, setImmediate, now: Date.now};
let clock = 1_800_000_000_000, queue = [], order = 0;
globalThis.setTimeout = (f, ms = 0) => { const t = {at: clock + Math.max(0, ms || 0), n: ++order, f}; queue.push(t); return t; };
globalThis.clearTimeout = globalThis.clearInterval = (t) => { if (t) queue = queue.filter((x) => x !== t && x.t !== t); };
globalThis.setInterval = (f, ms) => { const t = {}; const go = () => { const x = setTimeout(() => { f(); go(); }, ms); x.t = t; }; go(); return t; };
globalThis.setImmediate = (f) => setTimeout(f, 0);
Date.now = () => clock;
const {W, server, tab, writer, reset, close, sleep, OLD} = await import('./lib/tabs.mjs');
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
const {RUNS = 40, SEED, MODE, FROM = 1} = process.env;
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

// Words that are written and not sent, with a bot open in several tabs: each tab's person writes, corrects, deletes, sends, goes
// to another bot and back, loads the page again and closes it. Each word is written once, so it can be found again. In the end
// all tabs are closed and one is opened. Counted:
//  - `gone`: a word never sent and never deleted, that is in no bot's box then; `files`: the same of files
//  - `twice`: a word that stands two times in one box, at any time
//  - `back`: a word that was deleted where it stood, and stands in a box again
const WRITING = {'one tab': {tabs: 1}, 'two tabs': {tabs: 2}, 'three tabs': {tabs: 3}, 'tabs loaded again and again': {reload: true}, 'full storage': {full: true}, 'a store that is slow': {store: 'slow'}, 'a store that fails': {store: 'fail'}, 'one tab, full storage': {tabs: 1, full: true}, 'one tab, a store that is slow': {tabs: 1, store: 'slow'}, 'one tab, a store that fails': {tabs: 1, store: 'fail'}};
const MOST = {'one tab': [0, 0, 0, 0], 'two tabs': [0, 0, 0, 0], 'three tabs': [0, 0, 0, 0], 'tabs loaded again and again': [0, 0, 0, 0], 'full storage': [25, 0, 2, 0], 'a store that is slow': [0, 8, 2, 1], 'a store that fails': [0, 5, 0, 0], 'one tab, full storage': [7, 0, 0, 0], 'one tab, a store that is slow': [0, 4, 0, 0], 'one tab, a store that fails': [0, 3, 0, 0]}; // gone, files, twice, back
async function unsent(kind, seed) {
  reset(); queue = [];
  const r = random(seed * 104729 + 7), pick = (a) => a[Math.floor(r() * a.length)], m = WRITING[kind], story = [];
  const say = (x) => story.push(`${clock % 1e6} ${x}`);
  const late = pick([0, 2, 10, 40]), calm = r() < 0.5; // calm: one person, who does one thing at a time
  W.late = () => r() * late;
  server.ms = r() * 40; server.slow = r() * 10;
  let words = 0;
  const written = new Map(), deleted = new Set(), either = new Set(), twice = new Set(), back = new Set();
  const word = () => { const w = `w${++words}.`; written.set(w, clock); return w; };
  const names = (b) => [...(b?.text.match(/w\d+\./g) ?? []), ...(b?.files.map((f) => f.name) ?? [])];
  const sent = () => new Set(server.ran.flatMap((x) => [...names({text: x.content, files: []}), ...x.by.names]));
  const open = [], boxes = (t) => [t.m.box, ...Object.entries(t.drafts).filter(([b]) => b !== t.m.bot).map(([, d]) => d)];
  const began = new Map(), before = new Map(); // the drafts each box, and each draft, began from
  const look = () => { for (const t of open) before.set(t.m.box.id, new Set([...(before.get(t.m.box.id) ?? []), ...(began.get(`${t.n} ${t.m.bot}`) ?? [])])); for (const t of open) for (const b of boxes(t)) { const all = names(b); all.forEach((w, i) => { if (all.indexOf(w) !== i) twice.add(w); if (deleted.has(w)) back.add(w); }); } };
  const going = new Map();
  /** Deleted, if it stood nowhere else: in another tab, or in a message on its way, it is still there. */
  // What a person has changed, by tab and bot; and what closed tabs had of that, till its bot is opened.
  const touched = new Set(), of = (t, b) => `${t.n} ${b}`, all = (t) => [[t.m.bot, t.m.box], ...Object.entries(t.drafts).filter(([b]) => b !== t.m.bot)];
  let shut = [];
  const shown = (bot) => { shut = shut.filter((x) => x.bot !== bot); };
  const shuts = (t) => { close(t); for (const [k, names] of going) if (k.t === t) { shut.push({bot: k.bot, names}); going.delete(k); } for (const [bot, b] of all(t)) if (touched.has(of(t, bot))) shut.push({bot, id: b.id, names: names(b)}); };
  // Another tab only shows it, as it was read from here, or it is a draft this one began from: either is right.
  /** A box is filled as its bot is shown. What no other open tab shows is this tab's own; else it is that tab's, only shown here. */
  const begins = (t) => { const k = of(t, t.m.bot), id = t.m.box.id, was = !!began.get(k)?.has(id); began.set(k, new Set([...(began.get(k) ?? []), id, ...(before.get(id) ?? [])])); if (was) return; if (open.some((x) => x !== t && boxes(x).some((b) => b.id === id))) touched.delete(k); else touched.add(k); };
  const remove = (t, gone) => { const from = began.get(of(t, t.m.bot)); for (const w of gone) if (shut.some((x) => !from?.has(x.id) && x.names.includes(w)) || open.some((x) => all(x).some(([bot, b]) => touched.has(of(x, bot)) && !from?.has(b.id) && names(b).includes(w)))) continue; else if (shut.some((x) => x.names.includes(w)) || open.some((x) => boxes(x).some((b) => names(b).includes(w)))) either.add(w); else if (!open.some((x) => boxes(x).some((b) => names(b).includes(w))) && ![...going.values()].some((n) => n.includes(w))) deleted.add(w); };
  const start = async (bot) => { shown(bot); const t = await writer(bot); open.push(t); begins(t); say(`tab ${t.n} opened, ${bot}: ${JSON.stringify(t.m.box.text)} [${t.m.box.line ?? ''}]`); return t; };
  const step = async (t) => {
    const x = r(), box = t.m.box, has = names(box), of = box.text.split(' ').filter(Boolean);
    const mine = () => { touched.add(`${t.n} ${t.m.bot}`); names(t.m.box).forEach((w) => either.delete(w)); };
    if (x < 0.45) { const w = word(); mine(); t.write([box.text, w].filter(Boolean).join(' ')); say(`tab ${t.n} ${t.m.bot} writes ${w}`); }
    else if (x < 0.52) { const w = word(); mine(); t.write([w, box.text].filter(Boolean).join(' ')); say(`tab ${t.n} ${t.m.bot} writes ${w} first`); }
    else if (x < 0.57) { if (box.files.length > 3) return; const w = `n${++words}.txt`; written.set(w, clock); mine(); t.write(box.text, [...box.files, {id: `f${seed}-${words}`, name: w, size: '3B', data: 'bm8='}]); say(`tab ${t.n} ${t.m.bot} adds ${w}`); }
    else if (x < 0.63) { if (of.length < 2) return; const i = Math.floor(r() * of.length); const cut = of[i].match(/w\d+\./g) ?? []; mine(); t.write(of.filter((_, j) => j !== i).join(' ')); remove(t, cut); say(`tab ${t.n} ${t.m.bot} deletes ${cut}`); }
    else if (x < 0.69) { if (!has.length) return; mine(); t.write('', []); remove(t, has); say(`tab ${t.n} ${t.m.bot} empties its box of ${has}`); }
    else if (x < 0.84) { if (!has.length) return; const end = pick(ENDS), k = {t, bot: t.m.bot}; going.set(k, has); say(`tab ${t.n} ${t.m.bot} sends ${has}, ${end}`); const n = server.ran.length; mine(); const p = t.send(end).finally(() => { going.delete(k); say(`tab ${t.n} ${end}: ${JSON.stringify(t.m.box.text)} [${t.m.box.line ?? ''}]`); }); void n; if (calm || r() < 0.5) await Promise.race([p, sleep(200)]); }
    else { const to = t.m.bot === 'ada' ? 'bo' : 'ada'; shown(to); const p = t.show(to); if (calm || r() < 0.7) await Promise.race([p, sleep(3000)]); if (!t.open) return; begins(t); say(`tab ${t.n} goes to ${to}: ${JSON.stringify(t.m.box.text)} [${t.m.box.line ?? ''}]`); }
  };
  const first = await start('ada');
  const n = m.tabs ?? pick([2, 2, 3]);
  if (r() < 0.6) { const w = word(); first.write(w); say(`tab 0 writes ${w}`); await sleep(r() * 200); }
  while (open.length < n) { await start(r() < 0.8 ? 'ada' : 'bo'); await sleep(r() * 20); }
  if (m.store) { const some = r() < 0.5; W.idbMode = (what) => (what !== 'readwrite' ? 'ok' : m.store === 'slow' ? {late: 2500} : !some || r() < 0.4 ? 'fail' : 'ok'); }
  if (m.full) { const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0), max = used(first) + pick([0, 50, 200, 500, 1000]); W.quota = (k, v, t) => used(t) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; }
  const turns = (calm ? 7 : 5) * n;
  const act = async (at) => {
    const t = open[at];
    if (!t) return;
    if (r() < (m.reload ? 0.3 : 0.08)) {
      const bot = t.m.bot; shuts(t); open.splice(open.indexOf(t), 1); say(`tab ${t.n} closed`);
      if (r() < 0.75 || !open.length) { await sleep(r() * 10); await start(bot); }
    } else await step(t);
    look();
  };
  if (calm) for (let i = 0; i < turns; i++) { await sleep(150 + r() * 500); await act(Math.floor(r() * open.length)); }
  else await Promise.all(Array.from({length: n}, async (_, at) => { for (let i = 0; i < 5; i++) { await sleep(r() * 60 + (r() < 0.2 ? 150 : 0)); await act(at % Math.max(1, open.length)); } }));
  await sleep(r() < 0.5 ? r() * 50 : 3000); look();
  const last = open.map((t) => `${t.n} ${t.m.bot} ${JSON.stringify(t.m.box.text)}`);
  for (const t of open.splice(0)) close(t);
  say(`all closed: ${last.join('; ')}`);
  await sleep(3000); clock += 120_000;
  const t = await start('ada'); await sleep(50); await t.show('bo'); await sleep(50); await t.show('ada'); await sleep(50); look();
  const seen = new Set(boxes(t).flatMap(names)), went = sent();
  const gone = [...written.keys()].filter((w) => !deleted.has(w) && !either.has(w) && !went.has(w) && !seen.has(w));
  say(`then: ada ${JSON.stringify(t.m.box.text)}, bo ${JSON.stringify(t.drafts.bo?.text ?? '')}; gone ${gone}; twice ${[...twice]}; back ${[...back]}`);
  const file = (w) => w.endsWith('.txt');
  const unsent = [...written.keys()].filter((w) => !deleted.has(w) && !went.has(w) && !either.has(w));
  return {story, calm, left: unsent.filter((w) => !file(w)).length, leftFiles: unsent.filter(file).length, gone: gone.filter((w) => !file(w)), files: gone.filter(file), twice: [...twice], back: [...back], n: written.size};
}
for (const kind of Object.keys(WRITING).filter((x) => !MODE || `words, ${x}` === MODE)) test(`words, ${kind}: ${SEED ? `seed ${SEED}` : `${RUNS} orders`}`, async (t) => {
  const sum = {}; let n = 0, all = 0, files = 0;
  for (let seed = +(SEED ?? FROM); seed < (SEED ? +SEED + 1 : +FROM + +RUNS); seed++) {
    let got;
    await run(unsent(kind, seed).then((x) => (got = x)));
    n++; all += got.left; files += got.leftFiles;
    for (const what of ['gone', 'files', 'twice', 'back']) if (got[what].length) { const s = (sum[what] ??= {orders: 0, calm: 0, words: 0, seeds: []}); s.orders++; s.words += got[what].length; if (got.calm) s.calm++; if (s.seeds.length < (process.env.ALL ? 1e9 : 12)) s.seeds.push(seed + (got.calm ? 'c' : '')); }
    if (SEED) t.diagnostic(got.story.join('\n'));
  }
  t.diagnostic(`${kind}: ${n} orders, ${all} unsent words, ${files} files; ${JSON.stringify(sum)}`);
  // The first 40 orders are always the same: no more of them than when this was written.
  if (!SEED && +RUNS === 40 && +FROM === 1) for (const [i, what] of ['gone', 'files', 'twice', 'back'].entries()) assert.ok((sum[what]?.orders ?? 0) <= (MOST[kind]?.[i] ?? 0), `${what}: ${sum[what]?.orders} orders, seeds ${sum[what]?.seeds}`);
});
