// Gate A (look) and the inventory: our app in the same state as a captured oracle state,
// measured by the same instrument (scripts/oracle/collect.mjs), compared case by case.
// Starts the app (vite dev) and a headless Chrome of its own, then stops both.
//
//   npm run gate               every state in fixtures/states; writes parity/gate-a/<state>.json (Gate A and the
//                              inventory for that state). One file per state, so lanes on different states never collide.
//   npm run gate -- --only <state>   one state
//   npm run gate -- --url http://localhost:3170   use an app that is already running
//   Ports are free ones picked per run (--port, --chrome-port to fix them), so worktrees can gate in parallel.
//   npm run gate -- --ci         compare with the recorded runs and write nothing (the CI gate job)
//   --show <n>       failing cases listed per state (12 by default; land.sh passes 0)
//   --state-ms <ms>  one state's budget, start to measured (120000 by default)
//   --throttle <n>   slow this Chrome's CPU n times (1.5 too), to rehearse a slow CI runner
//
// A run with zero cases fails. A pass count lower than the recorded one fails (QUALITY.md);
// --accept records a lower count on purpose, and says so. A recorded check that is no longer made fails too, by its
// name and whatever the count: only a line with its reason in lib/grok-1.11.1.mjs lets it go, never --accept. And each
// ✗ has its reason in lib/gate-kept.mjs, or the run fails.
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { PINNED_VERSION } from './lib/pinned-version.mjs';
import { createServer } from 'node:net';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { connect } from './oracle/cdp.mjs';
import { collect } from './oracle/collect.mjs';
import { controls, namedElements, claims } from './lib/controls.mjs';
import { boxElements, inZone } from './lib/box-cases.mjs';
import { transcriptKeys } from './lib/transcript.mjs';
import { path, ROOT, items as allItems } from './lib/data.mjs';
import { built, builtCases, builtControls, casesOf, judged, fitProblems, listProblems, missingChecks, onto, scorer, waiting } from './lib/versions.mjs';
import { SEEN } from './lib/grok-1.11.1.mjs';
import { keptProblems, reason, strayStates, UNSCORED } from './lib/gate-kept.mjs';
import { cardKeys } from './lib/cards.mjs';
import { gateArgs } from './lib/gate-args.mjs';
import { named } from './lib/spawn-named.mjs';
import { CHROME, chromeReady, startChrome, stopChrome } from './lib/chrome-launch.mjs';
import { assertBrowserAllowed } from './lib/no-browser.mjs';
import { GATE_VOICES_FLAG, fireVoicesChanged, gateVoicesScript } from './lib/gate-voices.mjs';

// Read strictly, before the app or Chrome starts: an unknown or valueless flag exits 2 (lib/gate-args.mjs).
const { opt, has } = gateArgs(process.argv.slice(2), { name: 'node scripts/gate.mjs', flags: ['ci', 'accept'], values: ['only', 'url'], numbers: ['port', 'chrome-port', 'state-ms', 'show'], rates: ['throttle'] });
const ACCEPT = has('accept');
// --ci: compare against the recorded run, write nothing (a pull request's check).
const CI = has('ci');
if (CI && ACCEPT) { console.error('Gate A: --accept requires a recording run without --ci'); process.exit(2); }
assertBrowserAllowed();   // never on a machine marked no-browser (the Studio); before anything starts
// Each run takes free ports of its own, so lanes in different worktrees can gate at the same time.
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const APP_PORT = Number(opt('port')) || await freePort(), CHROME_PORT = Number(opt('chrome-port')) || await freePort();
const TOL = 1; // pt, each edge
const STATE_MS = Number(opt('state-ms')) || 120000; // one state, start to measured

async function until(fn, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if (await fn()) return; } catch {} await wait(200); }
  throw new Error(`timed out waiting for ${what}`);
}

const ONLY = opt('only');
const states = readdirSync(path('fixtures', 'states')).filter((f) => f.endsWith('.json') && (!ONLY || f === `${ONLY}.json`)).map((f) => judged(JSON.parse(readFileSync(path('fixtures', 'states', f), 'utf8'))));
// With --only, the filter matched nothing (a typo), not an empty fixtures/states: say which.
if (!states.length) { console.error(ONLY ? `Gate A: --only ${ONLY} names no captured state in fixtures/states: nothing to compare is a failure` : 'Gate A: no captured states in fixtures/states: nothing to compare is a failure'); process.exit(1); }

// What 1.11.1 draws otherwise (decision 0014, lib/grok-1.11.1.mjs) must be true of the captures and still needed.
const everyState = readdirSync(path('fixtures', 'states')).filter((f) => f.endsWith('.json')).map((f) => judged(JSON.parse(readFileSync(path('fixtures', 'states', f), 'utf8'))));
const wrong = listProblems(everyState), stray = strayStates(everyState.map((s) => s.id));
if (stray.length) { console.error(`Gate A: scripts/lib/gate-kept.mjs does not hold:\n  ${stray.join('\n  ')}`); process.exit(1); }
if (wrong.length) { console.error(`Gate A: scripts/lib/grok-1.11.1.mjs does not hold:\n  ${wrong.join('\n  ')}`); process.exit(1); }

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
  // Measure only the app this run started: a busy port could be anything.
  if (await fetch(base).then(() => true, () => false)) { console.error(`Gate A: port ${APP_PORT} is already in use. Pass another --port, or --url to measure that server on purpose.`); process.exit(1); }
  const app = named(spawn('pnpm', ['-s', 'dev', '--port', String(APP_PORT), '--strictPort'], { cwd: path('app'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BARKBOT_VERSION: PINNED_VERSION } }), 'Gate A', 'no pnpm on PATH (install it, or pass --url to measure an app that is already running)');
  kids.push(app);
  let log = '';
  app.stdout.on('data', (d) => (log += d)); app.stderr.on('data', (d) => (log += d));
  app.on('exit', (c) => { if (c) console.error(log.slice(-2000)); });
  // Up = it answers at all. The home page needs a Barkpark login, which CI does not have; the gate pages do not.
  await until(async () => (await fetch(base)).status > 0, 90000, `the app on ${base}`);
}
const PROFILE = path('.cache', `gate-chrome-${CHROME_PORT}`); // one Chrome profile per run: a shared one hands the second Chrome to the first
mkdirSync(PROFILE, { recursive: true });

const items = allItems();
const owner = (name) => items.find((i) => claims(i, name))?.id ?? null;
// Every oracle control in a state, the item that owns it, and whether ours has one by that name.
function inventoryOf(state, ours) {
  const ourNames = new Set(ours ? controls(ours).map((c) => c.name) : []);
  const ctl = [...new Map(controls(state).map((c) => [c.name, c])).values()].map((c) => ({ name: c.name, item: owner(c.name), ours: ourNames.has(c.name) }));
  ctl.push(...builtControls(state, ours));
  return { id: state.id, controls: ctl, missing: ctl.filter((c) => !c.ours).length, untracked: ctl.filter((c) => !c.item).map((c) => c.name) };
}

const report = { run: new Date().toISOString(), states: [] };
const inventory = { run: report.run, states: [] };
const problems = []; // decision 0014's list against ours: already built, or neither look
const waits = new Map(); // difference -> its cases still judged on 1.3.0's look
for (const captured of states) {
  // The capture with what is built from 1.11.1 laid over it (decision 0014); what is not built stays 1.3.0's.
  const state = onto(captured, built());
  for (const d of waiting()) waits.set(d.id, (waits.get(d.id) || 0) + casesOf(d, captured).length);
  const [w, h, dpr] = state.viewport;
  // A hover state scores only what the hover changed (fixture `changed`), not the screen again.
  const theirs = namedElements(state).filter(({ key }) => !state.changed || state.changed.includes(key));
  // The transcript's look (lib/transcript.mjs), words left out, and its cards (lib/cards.mjs): in every state but a hover's,
  // which scores only what the hover changes.
  const talk = !state.changed;
  // A captured state the app has no scene for yet scores 0: every case is open work.
  const scene = await fetch(`${base}/gate/${state.id}`, { signal: AbortSignal.timeout(STATE_MS) });
  await scene.body?.cancel();
  if (scene.status === 404) {
    const keys = [...theirs.map(({ key }) => key), ...(talk ? [...transcriptKeys(captured), ...cardKeys(captured), ...boxElements(state, { oracle: true }).filter((b) => !b.unknown).map(({ key }) => key)] : [])];
    report.states.push({ id: state.id, captured: state.captured, viewport: state.viewport, cases: keys.length, pass: 0, scene: false, results: keys.map((key) => ({ key, pass: false, why: 'no scene' })) });
    inventory.states.push(inventoryOf(state, null));
    console.log(`Gate A · ${state.id} · 0/${keys.length} pass (no scene yet)`);
    continue;
  }
  if (!scene.ok) throw new Error(`Gate A: /gate/${state.id} returned HTTP ${scene.status}`);
  // One state, in a Chrome of its own. A Chrome that drops its connection or stops answering
  // must not hang or kill the run (seen on the shared Mac, 2026-11-11 and -13): each try has a
  // time limit, the Chrome is gone before the next one starts on the same port, and a state
  // that fails is tried once more before the run stops, naming it.
  let chrome; // this try's Chrome: the time limit kills it, which fails whatever the try is waiting on
  const measure = async () => {
    let page;
    chrome = undefined;
    try {
    chrome = named(startChrome(CHROME, { port: CHROME_PORT, profile: PROFILE }, [`--window-size=${w},${h}`, `--force-device-scale-factor=${dpr}`, 'about:blank']), 'Gate A', `no Chrome at ${CHROME} (set CHROME)`);
    kids.push(chrome);
    await chromeReady(chrome, CHROME_PORT, `Gate A · ${state.id}`);
    page = await connect(undefined, CHROME_PORT);
    await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
    await page.send('Page.enable');
    // The same speech voices on every computer (lib/gate-voices.mjs): the Voice dialog's cards read them,
    // and this Chrome's own list (a Mac's 180, or none) would make the dimmed names differ by host and timing.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: gateVoicesScript });
    // --throttle <n>: slow this Chrome's CPU n times, to rehearse a slow CI runner.
    if (opt('throttle')) await page.send('Emulation.setCPUThrottlingRate', { rate: Number(opt('throttle')) });
    await page.send('Page.navigate', { url: `${base}/gate/${state.id}` });
    await until(() => page.evaluate(() => document.readyState === 'complete' && !!document.querySelector('.app') && document.fonts.status === 'loaded' && !document.querySelector('[data-transcript]:not([data-hydrated])')), 30000, `/gate/${state.id}`);
    // voiceschanged once, as Chrome fires it when its voices arrive: the cards read the fixed list again
    // (the same list they read on mount). A page without the stub is not measured.
    if (!(await page.evaluate(fireVoicesChanged, GATE_VOICES_FLAG))) throw new Error('the fixed speech voices are not in the page (lib/gate-voices.mjs)');
    await wait(300);
    if (state.pointer) {
      // Rest our pointer on our control of the same name, as the capture did on the oracle's.
      const hit = controls(await page.evaluate(collect)).filter((c) => c.name === state.pointer.over)[state.pointer.nth ?? 0];
      // One 1.11.1 no longer has (Language, a row of its own on 1.3.0) is not on ours: the pointer rests where it was in the
      // capture. Nowhere in the window, and what any pointer there shows (Hide) would be read as missing.
      const over = hit ?? controls(captured).filter((c) => c.name === state.pointer.over)[state.pointer.nth ?? 0];
      if (over) { const [x, y, bw, bh] = over.e.box; await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + bw / 2, y: y + bh / 2 }); await wait(400); }
    }
    // A capture with a field clicked into (fixture `focus`, the sweep's focusClick): click into ours,
    // the one text field by that name, and fail if focus is not there after.
    if (state.focus) {
      const hit = controls(await page.evaluate(collect)).filter((c) => c.name === state.focus && c.e.tag === 'input');
      if (hit.length !== 1) throw new Error(`"${state.focus}": ${hit.length} text fields by that name on ours, need exactly 1`);
      const [x, y, bw, bh] = hit[0].e.box;
      const at = { x: x + bw / 2, y: y + bh / 2, button: 'left', clickCount: 1 };
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, ...at });
      await wait(400);
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      if (focused !== state.focus) throw new Error(`clicked "${state.focus}" but focus is on "${focused}"`);
    }
    // A capture taken with the pointer parked in the window: rest ours at the same point.
    if (state.parked && !state.pointer) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: state.parked[0], y: state.parked[1] }); await wait(400); }
    // The capture's last step (fixture `act`), replayed on ours the same way.
    const act = state.act;
    if (act?.type) { await page.send('Input.insertText', { text: act.type }); await wait(400); }
    if (act?.wheel || act?.hoverRole) {
      const el = (await page.evaluate(collect)).elements.find((e) => e.role === (act.wheel || act.hoverRole) && e.box[2] > 0 && e.box[3] > 0);
      if (el) {
        const [x, y, bw, bh] = el.box;
        if (act.hoverRole) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + bw / 2, y: y + Math.min(bh, 32) / 2 });
        else for (let i = 0; i < 10; i++) await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: x + bw / 2, y: y + Math.min(bh, 120) / 2, deltaX: 0, deltaY: act.up ? -400 : 400 }); // as the sweep does
        await wait(600);
      }
    }
    // Tooltips and hover cards arrive after a delay that a slow runner stretches: when a state lists
    // what it changed, wait (up to 3 s) until ours shows every one of those keys before measuring.
    if (state.changed) {
      const want = new Set(state.changed);
      for (let t = 0; t < 30; t++) { const have = new Set(namedElements(await page.evaluate(collect)).map((c) => c.key)); if ([...want].every((k) => have.has(k))) break; await wait(100); }
      await wait(150);
    }
      // A list the 1.11.1 look moves is read whole, also where it is scrolled out of the window.
      return await page.evaluate(collect, state.list ? `[role=${state.list.role}]` : null);
    } finally {
      try { page?.close(); } catch {}
      // Its whole group: SIGTERM, then SIGKILL after 5 s (lib/chrome-launch.mjs).
      await stopChrome(chrome);
      if (chrome) {
        kids.splice(kids.indexOf(chrome), 1);
      }
      // The port is free again only when nothing answers on it.
      await until(async () => !(await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`).then(() => true, () => false)), 10000, 'the last Chrome to be gone').catch(() => {});
    }
  };
  // A try that runs out of time is not left running: its Chrome is killed (every call waiting on
  // it then fails), and the try's own clean-up finishes before the next try starts on the port.
  const limited = async () => {
    const run = measure();
    let t;
    const late = new Promise((_, no) => { t = setTimeout(() => no(new Error(`no answer within ${STATE_MS / 1000} s`)), STATE_MS); });
    try { return await Promise.race([run, late]); }
    catch (e) { try { chrome?.kill('SIGKILL'); } catch {} await run.catch(() => {}); throw e; }
    finally { clearTimeout(t); }
  };
  let ours;
  try { ours = await limited(); } catch (e) {
    console.error(`Gate A · ${state.id} · the browser failed (${e?.message ?? e?.type ?? e}); trying once more`);
    try { ours = await limited(); } catch (e2) { console.error(`Gate A: ${state.id} could not be measured: ${e2?.message ?? e2?.type ?? e2}`); process.exit(1); }
  }
  // An excepted state's not-judged parts (lib/versions.mjs judged) are left out on our side too, so
  // our details panel there is neither named nor a box of its own: no extras from what is not judged.
  ours = judged({ ...ours, id: state.id });

  // Gate A: same name, box within 1 pt on every edge, the same look; then the transcript, the cards and the boxes.
  const score = scorer(captured, ours, TOL);
  const cases = score(state);
  problems.push(...fitProblems(captured, ours, score));
  const pass = cases.filter((c) => c.pass).length;
  report.states.push({ id: state.id, captured: state.captured, viewport: state.viewport, cases: cases.length, pass, results: cases });

  inventory.states.push(inventoryOf(state, ours));

  console.log(`Gate A · ${state.id} · ${pass}/${cases.length} pass`);
  // Boxes of the oracle's not scored because what is behind them is not in its capture (no page
  // background, no opaque ancestor: lib/box-cases.mjs paints). Counted, never guessed.
  const blind = talk ? boxElements(state, { oracle: true }).filter((b) => b.unknown) : [];
  if (blind.length) console.log(`  Unscored · ${blind.length} box(es) behind unknown: ${blind.map((b) => `${b.key} @${b.e.box.map(Math.round).join(',')}`).join('; ')}`);
  const zone = talk ? inZone(state, ours) : [];
  if (zone.length) console.log(`  Not recorded on 1.11.1 · ${zone.length} box(es) of ours not judged: ${zone.map((b) => `${b.key} @${b.e.box.map(Math.round).join(',')}`).join('; ')}`);
  for (const c of cases.filter((x) => !x.pass).slice(0, Number(opt('show') || 12))) { const why = reason(state.id, c); console.log(`  ✗ ${c.key}: ${c.why}${why ? `\n      ${why}` : ''}`); }
  const inv = inventory.states.at(-1);
  console.log(`Inventory · ${state.id} · ours has ${inv.controls.length - inv.missing}/${inv.controls.length} controls${inv.untracked.length ? ` · untracked: ${inv.untracked.join(', ')}` : ''}`);
}

const total = report.states.reduce((n, s) => n + s.cases, 0);
const passed = report.states.reduce((n, s) => n + s.pass, 0);
report.total = { cases: total, pass: passed };
console.log(`Gate A · all ${report.states.length} states · ${passed}/${total} pass`);
// Decision 0014's list, counted: what is judged on 1.11.1's look, what still waits, what no gate judges.
console.log(`1.11.1 · ${built().length} difference(s) built${built().length ? `: ${built().map((d) => d.id).join(', ')}` : ''} · ${waiting().length} not built yet, judged on 1.3.0's look${waiting().length ? `: ${waiting().map((d) => `${d.id} (${waits.get(d.id) ? `${waits.get(d.id)} cases` : 'no case until built'})`).join(', ')}` : ''} · ${SEEN.length} seen and not judged here`);
console.log(`Unscored · ${UNSCORED}`);
if (!total) { console.error('Gate A: zero cases: a gate with nothing to check fails'); process.exit(1); }
if (problems.length) { console.error(`Gate A: the 1.11.1 list does not fit the app:\n  ${[...new Set(problems)].join('\n  ')}`); process.exit(1); }
const dir = path('parity', 'gate-a');
mkdirSync(dir, { recursive: true });
const recorded = (id) => (existsSync(`${dir}/${id}.json`) ? JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8')) : null);
const lower = [], higher = [], unrecorded = [], lost = [];
for (const s of report.states) {
  const p = recorded(s.id);
  if (!p) unrecorded.push(s.id);
  else if (s.pass < p.pass) lower.push(`${s.id} ${p.pass} → ${s.pass}`);
  else if (s.pass > p.pass) higher.push(`${s.id} ${p.pass} → ${s.pass}`);
  // A state captured anew has the new capture's checks.
  if (p && p.captured === s.captured) lost.push(...missingChecks(p.results.map((c) => c.key), s.results.map((c) => c.key), everyState.find((x) => x.id === s.id)).map((key) => `${s.id} ${key}`));
}
if (lost.length) { console.error(`Gate A: recorded checks that are no longer made: ${lost.join(', ')}. Not recorded. Each needs a line with its reason in scripts/lib/grok-1.11.1.mjs (gone, or DROPPED).`); process.exit(1); }
if (lower.length && !ACCEPT) { console.error(`Gate A: the pass count went down (${lower.join(', ')}). Not recorded. A change that lowers it does not land; --accept records it on purpose.`); process.exit(1); }
// A state with no scene fails as one, above; what is measured is explained check by check.
const unexplained = keptProblems(report.states.filter((s) => s.scene !== false));
if (unexplained.length) { console.error(`Gate A: a ✗ and its reason in scripts/lib/gate-kept.mjs do not fit:\n  ${unexplained.join('\n  ')}`); process.exit(1); }
if (CI) {
  if (unrecorded.length) { console.error(`Gate A: no recorded run for ${unrecorded.join(', ')}: run npm run gate and commit parity/gate-a/`); process.exit(1); }
  if (higher.length) console.log(`Gate A: higher than recorded (${higher.join(', ')}): run npm run gate to record it`);
  process.exit(0);
}
if (lower.length) console.log(`Gate A: recorded a LOWER count on purpose: ${lower.join(', ')}`);
// Only a state whose numbers changed is rewritten: an unchanged state's file stays byte-identical.
for (const s of report.states) {
  const inv = inventory.states.find((x) => x.id === s.id);
  const p = recorded(s.id);
  const same = p && p.pass === s.pass && p.cases === s.cases && JSON.stringify(p.results) === JSON.stringify(s.results) && JSON.stringify(p.inventory) === JSON.stringify(inv);
  if (!same) writeFileSync(`${dir}/${s.id}.json`, JSON.stringify({ ...s, run: report.run, inventory: inv }, null, 1) + '\n');
}
const untracked = inventory.states.flatMap((s) => s.untracked);
if (untracked.length) { console.error(`Inventory: ${untracked.length} oracle control(s) belong to no item: ${[...new Set(untracked)].join(', ')}`); process.exit(1); }
process.exit(0);
