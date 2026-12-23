// Gate B (turn, H5): a recorded oracle turn replayed in ours, compared moment by moment.
// Each trace in traces/ that holds a send (and is not superseded by a re-record of its recipe on
// a newer oracle version: scripts/lib/turn-traces.mjs; each one is printed) is played into /gate-b/<trace> (the real transcript,
// composer and conversation hook, fed by app/src/server/replay.ts instead of Barkpark), and
// what appears is timed inside the page and compared with what the oracle showed.
//
//   npm run gate:b                 every turn trace; writes parity/gate-b/<trace>.json
//   npm run gate:b -- --only <trace>   one trace
//   npm run gate:b -- --ci         compare with the recorded runs, write nothing
//   --url <base> measures an app that is already running; ports are free ones per run.
//
// Cases per trace (app/src/chat/turn.ts reads the trace):
//   each oracle moment  own bubble, working line and status, the rail's Working and its Unread
//                       dot, each label, each reply bubble, "replied":
//                       ours shows the same kind, in the same order, within ±150 ms (the
//                       oracle's own spread between runs: "replied" 0–101 ms after the reply);
//                       a label also says the same words; the own bubble may come sooner (the oracle's comes
//                       0.3 s after Enter, before its send is answered: a wait nobody needs)
//   nothing extra       ours shows no moment the oracle did not
//   window focus        the page's window has focus as the oracle's had (CDP focus emulation, as
//                       scripts/behaviour.mjs uses): none where the trace's tile gained the Unread
//                       dot, focus everywhere else, so a dot the oracle did not show is an extra
//   timing              ours is counted from the arrival that caused each moment (uiTime below):
//                       what the UI adds is judged, the stand-in server's own lateness is not
//   history             after the turn the stream drops and reconnects; the stored rows it
//                       replays (Barkpark's shape, server/replay.ts) leave the same bubbles
//   budgets (QUALITY.md) composer clears in 1 frame; focus stays in Prompt; working line gone
//                       ≤ 250 ms after the reply (450 on a hosted runner); own bubble ≤ 440 ms and working line ≤ 2 s
//                       where the oracle's own bubble and row met them (else the network or the
//                       bot, not the UI); each one not judged is printed with the oracle's time
// A run with zero cases fails. A pass count lower than the recorded one fails (--accept records it).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { connect } from './oracle/cdp.mjs';
import { RECIPES as recipes } from './oracle/recipes.mjs';
import { path } from './lib/data.mjs';
import { turnTraces } from './lib/turn-traces.mjs';
import { hostedNote, isHosted, sharedKeys, workingLineLimit } from './lib/gate-b-hosted.mjs';
import { gateArgs } from './lib/gate-args.mjs';
import { named } from './lib/spawn-named.mjs';
import { pageFocus } from './lib/page-focus.mjs';
import { CHROME, chromeArgs } from './lib/chrome-launch.mjs';
import { oracleTurn, replayScript, stateScript, filler, awayAtReply } from '../app/src/chat/turn.ts';
import { assertBrowserAllowed } from './lib/no-browser.mjs';

// Read strictly, before the app or Chrome starts: an unknown or valueless flag exits 2 (lib/gate-args.mjs).
const { opt, has } = gateArgs(process.argv.slice(2), { name: 'node scripts/gate-b.mjs', flags: ['ci', 'accept'], values: ['only', 'url', 'dump', 'shape'], numbers: ['port', 'chrome-port', 'show'] });
const ACCEPT = has('accept');
const CI = has('ci');
const HOSTED = isHosted(), LINE = workingLineLimit(HOSTED);
if (CI && ACCEPT) { console.error('Gate B: --accept requires a recording run without --ci'); process.exit(2); }
const W = 150; // ms either side of the oracle's moment
const FRAME = 1000 / 60;
assertBrowserAllowed();   // never on a machine marked no-browser (the Studio); before anything starts
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const APP_PORT = Number(opt('port')) || await freePort(), CHROME_PORT = Number(opt('chrome-port')) || await freePort();
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if (await fn()) return; } catch {} await wait(100); }
  throw new Error(`timed out waiting for ${what}`);
}

// A turn trace is one whose recipe sends a message.
const ONLY = opt('only');
// The host the replay plays (app/src/chat/turn.ts, Shape): `items` is what a registered claude host
// sends since Barkpark #25471 (1c4a128565). --shape legacy plays the older host; it compares only.
// Only the two shapes: any other value (a typo like legasy) quietly played items as if legacy were compared.
if (opt('shape') !== null && !['items', 'legacy'].includes(opt('shape'))) { console.error(`Gate B: --shape takes items or legacy, not ${JSON.stringify(opt('shape'))}`); process.exit(2); }
const SHAPE = opt('shape') ?? 'items';
if (SHAPE !== 'items' && !CI) { console.error('Gate B: --shape legacy compares only; add --ci'); process.exit(2); }
const all = turnTraces();
if (all.unversioned.length) { console.error(`Gate B: ${all.unversioned.map((t) => t.id).join(', ')} name${all.unversioned.length > 1 ? '' : 's'} no oracle_version: nothing says which oracle was recorded. Re-record (scripts/oracle/record.mjs writes it)`); process.exit(1); }
const notJudged = all.superseded.map(({ trace, by }) => `Gate B · ${trace.id} · not judged: recorded on ${trace.oracle_version}, superseded by ${by.map((t) => t.id).join(', ')} (${by[0].oracle_version})`);
const old = all.superseded.find(({ trace }) => trace.id === ONLY);
if (old) { console.error(`Gate B: ${ONLY} is superseded by ${old.by.map((t) => t.id).join(', ')} (oracle ${old.by[0].oracle_version}); it is not judged`); process.exit(1); }
const traces = all.judged.filter((t) => !ONLY || t.id === ONLY);
// With --only, the filter matched nothing (a typo, or a trace Gate B does not judge), not an empty traces/: say which.
if (!traces.length) { console.error(ONLY ? `Gate B: --only ${ONLY} names no judged turn in traces/: nothing to compare is a failure` : 'Gate B: no recorded turns in traces/: nothing to compare is a failure'); process.exit(1); }

const PROFILE = path('.cache', `gate-b-chrome-${CHROME_PORT}`); // one Chrome profile per run
const kids = [];
const stop = () => kids.forEach((k) => { try { k.kill('SIGTERM'); } catch {} });
process.on('exit', () => { stop(); try { rmSync(PROFILE, { recursive: true, force: true }); } catch {} });
process.on('SIGINT', () => process.exit(130));
// A cancelled CI job or a timeout wrapper sends SIGTERM: exit through the handler above too, so the app,
// headless Chrome and its .cache profile go with it (Ctrl-C alone did before).
process.on('SIGTERM', () => process.exit(143));

// One trailing slash off --url, so http://localhost:3170/ does not ask for //gate/… (a 404 read as 'no scene yet').
let base = opt('url')?.replace(/\/$/, '') ?? null;
if (!base) {
  base = `http://localhost:${APP_PORT}`;
  if (await fetch(base).then(() => true, () => false)) { console.error(`Gate B: port ${APP_PORT} is already in use. Pass another --port, or --url.`); process.exit(1); }
  const app = named(spawn('pnpm', ['-s', 'dev', '--port', String(APP_PORT), '--strictPort'], { cwd: path('app'), stdio: ['ignore', 'pipe', 'pipe'] }), 'Gate B', 'no pnpm on PATH (install it, or pass --url to measure an app that is already running)');
  kids.push(app);
  let log = '';
  app.stdout.on('data', (d) => (log += d)); app.stderr.on('data', (d) => (log += d));
  app.on('exit', (c) => { if (c) console.error(log.slice(-2000)); });
  await until(async () => (await fetch(base)).status > 0, 90000, `the app on ${base}`);
}
mkdirSync(PROFILE, { recursive: true });
const chrome = named(spawn(CHROME, chromeArgs({ port: CHROME_PORT, profile: PROFILE }, '--window-size=1040,760', 'about:blank'), { stdio: 'ignore' }), 'Gate B', `no Chrome at ${CHROME} (set CHROME)`);
kids.push(chrome);
await until(async () => (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).ok, 15000, 'headless Chrome');
const page = await connect(undefined, CHROME_PORT);
const giveFocus = pageFocus(page);

// Runs inside the page, in the same evaluate as the Enter press: every moment ours shows,
// timed by performance.now() from the keydown, read by a MutationObserver as the DOM changes.
function armAndSend() {
  const prompt = document.querySelector('[role=textbox][aria-label=Prompt]');
  const tx = document.querySelector('.transcript');
  const read = () => ({
    empty: !prompt.textContent.trim(),
    user: [...tx.querySelectorAll('[role=article] [data-role=user]')].map((b) => (b.querySelector('.bubble-text') ?? b).textContent.trim().length),
    assistant: [...tx.querySelectorAll('[role=article] [data-role=assistant]')].map((b) => (b.querySelector('.bubble-text') ?? b).textContent.trim().length),
    working: !!tx.querySelector('.working'),
    leaving: tx.querySelector('.working.leaving') ? parseFloat(getComputedStyle(tx.querySelector('.working.leaving')).transitionDuration) * 1000 : null,
    label: tx.querySelector('.working .work-label')?.textContent.trim() ?? '',
    status: tx.querySelector('[role=status]')?.textContent.trim() ?? '',
    focus: document.activeElement === prompt,
    rail: [...document.querySelectorAll('.rail-tile[aria-label]')].some((b) => b.getAttribute('aria-label').split(', ').includes('Working')),
    unread: [...document.querySelectorAll('.rail-tile[aria-label]')].some((b) => b.getAttribute('aria-label').split(', ').includes('Unread activity')),
    window: document.hasFocus(),
  });
  const log = [];
  let was = read();
  const t0 = performance.now();
  const at = () => Math.round((performance.now() - t0) * 10) / 10;
  const look = () => {
    const now = read(), t = at();
    if (now.empty && !was.empty) log.push({ kind: 'clear', t });
    for (let i = was.user.length; i < now.user.length; i++) log.push({ kind: 'user', t, len: now.user[i] });
    if (now.working && !was.working) log.push({ kind: 'working', t });
    // Gone = its exit has played out (leaving + its own transition), not when React drops the node.
    if (now.leaving !== null && was.leaving === null) log.push({ kind: 'working-gone', t: Math.round((t + now.leaving) * 10) / 10 });
    if (!now.working && was.working && was.leaving === null) log.push({ kind: 'working-gone', t });
    if (now.label && now.label !== was.label) log.push({ kind: /^Typing/.test(now.label) ? 'label:typing' : 'label:status', t, text: now.label });
    for (let i = was.assistant.length; i < now.assistant.length; i++) log.push({ kind: 'assistant', t, len: now.assistant[i] });
    if (now.status !== was.status && / is working$/.test(now.status)) log.push({ kind: 'status:working', t });
    if (now.status !== was.status && / replied$/.test(now.status)) log.push({ kind: 'status:replied', t });
    if (now.rail && !was.rail) log.push({ kind: 'rail:working', t });
    if (now.unread && !was.unread) log.push({ kind: 'rail:unread', t });
    if (now.window !== was.window) log.push({ kind: 'window', t });
    if (!now.focus && was.focus) log.push({ kind: 'blur', t });
    was = now;
  };
  const mo = new MutationObserver(look);
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  prompt.addEventListener('blur', look);
  const arrivals = () => (window.__arrivals ?? []).filter((a) => a.t >= t0).map((a) => ({ ...a, t: Math.round((a.t - t0) * 10) / 10 }));
  addEventListener('focus', look); addEventListener('blur', look);
  window.__gateB = { log, window: was.window, stop: () => { mo.disconnect(); look(); return { log, focus: document.activeElement === prompt, window: was.window, arrivals: arrivals() }; } };
  prompt.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
  return true;
}

function compare(oracle, ours, focusAtEnd, skipped = []) {
  const cases = [];
  const nth = (list, kind, k) => list.filter((m) => m.kind === kind)[k];
  const matched = [];
  oracle.forEach((m) => {
    const k = oracle.filter((x) => x.kind === m.kind).indexOf(m);
    const o = nth(ours, m.kind, k);
    const key = `${m.kind}#${k + 1}`;
    if (!o) { cases.push({ key, pass: false, oracle: m.t, why: 'ours never shows it' }); return; }
    const lag = Math.round(o.t - m.t);
    const why = [];
    if (Math.abs(lag) > W && !(m.kind === 'user' && lag < 0)) why.push(`${lag > 0 ? 'late' : 'early'} by ${Math.abs(lag)} ms`);
    if (m.len !== undefined && o.len !== m.len) why.push(`${o.len} characters, oracle ${m.len} (bubbles grouped differently)`);
    // A label is its words: the right moment saying the wrong thing is a miss (UI labels, not
    // conversation text, O2).
    if (m.text !== undefined && o.text !== m.text) why.push(`says "${o.text}", the oracle "${m.text}"`);
    // Order: nothing the oracle showed strictly earlier may come later in ours.
    const before = matched.filter((x) => x.m.t < m.t && x.o.t > o.t);
    if (before.length) why.push(`out of order: after ${before.map((x) => x.key).join(', ')}`);
    matched.push({ key, m, o });
    cases.push({ key, pass: !why.length, oracle: m.t, ours: o.t, lag, why: why.join('; ') || undefined });
  });
  const counted = new Set(['user', 'working', 'label:status', 'label:typing', 'assistant', 'status:working', 'status:replied', 'rail:working', 'rail:unread']);
  const extra = ours.filter((o) => counted.has(o.kind) && !matched.some((x) => x.o === o));
  cases.push({ key: 'nothing extra', pass: !extra.length, why: extra.length ? extra.map((o) => `${o.kind}${o.text ? ` "${o.text}"` : ''} at ${o.t}`).join(', ') : undefined });

  const first = (list, kind) => list.find((m) => m.kind === kind);
  // A budget is judged only where the oracle itself meets it; a skip is printed, never silent.
  // budget() is the clock: its value and limit are ms, so its case carries clock: true, the one place
  // that tag is set. A hosted drop calls a flip runner timing only when it is tagged AND its key is in
  // lib/gate-b-hosted.mjs CLOCKS, never from the key's wording. A budget that is not a clock pushes its
  // own case, untagged; check.mjs keeps CLOCKS equal to the keys called here.
  const budget = (key, value, limit, applies = true, oracleAt) => {
    if (!applies) return skipped.push(`${key}: not judged, the oracle's own is ${oracleAt} ms`);
    cases.push({ key, clock: true, pass: value !== undefined && value <= limit, ours: value, why: value === undefined ? 'never happened' : value > limit ? `${Math.round(value)} ms > ${Math.round(limit)} ms` : undefined });
  };
  budget('budget: composer clears in 1 frame', first(ours, 'clear')?.t, FRAME);
  cases.push({ key: 'budget: focus stays in Prompt', pass: focusAtEnd && !first(ours, 'blur'), why: focusAtEnd && !first(ours, 'blur') ? undefined : 'focus left Prompt' });
  const lastReply = ours.filter((o) => o.kind === 'assistant').at(-1), gone = ours.filter((o) => o.kind === 'working-gone').at(-1);
  budget('budget: working line gone ≤ 250 ms after the reply', lastReply && gone && gone.t >= lastReply.t ? gone.t - lastReply.t : undefined, LINE.ms);
  const oracleUser = first(oracle, 'user')?.t, oracleRow = first(oracle, 'working')?.t;
  budget('budget: own bubble ≤ 440 ms', first(ours, 'user')?.t, 440, (oracleUser ?? Infinity) <= 440, oracleUser);
  // Like with like: the oracle's own row, not its run start (storage: "is working" at 1235 ms,
  // the row with the rail's Working at 2014 ms, so the oracle misses this budget there itself).
  budget('budget: working line ≤ 2.0 s', first(ours, 'working')?.t, 2000, (oracleRow ?? Infinity) <= 2000, oracleRow);
  return cases;
}

// One replayed turn: type, send, wait for the turn and the reconnect after it, read the page.
async function play(trace, sent) {
  const { milestones } = oracleTurn(trace);
  const [w, h, dpr] = trace.viewport;
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  // The window's focus, as the oracle's was when the reply landed (header: window focus).
  const away = awayAtReply(milestones);
  await giveFocus(!away);
  await page.send('Page.navigate', { url: `${base}/gate-b/${trace.id}?shape=${SHAPE}` });
  await until(() => page.evaluate(() => document.readyState === 'complete' && document.querySelector('[data-gate-b]')?.dataset.gateB === 'ready' && document.fonts.status === 'loaded'), 30000, `/gate-b/${trace.id}`);
  const run = await page.evaluate(() => document.querySelector('[data-gate-b]').dataset.run);
  // The draft: placeholder words of the sent message's length (O2), typed as an input event.
  await page.evaluate((text) => { const p = document.querySelector('[role=textbox][aria-label=Prompt]'); p.focus(); document.execCommand('insertText', false, text); }, filler(sent));
  await until(() => page.evaluate(() => !!document.querySelector('button[aria-label="Send message"]')), 5000, 'the draft');
  await page.evaluate(armAndSend);
  await wait(Math.max(...milestones.map((m) => m.t)) + 1500);
  // After the turn the replay drops the stream; the browser reconnects and gets the stored rows.
  const status = async () => (await fetch(`${base}/api/gate-b/${trace.id}?run=${run}&status`)).json().catch(() => null);
  await until(async () => (await status())?.connects >= 2, 5000, 'the reconnect').catch(() => {});
  await wait(500);
  const { log, focus, arrivals, window: focusAtEnd } = await page.evaluate(() => window.__gateB.stop());
  const focusAtSend = await page.evaluate(() => window.__gateB.window);
  // Held for the whole turn, or the Unread case (and "nothing extra") judged another window.
  const windowHeld = focusAtSend === !away && focusAtEnd === !away && !log.some((m) => m.kind === 'window');
  const final = await page.evaluate(() => {
    const len = (role) => [...document.querySelectorAll(`.transcript [role=article] [data-role=${role}], .transcript [role=article][data-role=${role}]`)].map((b) => (b.querySelector('.bubble-text') ?? b).textContent.trim().length);
    return { user: len('user'), assistant: len('assistant') };
  });
  return { milestones, log, focus, arrivals, final, status: await status(), away, windowHeld };
}

// What the UI adds, not what the stand-in delivers: each moment counts from the arrival that
// caused it (the latest one before it: the send's answer, or a stream event), placed at that
// arrival's scripted time. The stand-in is a Node server on a shared machine; under load its
// answers come late (storage's own bubble: 562 ms once, the send answered ~140 ms late), and
// that lateness is not the UI's. A moment with no arrival before it (the composer clearing)
// keeps its own time. Precondition: the streams delivered every scripted event, in order: the
// runtime events, and the bot's state flips (the fleet stream, at oracleTurn's `fleet` times).
function uiTime(milestones, fleet, log, arrivals) {
  const { accept, steps } = replayScript(milestones, SHAPE);
  const states = stateScript(fleet);
  const send = arrivals.find((a) => a.type === 'send');
  const events = arrivals.filter((a) => a.type === 'runtime');
  const flips = arrivals.filter((a) => a.type === 'state');
  const kinds = (list) => list.map((x) => x.kind ?? x.data?.kind ?? x.data?.agent_state).join(',');
  const got = (a, want) => a.length >= want.length && kinds(a.slice(0, want.length)) === kinds(want);
  if (!send || !got(events, steps) || !got(flips, states))
    return { log, precondition: { pass: false, why: `the page got ${send ? 'the send answer' : 'no send answer'}, ${events.length}/${steps.length} scripted events (${kinds(events)}) and ${flips.length}/${states.length} state flips (${kinds(flips)})` } };
  const at = (a, script, state = false) => a.slice(0, script.length).map((x, i) => ({ t: x.t, at: script[i].t, state }));
  const causes = [{ t: send.t, at: accept }, ...at(events, steps), ...at(flips, states, true)].sort((a, b) => a.t - b.t);
  // A state flip causes only what follows the bot's state (the row, the rail's Working). Every
  // other moment comes from the send or the turn's events, so it counts from those: the line
  // leaving after the reply follows turn_completed, even when an idle flip lands in between
  // (say-hi-2: the flip at 4744 sits between the reply at 4643 and the line gone at ~4882; the
  // two streams' timers drift apart under load, and the line was charged that drift, 299 ms).
  const byState = new Set(['working', 'rail:working', 'rail:unread']);
  const timed = log.map((m) => {
    const c = causes.filter((x) => x.t <= m.t && (!x.state || byState.has(m.kind))).at(-1);
    return c ? { ...m, t: Math.round((c.at + m.t - c.t) * 10) / 10, raw: m.t } : m;
  });
  const late = causes.map((c) => c.t - c.at);
  return { log: timed, precondition: { pass: true, late: [Math.round(Math.min(...late)), Math.round(Math.max(...late))] } };
}

// After a reconnect, Barkpark's stored rows must claim the live bubbles, never add to them.
function historyCase(key, milestones, { final, status }) {
  const want = { user: milestones.filter((m) => m.kind === 'user').map((m) => m.len), assistant: milestones.filter((m) => m.kind === 'assistant').map((m) => m.len) };
  if (!status || status.connects < 2 || status.rows < 1) return { key, pass: false, why: `no reconnect replayed history (${JSON.stringify(status)}): nothing was checked` };
  const same = JSON.stringify(final) === JSON.stringify(want);
  return { key, pass: same, why: same ? undefined : `after ${status.rows} stored rows ours shows ${JSON.stringify(final)}, the turn was ${JSON.stringify(want)}` };
}

const report = [];
try {
  await page.send('Page.enable');
  for (const trace of traces) {
    const { milestones, fleet } = oracleTurn(trace);
    const sent = recipes[trace.recipe].text.length;
    const own = milestones.find((m) => m.kind === 'user');
    if (own && own.len !== sent) throw new Error(`Gate B: ${trace.id}: the own bubble holds ${own.len} characters, the recipe sent ${sent}: ARTICLE_CHROME in app/src/chat/turn.ts no longer holds`);
    const live = await play(trace, sent);
    const ui = uiTime(milestones, fleet, live.log, live.arrivals);
    const skipped = [];
    const cases = [{ key: 'replay: every scripted event reached the page', pass: ui.precondition.pass, why: ui.precondition.why },
      { key: `replay: the window ${live.away ? 'had no focus' : 'had focus'} for the whole turn, as the oracle's`, pass: live.windowHeld, why: live.windowHeld ? undefined : 'the page\'s window focus was not what the trace needs, or changed mid-turn: the Unread dot was judged in another window' },
      ...compare(milestones, ui.log, live.focus, skipped)];
    cases.push(historyCase('history after a reconnect (one row, every message joined, as Barkpark stores a turn since #25471)', milestones, live));
    const pass = cases.filter((c) => c.pass).length;
    report.push({ id: trace.id, captured: trace.captured, oracle_version: trace.oracle_version, cases: cases.length, pass, results: cases, oracle: milestones.map(({ text, ...m }) => m), ours: ui.log.map(({ text, ...m }) => m), standInLate: ui.precondition.late, skipped });
    console.log(`Gate B · ${trace.id} · ${pass}/${cases.length} pass`);
    for (const k of skipped) console.log(`  · ${k}`);
    for (const c of cases.filter((x) => !x.pass).slice(0, Number(opt('show') ?? 20))) console.log(`  ✗ ${c.key}: ${c.why}`);
  }
} finally {
  page.close();
}
for (const line of notJudged) console.log(line);
console.log(LINE.says);

const total = report.reduce((n, s) => n + s.cases, 0), passed = report.reduce((n, s) => n + s.pass, 0);
console.log(`Gate B · all ${report.length} turns${ONLY ? '' : ` on oracle ${[...new Set(report.map((s) => s.oracle_version))].join(', ')}`} · ${passed}/${total} pass`);
if (!total) { console.error('Gate B: zero cases: a gate with nothing to check fails'); process.exit(1); }
// A record matches a case by its key: two cases of one turn under one key cannot be judged or recorded.
const shared = sharedKeys(report);
if (shared.length) { console.error(`Gate B: two cases of one turn share a key (${shared.map((f) => `${f.id} · ${f.key}`).join(', ')}): a record cannot tell them apart, so this run is neither judged nor recorded. Give each case its own key.`); process.exit(1); }
// --dump <file>: this run's full report, numbers included (for hunting a flaky case).
if (opt('dump')) writeFileSync(opt('dump'), JSON.stringify(report, null, 1));
const dir = path('parity', 'gate-b');
mkdirSync(dir, { recursive: true });
const recorded = (id) => (existsSync(`${dir}/${id}.json`) ? JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8')) : null);
const lower = [], higher = [], unrecorded = [], flipped = [];
for (const s of report) {
  const p = recorded(s.id);
  if (!p) unrecorded.push(s.id);
  else if (s.pass < p.pass) {
    lower.push(`${s.id} ${p.pass} → ${s.pass}`);
    // Name what flipped, whatever --show says: a drop with no name cannot be told from load.
    for (const c of s.results) if (!c.pass && p.results.find((x) => x.key === c.key)?.pass) { flipped.push({ id: s.id, key: c.key, clock: c.clock === true }); console.error(`  flipped ${s.id} · ${c.key}: ${c.why}`); }
  }
  else if (s.pass > p.pass) higher.push(`${s.id} ${p.pass} → ${s.pass}`);
}
// On a hosted runner (gate.yml runs this report only) a timer fires late under load: say whether
// what flipped is only timing budgets, or something to look at (lib/gate-b-hosted.mjs).
if (lower.length && !ACCEPT) {
  console.error(`Gate B: the pass count went down (${lower.join(', ')}). Not recorded. A change that lowers it does not land; --accept records it on purpose.`);
  if (HOSTED) console.error(hostedNote(flipped, report));
  process.exit(1);
}
if (CI) {
  if (unrecorded.length) { console.error(`Gate B: no recorded run for ${unrecorded.join(', ')}: run npm run gate:b and commit parity/gate-b/`); process.exit(1); }
  if (higher.length) console.log(`Gate B: higher than recorded (${higher.join(', ')}): run npm run gate:b to record it`);
  process.exit(0);
}
if (lower.length) console.log(`Gate B: recorded a LOWER count on purpose: ${lower.join(', ')}`);
// Timings move a little every run; a file is rewritten only when a verdict changed.
const verdicts = (s) => JSON.stringify(s.results.map((c) => [c.key, c.pass, (c.why ?? '').replace(/[\d.]+/g, '#')]));
for (const s of report) {
  const p = recorded(s.id);
  if (!p || p.cases !== s.cases || p.pass !== s.pass || verdicts(p) !== verdicts(s)) writeFileSync(`${dir}/${s.id}.json`, JSON.stringify({ ...s, run: new Date().toISOString() }, null, 1) + '\n');
}
process.exit(0);
