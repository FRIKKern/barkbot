// Behaviour in parallel on one runner: the rules split into K shards, each run as a whole
// `node scripts/behaviour.mjs --only <its rules>` with its own app (dev server and Vite cache), its own stand-in
// Barkpark and its own headless Chrome (own --user-data-dir and DevTools port, --use-mock-keychain from
// chrome-launch.mjs), side by side. An ALL run took about 41 min one rule after another on GitHub's macos-15, and
// most of that is a page waiting on a deadline, not CPU, so K workers take about 1/K of the rules' time plus the
// setup every worker runs (the ungated sections, about 4 min). No extra runner, so no extra macOS slot.
//
// Focus: hasFocus() is per page here, not the OS's. The rules flip it in the page (page-focus.mjs)
// on a headless Chrome, which has no window for macOS to focus, so each
// worker's Chrome keeps its own focus state and K of them never take focus from each other.
//
// Shards are contiguous runs of whole sections (a Behaviour · header to the next), in file order, balanced by
// each rule's seconds in behaviour-times.json (a rule not listed counts the median). A shard never splits a
// section, so a chain of rules that goes on from the page the one before it left stays whole, and each rule runs
// after the same rules of its own section as before. A rule whose section's earlier sections run in another
// worker runs on the state the ungated setup leaves, as under gate-fast's --only (scripts/gate-fast.mjs).
//
// How many workers: --workers <n> or BEHAVIOUR_WORKERS=<n>; else GATE_FAST_WORKERS under the gate-fast workflow
// (its behaviour job) and 1 anywhere else (a run by hand and the night's full run keep the one in-order run; gate-a on main asks for 3). Fewer when
// the rules picked would give a worker less than MIN_SHARD_S of rules: each pays the setup again.
// Back to one run, one rule after another: BEHAVIOUR_WORKERS=1 (or --workers 1), or GATE_FAST_WORKERS = 1 here.
//
// A worker whose Chrome gives no answer before the worker's first section or rule has measured nothing. It is started once
// more, whole, with a new Chrome, and never twice. A second stall is red, and so is a stall after that point. The log says
// each restart, and the last line counts them. After a restart every rule of the worker must be seen to start, or it is red.
//
// The times printed at the end of a parallel run (the "Behaviour times" group of the log, also
// .cache/behaviour-times.json) are the table to paste into behaviour-times.json when the shards drift apart.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { path } from './data.mjs';
import { behaviourRules } from '../gate-fast.mjs';
import { sayRepeat } from './behaviour-repeat.mjs';

export const GATE_FAST_WORKERS = 3;
export const MIN_SHARD_S = 240;
// The workers start this far apart, so K dev servers and Chromes do not all start on the same cores at once.
export const STAGGER_MS = 5000;
// A worker told to stop (the job cancelled) has this long to stop its app and Chrome before it is killed.
const STOP_MS = 15000;

// In the worker, as it ends: the DevTools step that got no answer, how long it waited and what Chrome wrote to stderr (its end).
export function noteStall(file, { action, ms, stderrFile }) {
  let stderr = '';
  try { stderr = readFileSync(stderrFile, 'utf8').slice(-4000); } catch {}
  try { writeFileSync(file, JSON.stringify({ action, ms, stderr })); } catch {}
}

// The worker count asked for: the flag, else BEHAVIOUR_WORKERS, else the default for where it runs.
export function workerCount(flag, env = process.env) {
  const v = flag ?? env.BEHAVIOUR_WORKERS ?? '';
  if (v !== '') {
    if (!/^\d+$/.test(String(v)) || Number(v) < 1) throw new Error(`Behaviour: workers must be a whole number from 1, not ${JSON.stringify(v)}`);
    return Number(v);
  }
  return env.GITHUB_WORKFLOW === 'gate-fast' ? GATE_FAST_WORKERS : 1;
}

// behaviour.mjs as sections: each a list of the rule ids it calls, in file order. A section starts at its
// Behaviour · header, or at the want('inline:…') just above it when the header is inside that section's block.
export function ruleUnits(src) {
  const { rules, sections, lines } = behaviourRules(src);
  const starts = sections.map((h) => (/^\s*if \(want\('inline:[^']+'\)\) \{/.test(lines[h - 2] ?? '') ? h - 1 : h));
  const units = starts.map(() => []);
  for (const [id, r] of rules) {
    const at = r.lines[0][0];
    let u = 0;
    for (let i = 0; i < starts.length; i++) if (starts[i] <= at) u = i;
    units[u].push(id);
  }
  return units.filter((u) => u.length);
}

// Split weights (in order) into at most n contiguous groups with the smallest largest sum: index lists.
export function partition(weights, n) {
  const fits = (cap) => { let groups = 1, sum = 0; for (const w of weights) { if (sum + w > cap) { groups++; sum = 0; } sum += w; } return groups <= n; };
  let lo = Math.max(0, ...weights), hi = weights.reduce((a, b) => a + b, 0);
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (fits(mid)) hi = mid; else lo = mid + 1; }
  const out = [[]];
  let sum = 0;
  weights.forEach((w, i) => { if (sum + w > lo && out.at(-1).length) { out.push([]); sum = 0; } out.at(-1).push(i); sum += w; });
  return out;
}

// The shards for `k` workers: the rule ids each runs (--only), in file order, and their estimated seconds.
// wanted: the --only set, or null for every rule. An id that names no rule goes to the first shard, whose
// behaviour.mjs then reports it as before (a red). One shard means: run in this process, as before.
export function planShards({ units, wanted = null, weights = {}, k, minShard = MIN_SHARD_S }) {
  const known = Object.values(weights).sort((a, b) => a - b);
  const median = known.length ? known[known.length >> 1] : 5;
  const w = (id) => weights[id] ?? median;
  const picked = units.map((u) => u.filter((id) => !wanted || wanted.has(id))).filter((u) => u.length);
  const all = new Set(units.flat());
  const unknown = wanted ? [...wanted].filter((id) => !all.has(id)) : [];
  const unitSeconds = picked.map((u) => Math.round(u.reduce((a, id) => a + w(id), 0)));
  const total = unitSeconds.reduce((a, b) => a + b, 0);
  const n = Math.max(1, Math.min(k, picked.length, Math.floor(total / minShard)));
  const groups = n === 1 ? [picked.map((_, i) => i)] : partition(unitSeconds, n);
  const shards = groups.map((g) => ({ ids: g.flatMap((i) => picked[i]), seconds: g.reduce((a, i) => a + unitSeconds[i], 0) }));
  shards[0].ids.push(...unknown);
  return { shards, total };
}

// `rounds` whole rounds of the rules `ids` over k workers: { ids, seconds } each. The rules are cut in k parts, whole
// sections in file order, and each worker takes `rounds` of them in turn, so no rule runs twice in one worker and each runs
// `rounds` times in all.
export function roundShards({ units, ids, rounds, weights = {}, k = GATE_FAST_WORKERS }) {
  if (rounds > k) throw new Error(`Behaviour: at most ${k} rounds at a time`);
  const { shards: parts } = planShards({ units, wanted: new Set(ids), weights, k, minShard: 1 });
  if (parts.length < k) throw new Error('Behaviour: too few rules for that many workers');
  return parts.map((_, w) => {
    const mine = Array.from({ length: rounds }, (_, i) => (w + i) % k).sort((a, b) => a - b).map((i) => parts[i]);
    return { ids: mine.flatMap((p) => p.ids), seconds: mine.reduce((a, p) => a + p.seconds, 0) };
  });
}

export function loadWeights() {
  try { return JSON.parse(readFileSync(path('scripts', 'lib', 'behaviour-times.json'), 'utf8')); } catch { return {}; }
}

// Run the shards side by side; resolves to the exit code for the whole run (0 only if every worker held).
// repeat: at most that many passes of its rules in each worker, none begun that is not expected to be over by `until` (behaviour-repeat.mjs).
// strict: each worker runs with --strict. redFile: where the names of the rules that failed go, or null.
export async function runWorkers({ shards, script, pageMs, flakyFile, strict = false, redFile = null, repeat = 0, until = null }) {
  const dir = path('.cache', `behaviour-workers-${process.pid}`);
  const viteDirs = shards.map((_, i) => path('app', 'node_modules', `.vite-behaviour-${process.pid}-${i + 1}`));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  process.on('exit', () => {
    for (const d of [dir, ...viteDirs]) { try { rmSync(d, { recursive: true, force: true }); } catch {} }
  });
  const n = shards.length;
  console.log(`Behaviour: ${n} workers on this runner, each its own app, stand-in Barkpark and headless Chrome (BEHAVIOUR_WORKERS=1 runs them one after another)`);
  shards.forEach((s, i) => console.log(`  [w${i + 1}] ${s.ids.length} rules, about ${Math.round(s.seconds / 60)} min: ${s.ids[0]} … ${s.ids.at(-1)}`));

  const children = new Set();
  let stopping = null;
  const stop = (code) => {
    if (stopping !== null) return;
    stopping = code;
    for (const c of children) { try { c.kill('SIGTERM'); } catch {} }
    setTimeout(() => { for (const c of children) { try { c.kill('SIGKILL'); } catch {} } process.exit(code); }, STOP_MS).unref();
  };
  process.on('SIGINT', () => stop(130));
  process.on('SIGTERM', () => stop(143));

  const results = await Promise.all(shards.map(async (s, i) => {
    const tag = `[w${i + 1}]`, file = (x) => `${dir}/${x}-${i + 1}`;
    writeFileSync(file('only'), s.ids.map((id) => `${id}\n`).join(''));
    if (i) await new Promise((ok) => setTimeout(ok, i * STAGGER_MS));
    if (stopping !== null) return { i, code: stopping, last: 'not started (stopped)', ms: 0 };
    const t0 = Date.now();
    // One start of the worker. `began`: its rules that said they start ("  · <id>").
    const attempt = async () => {
      for (const x of ['flaky', 'times', 'red', 'stall', 'tally']) rmSync(file(x), { force: true });
      const child = spawn(process.execPath, [script, '--only', file('only'), '--stall', file('stall'), '--flaky', file('flaky'), '--times', file('times'), '--red', file('red'), '--page-ms', String(pageMs), ...(strict ? ['--strict'] : []), ...(repeat ? ['--passes', String(repeat), '--until', String(until), '--tally', file('tally')] : [])], {
        env: { ...process.env, BEHAVIOUR_WORKERS: '1', BEHAVIOUR_WORKER: `${i + 1}/${n}`, BARKBOT_VITE_CACHE_DIR: viteDirs[i] },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      children.add(child);
      let last = '';
      const ids = new Set(s.ids), began = new Set();
      // A GitHub workflow command (::warning, ::group) must start its line, so it goes out as it is.
      const pipe = (from, to) => createInterface({ input: from }).on('line', (l) => {
        if (/^Behaviour: (all \d+ rules hold|\d+ of \d+ rules fail)/.test(l)) last = l;
        if (l.startsWith('  · ') && ids.has(l.slice(4).trim())) began.add(l.slice(4).trim());
        to.write(l.startsWith('::') ? `${l}\n` : `${tag} ${l}\n`);
      });
      pipe(child.stdout, process.stdout); pipe(child.stderr, process.stderr);
      const [code, signal] = await new Promise((ok) => child.once('close', (c, sig) => ok([c, sig])));
      children.delete(child);
      let stall = null;
      if (code === 1 && !began.size) { try { stall = JSON.parse(readFileSync(file('stall'), 'utf8')); } catch {} }
      return { code: code ?? 1, signal, last: last || `ended without a verdict (${signal ?? `exit ${code}`})`, stall, began: began.size, of: ids.size };
    };
    const tell = ({ action, ms, stderr }, then) => {
      const said = `Behaviour ${tag}: Chrome gave no answer to ${action} in ${ms} ms, before this worker's first rule; ${then}`;
      console.log(said);
      if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Behaviour Chrome stall::${said}`);
      const lines = stderr.split(/\r?\n/).filter((l) => l.trim());
      if (!lines.length) console.log(`${tag}   Chrome wrote nothing to stderr`);
      for (const l of lines) console.log(`${tag}   chrome stderr: ${l}`);
    };
    let r = await attempt(), restarts = 0;
    if (r.stall && stopping === null) {
      tell(r.stall, 'RESTART 1 of 1: the worker starts once more, with a new Chrome');
      restarts = 1;
      r = await attempt();
      if (r.stall) tell(r.stall, 'the second stall, so this worker is red');
      else if (r.code === 0 && r.began !== r.of) r = { ...r, code: 1, last: `only ${r.began} of ${r.of} rules started after the restart; ${r.last}` };
    }
    return { i, ...r, restarts, ms: Date.now() - t0 };
  }));

  // The flaky lists into one file, as one run writes it; the times into one table.
  const read = (x, i) => { const f = `${dir}/${x}-${i + 1}`; try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } catch { return null; } };
  const flaky = shards.flatMap((_, i) => read('flaky', i) ?? []);
  if (flaky.length) { mkdirSync(path('.cache'), { recursive: true }); writeFileSync(flakyFile, `${JSON.stringify(flaky, null, 2)}\n`); console.log(`Behaviour: ${flaky.length} FLAKY across the workers, listed in ${flakyFile}`); }
  const times = Object.assign({}, ...shards.map((_, i) => read('times', i) ?? {}));
  if (Object.keys(times).length) {
    const sorted = Object.fromEntries(Object.keys(times).sort().map((id) => [id, Math.max(1, Math.round(times[id]))]));
    writeFileSync(path('.cache', 'behaviour-times.json'), `${JSON.stringify(sorted, null, 2)}\n`);
    console.log('::group::Behaviour times (seconds per rule; paste into scripts/lib/behaviour-times.json to rebalance)');
    console.log(JSON.stringify(sorted, null, 2));
    console.log('::endgroup::');
    console.log('Behaviour: the 20 slowest rules');
    Object.entries(times).sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([id, sec]) => console.log(`  ${sec.toFixed(1).padStart(6)} s  ${id}`));
  }

  if (repeat) {
    const { lines, short } = sayRepeat(shards.map((_, i) => read('tally', i)), repeat);
    lines.forEach((l) => console.log(l));
    for (const r of results) if (r.code === 0 && short.includes(r.i)) Object.assign(r, { code: 1, last: 'its passes were cut off' });
  }

  const min = (ms) => `${(ms / 60000).toFixed(1)} min`;
  for (const r of results) console.log(`Behaviour [w${r.i + 1}]: ${r.code === 0 ? 'held' : `FAILED (${r.signal ?? `exit ${r.code}`})`} in ${min(r.ms)}, ${shards[r.i].ids.length} rules: ${r.last}${r.restarts ? ` · after 1 RESTART of Chrome, ${r.began} of ${r.of} rules started since` : ''}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Behaviour workers\n\n| worker | rules | estimated | took | result |\n|---|---|---|---|---|\n${results.map((r) => `| ${r.i + 1} | ${shards[r.i].ids.length} | ${min(shards[r.i].seconds * 1000)} | ${min(r.ms)} | ${r.code === 0 ? 'held' : 'FAILED'}: ${r.last}${r.restarts ? ' · after 1 RESTART of Chrome' : ''} |`).join('\n')}\n`);
  }
  const bad = results.filter((r) => r.code !== 0);
  if (redFile && bad.length) {
    const names = (i) => { try { return readFileSync(`${dir}/red-${i + 1}`, 'utf8').split('\n').filter(Boolean); } catch { return [`worker ${i + 1} ended without a name`]; } };
    mkdirSync(dirname(redFile), { recursive: true });
    writeFileSync(redFile, [...new Set(bad.flatMap((r) => names(r.i)))].map((id) => `${id}\n`).join(''));
  }
  const again = results.filter((r) => r.restarts).map((r) => `w${r.i + 1}`);
  const restarts = `Chrome restarts: ${again.length}${again.length ? ` (${again.join(', ')}), so not a clean run` : ''}`;
  console.log(bad.length ? `Behaviour: ${bad.length} of ${n} workers failed (${bad.map((r) => `w${r.i + 1}`).join(', ')}) · ${restarts}` : `Behaviour: all ${n} workers hold · ${restarts}`);
  return stopping ?? (bad.length ? 1 : 0);
}
