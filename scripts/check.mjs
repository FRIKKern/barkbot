// npm run check: the repo's own rules. Every rule counts what it checked,
// and a rule that checked nothing fails (no skip-pass).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import { path, read, readJSON, readState, items, journeys, slices } from './lib/data.mjs';
import { roadmapSvg } from './generate-roadmap.mjs';
import { journeysSvg, parityMd } from './generate-parity.mjs';
import { oracleHeroSvg } from './generate-oracle-hero.mjs';
import { checkReadme } from './check-readme.mjs';
import { controls, claims, unscoredBoxes } from './lib/controls.mjs';
import { boxCases, boxElements } from './lib/box-cases.mjs';
import { turnTraces } from './lib/turn-traces.mjs';
import { EXCEPTIONS, exception, judged } from './lib/versions.mjs';
import { guardBeforeSend } from './lib/host-guard.mjs';
import { notOurs, stopOnTimeout } from './lib/cancel-ours.mjs';
import { cardCases, sceneCard } from './lib/cards.mjs';
import { hostedNote, CLOCKS } from './lib/gate-b-hosted.mjs';
import { capturedMobileArt, sourceMobileArt } from './lib/mobile-art.mjs';
import { pickByLabel } from './lib/hover-label.mjs';
import { capturedDescs, sourceDescs } from './lib/settings-descs.mjs';
import { capturedArt, sourceArt } from './lib/connect-art.mjs';
import { capturedSettingsArt, sourceSettingsArt } from './lib/settings-art.mjs';
import { appSources, doorReds } from './lib/session-doors.mjs';
import { CASES as DOOR_CASES } from './lib/session-doors-cases.mjs';
import { CASES as KEY_CASES, transcriptKeysOf, transcriptReds } from './lib/transcript-keys.mjs';
import { holds as panelHolds } from './lib/panel-curve.mjs';
import { zzzReds } from './lib/computer-zzz.mjs';
import { VIEWER, dropPicked, labelPressAllowed, markPicked, pickedName, underPoint } from './lib/press-guard.mjs';
import { plan, behaviourRules, callEnd, CORE } from './gate-fast.mjs';

const fails = [];
const ran = {};
const rule = (name, n) => { ran[name] = (ran[name] || 0) + n; };
const fail = (msg) => fails.push(msg);

// 1. Doc caps: tighten, never raise.
const CAPS = { 'README.md': 80, 'AGENTS.md': 40, 'CONTRIBUTING.md': 30, 'QUALITY.md': 80, 'JOURNEYS.md': 40, 'docs/ROADMAP.md': 30 };
const decisions = readdirSync(path('docs', 'decisions')).filter((f) => f.endsWith('.md'));
for (const d of decisions) CAPS[`docs/decisions/${d}`] = 40;
for (const [f, cap] of Object.entries(CAPS)) {
  const n = read(f).trimEnd().split('\n').length;
  rule('doc caps', 1);
  if (n > cap) fail(`${f}: ${n} lines, cap ${cap}`);
}

// The README also has HTML pictures, linked diagrams and a generated hero.
{
  try {
    const { count, widths, links, failures } = checkReadme();
    rule('README local references', links);
    rule('README brand SVGs', count);
    rule('hero widths measured', widths);
    failures.forEach((problem) => fail(`README.md: ${problem}`));
  } catch (e) {
    fail(`README.md: could not run the README checks (${e.code ?? e.message})`);
  }
}

// 2. Local links in tracked Markdown resolve.
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: path(), encoding: 'utf8' })
  .split('\0').filter((f) => f && existsSync(path(f)));
for (const f of tracked.filter((t) => t.endsWith('.md') && t !== 'README.md')) {
  for (const m of read(f).matchAll(/\]\(([^)\s#]+)(#[^)]*)?\)/g)) {
    const target = m[1];
    if (/^[a-z]+:/i.test(target)) continue;
    rule('links', 1);
    if (!existsSync(join(path(), dirname(f), target))) fail(`${f}: broken link ${target}`);
  }
}

// 3. Items: known status, unique ids, real journeys and slices, evidence on done, decisions on outOfScope.
const its = items();
const jIds = new Set(journeys().map((j) => j.id));
const sIds = new Set(slices().map((s) => s.id));
const statuses = new Set(['done', 'partial', 'open', 'unknown']);
const seen = new Set();
for (const i of its) {
  rule('items', 1);
  if (seen.has(i.id)) fail(`items: duplicate id ${i.id}`);
  if (i.file !== `${i.id}.json`) fail(`items: ${i.file} holds ${i.id}; the file is named for its id`);
  seen.add(i.id);
  if (!statuses.has(i.status)) fail(`items: ${i.id} has status "${i.status}"`);
  if (!sIds.has(i.slice)) fail(`items: ${i.id} names unknown slice ${i.slice}`);
  if (i.journey && !jIds.has(i.journey)) fail(`items: ${i.id} names unknown journey ${i.journey}`);
  if (i.status === 'done' && (!i.gate || !i.evidence)) fail(`items: ${i.id} is done without gate and evidence`);
  for (const o of i.outOfScope || []) {
    const num = /^(\d{4}):/.exec(o)?.[1];
    if (!num || !decisions.some((d) => d.startsWith(num))) fail(`items: ${i.id} outOfScope "${o}" names no decision file`);
  }
}
for (const j of jIds) {
  rule('journeys covered', 1);
  if (!its.some((i) => i.journey === j)) fail(`journeys: ${j} has no item in parity/items/`);
}

// 4. Generated files match their sources.
const gen = [
  ['docs/images/oracle-hero.svg', oracleHeroSvg()],
  ['docs/images/roadmap.svg', roadmapSvg()],
  ['docs/images/journeys.svg', journeysSvg()],
  ['docs/PARITY.md', parityMd()],
];
for (const [f, want] of gen) {
  rule('fresh pictures', 1);
  if (!existsSync(path(f)) || readFileSync(path(f), 'utf8') !== want) fail(`${f} is stale: run npm run docs`);
}

// 5. No secrets in tracked files.
const SECRET = /(sk-ant-[A-Za-z0-9_-]{10,}|CLAUDE_CODE_OAUTH_TOKEN\s*=\s*\S{8,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
for (const f of tracked) {
  if (/\.(png|jpe?g|webp|gif)$/i.test(f)) continue;
  rule('secrets', 1);
  if (SECRET.test(readFileSync(path(f), 'utf8'))) fail(`${f}: looks like a secret`);
}

// 6. Inventory, offline: every control in every captured state belongs to an item (its `controls`).
const stateFiles = readdirSync(path('fixtures', 'states')).filter((f) => f.endsWith('.json'));
const captures = new Map(stateFiles.map((f) => [f, readState(f)]));
for (const [f, capture] of captures) {
  const state = judged(capture);
  for (const name of new Set(controls(state).map((c) => c.name))) {
    rule('controls tracked', 1);
    if (!its.some((i) => claims(i, name))) fail(`inventory: ${f} has control "${name}" that no item in parity/items/ claims`);
  }
}

// 6b. Every captured state comes from ONE oracle version. A Grok update moves numbers, so a
// mix means some states were measured on a different app: re-capture the stale ones. The one
// way past it is a named exception (scripts/lib/versions.mjs): that state, that version, a reason.
const versions = new Map();
for (const [f, { id, version: v }] of captures) {
  rule('one oracle version', 1);
  const ex = exception(id);
  if (!v) fail(`fixtures: ${f} names no oracle version: re-capture it`);
  else if (ex && v !== ex.version) fail(`fixtures: ${f} is excepted for ${ex.version} but was captured on ${v}: re-capture it, or correct the exception`);
  else if (!ex) versions.set(v, [...(versions.get(v) || []), f]);
}
const [baseline] = [...versions].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
if (versions.size > 1) {
  const main = baseline;
  for (const [v, fs] of versions) if (v !== main) fail(`fixtures: ${fs.length} state(s) captured on ${v}, the rest on ${main}: re-capture ${fs.slice(0, 4).join(', ')}${fs.length > 4 ? ', …' : ''}`);
}
for (const ex of EXCEPTIONS) {
  rule('one oracle version', 1);
  if (!stateFiles.includes(`${ex.id}.json`)) fail(`fixtures: the version exception for ${ex.id} names no state in fixtures/states: remove it`);
  if (!ex.version || !ex.reason) fail(`fixtures: the version exception for ${ex.id} needs a version and a reason`);
  if (ex.version === baseline) fail(`fixtures: ${ex.id} is excepted for ${ex.version}, which is the baseline itself: remove the exception`);
}

// 7. Gate A has a recorded run for every captured state, and it checked something.
for (const f of stateFiles) {
  rule('gate records', 1);
  const id = f.replace(/\.json$/, '');
  const file = path('parity', 'gate-a', `${id}.json`);
  const s = existsSync(file) ? readJSON('parity', 'gate-a', f) : null;
  if (!s) fail(`gate: no Gate A run for ${id}: run npm run gate`);
  else if (!s.cases) fail(`gate: the Gate A run for ${id} checked nothing`);
}
// ...and no Gate A record is left for a state that is no longer captured (removed or renamed), as Gate B
// does for its traces below, so no stale score is read as current.
for (const f of readdirSync(path('parity', 'gate-a')).filter((x) => x.endsWith('.json'))) {
  rule('gate records', 1);
  if (!stateFiles.includes(f)) fail(`parity/gate-a/${f} has no captured state in fixtures/states: remove it`);
}

// 7b. Gate B: every turn trace names its oracle version; each one Gate B judges has a recorded
// run that checked something; no record is left for a trace it no longer judges (superseded by a
// re-record on a newer oracle, scripts/lib/turn-traces.mjs), so no stale score is read as current.
const turns = turnTraces();
for (const t of turns.unversioned) { rule('turn records', 1); fail(`traces: ${t.id} names no oracle_version: re-record it`); }
for (const t of turns.judged) {
  rule('turn records', 1);
  const file = path('parity', 'gate-b', `${t.id}.json`);
  const s = existsSync(file) ? readJSON('parity', 'gate-b', `${t.id}.json`) : null;
  if (!s) fail(`gate: no Gate B run for ${t.id}: run npm run gate:b`);
  else if (!s.cases) fail(`gate: the Gate B run for ${t.id} checked nothing`);
}
for (const f of readdirSync(path('parity', 'gate-b')).filter((x) => x.endsWith('.json'))) {
  rule('turn records', 1);
  const id = f.replace(/\.json$/, '');
  const old = turns.superseded.find((x) => x.trace.id === id);
  if (old) fail(`gate: parity/gate-b/${f} is the run of a superseded trace (oracle ${old.trace.oracle_version}; ${old.by.map((t) => t.id).join(', ')} replace it): remove it`);
  else if (!turns.judged.some((t) => t.id === id)) fail(`gate: parity/gate-b/${f} has no turn trace in traces/`);
}

// The live turn's check before a send fails closed (scripts/lib/host-guard.mjs, PR #288 reviews):
// a stub page, so no live send. A hook that never ran, or bubbles with no conversation stream,
// refuses. A page with no conversation yet goes only when it shows the --bot asked for on HOST's
// computer. The guard itself sends nothing.
const SID = '00000000-0000-4000-8000-0000000002a8', BOT = '00000000-0000-5000-8000-0000000002b0', VM = 'host-vm', MAC = 'host-mac';
const stub = (seen) => { const sent = []; return { sent, page: { evaluate: async () => seen, send: async (m) => { sent.push(m); } } }; };
const want = (bot, hostId) => ({ bot, hostId: async () => hostId });
for (const [name, seen, bubbles, w, expect] of [
  ['hook missing, empty page', { streams: undefined, bot: BOT, host: VM }, 0, want(BOT, VM), 'refuse'],
  ['hook missing, bubbles shown', { streams: undefined, bot: BOT, host: VM }, 3, want(BOT, VM), 'refuse'],
  ['hook ran, no conversation stream, bubbles shown', { streams: [], bot: BOT, host: VM }, 2, want(BOT, VM), 'refuse'],
  ['hook ran, only other streams, bubbles shown', { streams: ['http://localhost/api/other/events'], bot: BOT, host: VM }, 1, want(BOT, VM), 'refuse'],
  ['empty page, its bot on another computer', { streams: [], bot: BOT, host: MAC }, 0, want(BOT, VM), 'refuse'],
  ['empty page, no --bot given', { streams: [], bot: BOT, host: VM }, 0, want(null, VM), 'refuse'],
  ['empty page, another bot opened than --bot (rail[0])', { streams: [], bot: 'other-bot', host: VM }, 0, want(BOT, VM), 'refuse'],
  ['empty page, the page shows no bot or computer', { streams: [], bot: null, host: null }, 0, want(BOT, VM), 'refuse'],
  ['empty page, the computer named is not enrolled', { streams: [], bot: BOT, host: VM }, 0, want(BOT, null), 'refuse'],
  ['empty page, --bot on the computer named', { streams: [], bot: BOT, host: VM }, 0, want(BOT, VM), 'fresh'],
  ['hook ran, the conversation stream', { streams: [`http://localhost/api/chat/${SID}/events`], bot: BOT, host: MAC }, 2, want(BOT, VM), 'sid'],
]) {
  rule('host guard', 1);
  const s = stub(seen);
  const g = await guardBeforeSend(s.page, bubbles, w);
  const got = g.refuse ? 'refuse' : g.fresh ? 'fresh' : g.sid === SID ? 'sid' : JSON.stringify(g);
  if (got !== expect) fail(`host guard: ${name}: ${got}, not ${expect}`);
  if (s.sent.length) fail(`host guard: ${name}: the guard sent ${s.sent.length} CDP call(s)`);
}
// cancel-live's no-text timeout interrupts only its own turn (scripts/lib/cancel-ours.mjs), with the
// same user-row test as its main path: a stand-in conversation, a counted interrupt.
{
  const MSG = 'the check message', other = { role: 'user', content: 'another client' }, ours = { role: 'user', content: MSG };
  const started = [[10, 'turn_started']];
  for (const [name, seen, ended, users, expect] of [
    ['a second user row not ours lands with turn_started, no delta', started, null, [other], 0],
    ['ours and then another client\'s row', started, null, [ours, other], 0],
    ['another client\'s row and then ours', started, null, [other, ours], 0],
    ['no user row added', started, null, [], 0],
    ['no turn started', [], null, [ours], 0],
    ['the turn already ended', started, { type: 'turn_completed' }, [ours], 0],
    ['only this check\'s row, its turn started', started, null, [ours], 1],
  ]) {
    rule('cancel-live ownership', 1);
    let posts = 0;
    const line = await stopOnTimeout({ seen, ended, rows: async () => [{ role: 'user', content: 'before' }, ...users], users0: 1, message: MSG, interrupt: async () => { posts++; } });
    if (posts !== expect) fail(`cancel-live ownership: ${name}: ${posts} interrupt POST(s), not ${expect} (${line})`);
    if ((notOurs({ seen, ended, users: [{}, ...users], users0: 1, message: MSG }) === null) !== (expect === 1)) fail(`cancel-live ownership: ${name}: the main path's test disagrees`);
  }
  const src = read('scripts/cancel-live.mjs');
  const branch = src.slice(src.indexOf("if (textWait === 'timeout') {"), src.indexOf('\n}\n', src.indexOf("if (textWait === 'timeout') {")));
  rule('cancel-live ownership', 1);
  if (!branch.includes('stopOnTimeout(') || branch.split('/interrupt').length !== 2) fail('cancel-live ownership: scripts/cancel-live.mjs: the timeout branch must interrupt only through stopOnTimeout');
}

// And turn-live sends only through sendText, whose first step is onHost({ before }). Outside its
// body no line may send by any other door (rev288b, task-908564cd6e7e80a3): a CDP Input.* call, a
// CDP method named by anything but a plain 'Domain.method' string, a DOM event (dispatchEvent),
// a form submit, a fetch or Barkpark call that writes (POST, PUT, PATCH, DELETE; live.call), or a
// click on anything but the answer control itself (.ask-allow / .ask-choice, as the element clicked).
// A text rule cannot see every way to send; this one names the doors there are.
{
  const lines = read('scripts/turn-live.mjs').split('\n');
  const from = lines.findIndex((l) => /^const sendText = async \(text, before\) => \{$/.test(l));
  const to = from < 0 ? -1 : lines.findIndex((l, i) => i > from && l === '};');
  rule('host guard', 1);
  if (from < 0 || to < 0) fail('host guard: scripts/turn-live.mjs has no `const sendText = async (text, before) => {` ... `};`');
  else if (lines[from + 1].trim() !== 'await onHost({ before });') fail(`host guard: scripts/turn-live.mjs:${from + 2}: sendText does not start with await onHost({ before })`);
  const ANSWER = /^\.ask-(allow|choice)\b/;
  // Every click on the line, and whether its element is the answer control: picked straight from
  // the query (querySelector('.ask-choice')[1].click()), or a const set from that query on the line.
  const clicksOk = (l) => {
    const clicks = l.match(/\bclick\b/g)?.length ?? 0;
    if (!clicks) return true;
    const picked = new Set([...l.matchAll(/\bconst (\w+) = document\.querySelector\('([^']*)'\)/g)].filter((m) => ANSWER.test(m[2])).map((m) => m[1]));
    let ok = 0;
    for (const m of l.matchAll(/querySelector(?:All)?\('([^']*)'\)(?:\[\d+\])?\.click\(\)/g)) if (ANSWER.test(m[1])) ok++;
    for (const m of l.matchAll(/(?<![\w.'")\]])(\w+)\.click\(\)/g)) if (picked.has(m[1])) ok++;
    return ok === clicks;
  };
  const doors = [
    ['a CDP Input.* call', (l) => /['"`]Input\./.test(l)],
    ['a CDP method that is not a plain string', (l) => /\.send\(/.test(l) && !/\.send\(\s*'[A-Z][A-Za-z]*\.[A-Za-z]+'\s*[,)]/.test(l)],
    ['a DOM event', (l) => /\bdispatchEvent\b/.test(l)],
    ['a form submit', (l) => /\b(requestSubmit|submit)\b/.test(l)],
    ['a write over HTTP', (l) => /\bmethod\s*:\s*['"`]?(POST|PUT|PATCH|DELETE)\b/i.test(l) || (/\bfetch\(/.test(l) && /\b(method|body)\b/.test(l))],
    ['a Barkpark call', (l) => /\blive\.call\b|\.call\(\s*['"`]\//.test(l)],
    ['a click on something but the answer control', (l) => !clicksOk(l)],
  ];
  lines.forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return; // a comment line runs nothing
    const hit = doors.find(([, t]) => t(l));
    if (!hit) return;
    rule('host guard', 1);
    if (!(i > from && i < to)) fail(`host guard: scripts/turn-live.mjs:${i + 1} sends by ${hit[0]} outside sendText, so no check before the send guards it`);
  });
}

// A question card as a gate scene keeps its choices however the card is cut (scripts/lib/cards.mjs
// sceneCard, rev292): an answered card scrolled up so only its letter and label show is still
// answered B Cedar, with no question, not a question "B".
const card = (...kinds) => ({ parts: kinds.map((kind) => ({ kind, e: { textLength: 0 } })) });
for (const [name, c, want] of [
  ['an answered card, cut off above its choice', card('text:B', 'text:Cedar'), { card: 'question', question: null, answered: { letter: 'B', label: 'Cedar' } }],
  ['an answered card, whole', card('text:Which tree do you prefer?', 'text:B', 'text:Cedar'), { card: 'question', question: 'Which tree do you prefer?', answered: { letter: 'B', label: 'Cedar' } }],
  ['an open card, cut off above its first choice', card('control:A', 'text:A', 'text:Maple', 'control:B', 'text:B', 'text:Cedar'), { card: 'question', question: null, choices: ['Maple', 'Cedar'] }],
  ['an open card', card('text:Which tree do you prefer?', 'control:A', 'text:A', 'text:Maple', 'control:B', 'text:B', 'text:Cedar'), { card: 'question', question: 'Which tree do you prefer?', choices: ['Maple', 'Cedar'] }],
]) {
  rule('scene cards', 1);
  const got = JSON.stringify(sceneCard(c));
  if (got !== JSON.stringify(want)) fail(`scene cards: ${name}: ${got}, not ${JSON.stringify(want)}`);
}

// A gate scene carries only what the live page can draw (lead's ruling on rev295; #295 round 2):
// no row overlap (the oracle's list placed a row by an estimate, ours never does) and no lift above 0
// (a list pinned to its end never leaves its last row above it). Transcript.tsx no longer draws
// either, so a generator change that brought one back would quietly feed only the gate.
{
  const f = 'app/src/gate/transcripts.ts';
  const lines = readFileSync(path(f), 'utf8').split('\n');
  let inLifts = false;
  lines.forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return; // a comment names, it draws nothing
    if (/^export const lifts\b/.test(l)) inLifts = true;
    else if (/^export const /.test(l)) inLifts = false;
    if (/^\s*"[^"]+": \[/.test(l)) rule('scene spacers', 1);
    if (/\boverlap\b/.test(l)) fail(`scene spacers: ${f}:${i + 1} carries a row overlap, which the live page never draws`);
    const lift = inLifts && l.match(/^\s*"([^"]+)":\s*(-?[\d.]+)/);
    if (lift) {
      rule('scene spacers', 1);
      if (Number(lift[2]) > 0) fail(`scene spacers: ${f}:${i + 1} lifts ${lift[1]} by ${lift[2]}, above 0: a spacer only the gate draws`);
    }
  });
}

// Hosted Gate B's line under a drop (rev299 on #311): runner timing only when every flipped case is a
// clock budget; anything else, or a mix, or a drop with nothing named, says "look at it". A clock
// budget is a case tagged clock: true whose key is in lib/gate-b-hosted.mjs CLOCKS, never a key that
// reads like a clock (task-4ce61dac9b63c95c; rev on #314). Here: CLOCKS equals gate-b.mjs's budget()
// keys in any quote style, and gate-b.mjs sets the tag in one place, inside budget().
{
  const GONE = 'budget: working line gone ≤ 250 ms after the reply';
  // Code only: a comment that names the tag is not a tag, and a stop inside a comment is no stop (block
  // comments first; gate-b.mjs holds no /* inside a string).
  const src = read('scripts/gate-b.mjs').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const called = [...src.matchAll(/\bbudget\(\s*(['"`])((?:(?!\1).)+)\1/g)].map((m) => m[2]);
  for (const k of CLOCKS) { rule('gate b hosted', 1); if (!called.includes(k)) fail(`gate b hosted: CLOCKS names "${k}", but gate-b.mjs no longer judges it through budget()`); }
  rule('gate b hosted', 1);
  for (const k of called.filter((k) => !CLOCKS.includes(k))) fail(`gate b hosted: gate-b.mjs judges "${k}" through budget(): name it in CLOCKS (lib/gate-b-hosted.mjs) if it is a clock, or push its case untagged`);
  rule('gate b hosted', 1);
  const tags = [...src.matchAll(/\bclock\s*:\s*true\b|\.clock\s*=(?!=)|\[\s*['"`]clock['"`]\s*\]\s*[:=](?!=)/g)];
  const inBudget = src.slice(src.indexOf('const budget = '), src.indexOf('};', src.indexOf('const budget = ')));
  if (tags.length !== 1 || !/\bclock: true\b/.test(inBudget)) fail(`gate b hosted: gate-b.mjs sets the clock tag ${tags.length} time(s); it must be once, inside budget()`);
  rule('gate b hosted', 1);
  // budget() is only ever called by name: an alias (const tick = budget) or a pass-along would judge a
  // key this scan cannot see. Its flips would still say "look at it"; this names it at check time.
  const bare = [...src.matchAll(/\bbudget\b(?!\s*[(:])/g)].length;
  if (bare !== 1) fail(`gate b hosted: gate-b.mjs names budget ${bare} time(s) other than in a call; only its definition may`);
  rule('gate b hosted', 1);
  // A shared key stops the run before anything is judged or written (task-f294c8197a92c306), and the
  // hosted line is given this run's turns.
  const stop = src.search(/const shared = sharedKeys\(report\);\s*if \(shared\.length\) \{[^\n]*process\.exit\(1\); \}/);
  // What the stop must come before: the --dump write, the compare and the record write. Each must be
  // found: a missing one fails by name (Math.min of nothing was Infinity, so any stop anywhere passed).
  const anchors = ['writeFileSync(opt(', 'const lower = ', 'writeFileSync(`${dir}'];
  // Each exactly once: a second copy (a decoy string, a moved write) would let indexOf judge the wrong one.
  const times = (n) => src.split(n).length - 1;
  const missing = anchors.filter((n) => times(n) === 0), twice = anchors.filter((n) => times(n) > 1);
  if (missing.length) fail(`gate b hosted: the shared-key stop rule cannot find ${missing.join(' · ')} in gate-b.mjs, so it cannot tell the stop comes first: name the new anchor in check.mjs`);
  else if (twice.length) fail(`gate b hosted: the shared-key stop rule finds ${twice.map((n) => `${n} ${times(n)} times`).join(' · ')} in gate-b.mjs, not once: it cannot tell which the stop must come before`);
  else if (stop < 0 || !(stop < Math.min(...anchors.map((n) => src.indexOf(n))))) fail('gate b hosted: gate-b.mjs no longer stops on a shared key (sharedKeys(report), exit 1) before it compares or writes');
  rule('gate b hosted', 1);
  if (!/hostedNote\(flipped, report\)/.test(src)) fail('gate b hosted: gate-b.mjs calls hostedNote without this run\'s turns (report)');
  for (const [name, flipped, want] of [
    ['only the exit budget', [{ id: 'say-hi', key: GONE, clock: true }, { id: 'storage', key: GONE, clock: true }], /^Gate B: report only, runner timing: /],
    ['the rail\'s unread mark', [{ id: 'say-hi', key: 'rail:unread#1' }, { id: 'storage', key: 'rail:unread#1' }], /^Gate B: report only: a non-timing case flipped \(say-hi · rail:unread#1, storage · rail:unread#1\): look at it\.$/],
    ['the exit budget and focus', [{ id: 'say-hi', key: GONE, clock: true }, { id: 'storage', key: 'budget: focus stays in Prompt' }], /^Gate B: report only: a non-timing case flipped \(storage · budget: focus stays in Prompt\): look at it\.$/],
    ['a drop with nothing named', [], /look at it/],
    ['a non-clock budget worded like a clock', [{ id: 'say-hi', key: 'budget: the card sits in 2 frames of the bubble' }], /^Gate B: report only: a non-timing case flipped \(say-hi · budget: the card sits in 2 frames of the bubble\): look at it\.$/],
    ['a stray tag on focus', [{ id: 'storage', key: 'budget: focus stays in Prompt', clock: true }], /^Gate B: report only: a non-timing case flipped \(storage · budget: focus stays in Prompt\): look at it\.$/],
    ['a stray tag on a key not in CLOCKS', [{ id: 'say-hi', key: GONE, clock: true }, { id: 'say-hi', key: 'nothing extra', clock: true }], /^Gate B: report only: a non-timing case flipped \(say-hi · nothing extra\): look at it\.$/],
    ['a tagged budget worded like a clock, not in CLOCKS', [{ id: 'say-hi', key: 'budget: the card sits in 2 frames of the bubble', clock: true }], /look at it\.$/],
    ['a clock key with no tag', [{ id: 'say-hi', key: GONE }], /^Gate B: report only: a non-timing case flipped \(say-hi · budget: working line gone ≤ 250 ms after the reply\): look at it\.$/],
  ]) {
    rule('gate b hosted', 1);
    // Each flip's turn holds that one case: no key shared.
    const turns = [...new Set(flipped.map((f) => f.id))].map((id) => ({ id, results: flipped.filter((f) => f.id === id).map((f) => ({ key: f.key })) }));
    const got = hostedNote(flipped, turns);
    if (!want.test(got)) fail(`gate b hosted: ${name}: ${got}`);
  }
  // A shared key (task-f294c8197a92c306): a failing case pushed under a clock key word for word, with a
  // computed tag, beside the real budget. Only it flips, tagged and in CLOCKS; the turn gives it away.
  const twin = [{ key: GONE, clock: true, pass: true }, { key: GONE, clock: true, pass: false }];
  for (const [name, flipped, turns, want] of [
    ['two cases of one turn share a clock key, one not from budget()', [{ id: 'say-hi', key: GONE, clock: true }], [{ id: 'say-hi', results: twin }, { id: 'storage', results: [{ key: GONE }] }], /^Gate B: report only: two cases of one turn share a key \(say-hi · budget: working line gone ≤ 250 ms after the reply\): a record cannot tell them apart: look at it\.$/],
    ['one key in two turns is no shared key (control)', [{ id: 'say-hi', key: GONE, clock: true }, { id: 'storage', key: GONE, clock: true }], [{ id: 'say-hi', results: [{ key: GONE }] }, { id: 'storage', results: [{ key: GONE }] }], /^Gate B: report only, runner timing: /],
  ]) {
    rule('gate b hosted', 1);
    const got = hostedNote(flipped, turns);
    if (!want.test(got)) fail(`gate b hosted: ${name}: ${got}`);
  }
  rule('gate b hosted', 1);
  let threw = false;
  try { hostedNote([{ id: 'say-hi', key: GONE, clock: true }]); } catch { threw = true; }
  if (!threw) fail('gate b hosted: hostedNote without the turns still answered: a shared key would go unseen');
}

// Hover label (the sweep's hoverLabel step, N2): on saved 1.2.3 captures, the pointer goes to the
// newest message's own group wholly on screen; a cut one or a tile's nested group is passed over,
// and a prefix with nothing to hover throws instead of capturing the resting screen.
{
  const cut = (state, prefix) => ({ ...state, elements: state.elements.map((e) => (e.label?.startsWith(prefix) ? { ...e, box: [e.box[0], -40, e.box[2], e.box[3]] } : e)) });
  const ORACLE = 'Message actions for Oracle message', YOURS = 'Message actions for your message';
  for (const [name, id, prefix, want] of [
    ["Oracle's one message", 'oracle-file-sent', ORACLE, 118],
    ['yours: the earlier message is cut off at the top', 'oracle-file-sent', YOURS, 143],
    ['yours: two wholly on screen, the newest wins', 'oracle-pictures-sent', YOURS, 135],
    ["yours: the message's own group, not its last tile's", 'oracle-ask-choice', YOURS, 93],
    // 1.3.0's turn-1040 shows its one message of yours whole (decision 0011), so the cut one is that
    // capture with the message's group lifted 40 above the top: a cut one is passed over.
    ['yours: the only one is cut off', 'oracle-turn-1040:cut', YOURS, /none wholly on screen/],
    ['a label nothing carries', 'oracle-turn-1040', 'Message actions for nobody', /nothing by that label on screen/],
    // The sweep's pressLabel (oracle-picture-viewer*): the openers inside the five-picture message.
    ['the viewer from a tile: the last whole tile, not the +3 one', 'oracle-pictures-sent', 'Open image full screen', 145],
    ['the viewer from the +3 tile', 'oracle-pictures-sent', 'Open the remaining 3 images full screen', 150],
  ]) {
    rule('hover label', 1);
    let got;
    const [file, how] = id.split(':');
    const state = readState(`${file}.json`);
    try { got = pickByLabel(how === 'cut' ? cut(state, YOURS) : state, prefix).e.i; } catch (e) { got = e.message; }
    const ok = want instanceof RegExp ? typeof got === 'string' && want.test(got) : got === want;
    if (!ok) fail(`hover label: ${name} (${id}): got ${got}, want ${want}`);
  }
}

// Own session (task-26a1a137b955ef3b): deny by default (lib/session-doors.mjs), over every source
// file under app/. Every server function opens with `await requireOwnSessionFn(…)` and every method
// handler of every server route with `await requireOwnSessionRoute(…)` (app/src/server/own-session.ts),
// or it is on the open list with its reason; anything else is a red.
{
  const files = appSources(path('app'));
  // The walk itself: app/ outside src is read, generated output is not.
  rule('own session', 1);
  const seen = files.map((f) => f.path);
  if (!seen.includes('app/vite.config.ts') || !seen.includes('app/src/chat/api.ts') || seen.some((p) => /node_modules|routeTree\.gen/.test(p))) fail(`own session: the walk of app/ is not what it should be (${seen.length} files; vite.config.ts ${seen.includes('app/vite.config.ts')}, api.ts ${seen.includes('app/src/chat/api.ts')})`);
  const { doors, reds } = doorReds(files);
  for (const d of doors) rule('own session', 1);
  for (const r of reds) fail(`own session: ${r}`);
  // A floor, not a list: a scan that finds no guarded route or no guarded server function is broken.
  rule('own session', 1);
  const guarded = doors.filter((d) => !d.why);
  if (!guarded.some((d) => d.where.includes('/routes/')) || !guarded.some((d) => !d.where.includes('/routes/'))) fail(`own session: the scan found ${doors.length} door(s) but no guarded route or no guarded server function: it no longer reads the doors`);
  // The scan itself, on made-up sources (lib/session-doors-cases.mjs).
  for (const [name, files, want, open = {}, like] of DOOR_CASES) {
    rule('own session', 1);
    const got = doorReds(files, open).reds;
    if (got.length !== want || (like && !got.every((r) => like.test(r)))) fail(`own session: ${name}: the scan gave ${got.length} red(s), want ${want}${like ? ` like ${like}` : ''}: ${JSON.stringify(got)}`);
  }
}

// Transcript keys (task-b4e7f5ce76c81c7f, lib/transcript-keys.mjs): a scene's transcripts['x'] is a key of
// the generated gate/transcripts.ts, and its conversationOf('x') a captured state. tsc cannot see either.
{
  const keys = transcriptKeysOf(read('app/src/gate/transcripts.ts'));
  const states = new Set(readdirSync(path('fixtures', 'states')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
  rule('transcript keys', 1);
  if (!keys?.has('main')) fail('transcript keys: app/src/gate/transcripts.ts has no transcripts.main: the key reader is broken');
  const { reads, reds } = transcriptReds(appSources(path('app')), keys ?? new Set(), states);
  for (const r of reads) rule('transcript keys', 1);
  for (const r of reds) fail(`transcript keys: ${r}`);
  // A floor: a scan that finds no direct read or no conversationOf call is broken, not clean.
  rule('transcript keys', 1);
  if (!reads.some((r) => r.kind === 'read') || !reads.some((r) => r.kind === 'conversation')) fail(`transcript keys: the scan found ${reads.length} read(s) but no direct transcripts read or no conversationOf call`);
  for (const [name, files, k, st, want, like] of KEY_CASES) {
    rule('transcript keys', 1);
    const got = transcriptReds(files, k, st).reds;
    if (got.length !== want || (like && !got.every((r) => like.test(r)))) fail(`transcript keys: ${name}: the scan gave ${got.length} red(s), want ${want}${like ? ` like ${like}` : ''}: ${JSON.stringify(got)}`);
  }
}

// The panel's Close curve (lib/panel-curve.mjs holds, task-c4992d5bc41ee42f): replayed from what
// behaviour printed on hosted runners. Two slow runs drew a correct 300 ms Close with only 2 frames
// between 320 and 0, and must pass; a 320 -> 0 jump with no frame between (at +300, so only that arm
// can refuse it) and no transition at all must fail.
{
  const T = { property: 'width', duration: '0.3s', easing: 'cubic-bezier(0.2, 0, 0, 1)', delay: '0s' };
  const close = (widths, visibility = 'hidden') => panelHolds(-1, { pressed: true, transition: T, widths, visibility });
  const RUNS = [
    ['run 46138234182', [[-16, 320], [-4, 320], [10, 320], [124, 66.7], [157, 39.2], [308, 0], [444, 0], [497, 0]]],
    ['run 46336009513 attempt 1', [[-66, 320], [-13, 320], [14, 320], [89, 110.5], [182, 21.3], [304, 0], [340, 0], [346, 0]]],
  ];
  for (const [run, widths] of RUNS) {
    rule('panel curve', 1);
    if (!close(widths)) fail(`panel curve: the Close widths ${run} printed (2 middle frames on a slow runner) are a correct transition and must hold`);
  }
  rule('panel curve', 1);
  if (close([[-10, 320], [16, 320], [150, 320], [300, 0], [320, 0], [340, 0]])) fail('panel curve: a 320 -> 0 jump at +300 with no frame between must fail');
  rule('panel curve', 1);
  if (close([[-10, 320], [16, 320], [300, 320], [520, 320]], 'visible')) fail('panel curve: no transition at all (the width stays 320) must fail');
}

// Each arm of the panel curve (lib/panel-curve.mjs holds, task-2b1a5028cf7bdaea), for Close and for
// Open again. These width lists are SYNTHETIC, written here to the rule, not recorded on any runner:
// a correct press with exactly one middle frame must hold, and each variant breaks one arm only, so
// a rule with that arm removed lets it through and reds its own row.
{
  const T = { property: 'width', duration: '0.3s', easing: 'cubic-bezier(0.2, 0, 0, 1)', delay: '0s' };
  const W = 320;
  // Close's widths; Open's are the mirror (W - w), the same frames the other way.
  const mirror = (ws) => ws.map(([t, w]) => [t, W - w]);
  const OK = [[-10, 320], [20, 320], [150, 40], [300, 0], [320, 0], [340, 0]]; // one middle frame, 0 at +300
  const ARMS = [
    // [what, the arm, Close widths (or a function of dir), and the rest of r]
    ['no frame between (a jump at +300)', 'floor', [[-10, 320], [20, 320], [300, 0], [320, 0]]],
    ['it starts 20 short of its end', 'start', [[-10, 300], [20, 300], [150, 40], [300, 0], [320, 0]]],
    ['it turns back once on the way', 'monotone', [[-10, 320], [20, 320], [150, 40], [200, 60], [300, 0], [320, 0]]],
    ['it reaches the end at +200, sooner than +250', 'reached >= 250', [[-10, 320], [20, 320], [100, 40], [200, 0], [220, 0]]],
    ['it is still moving at +520 (it ends at +600)', 'settledBy500', [[-10, 320], [20, 320], [300, 40], [520, 10], [600, 0]]],
    ['the press did not land', 'pressed', OK, { pressed: false }],
    ['the transition lasts 0.5s', 'duration', OK, { transition: { ...T, duration: '0.5s' } }],
    ['the transition eases by ease', 'easing', OK, { transition: { ...T, easing: 'ease' } }],
    ['the transition waits 0.1s', 'delay', OK, { transition: { ...T, delay: '0.1s' } }],
  ];
  for (const [dir, name, vis, end] of [
    [-1, 'Close', 'hidden', [[-10, 320], [20, 320], [150, 40], [300, 0.4]]], // 0.4: at the end by the timing's 0.5, but Close must end at 0
    [1, 'Open again', 'visible', [[-10, 0], [20, 0], [150, 280], [300, 320], [320, 321]]], // ends 1 past 320, never narrowing
  ]) {
    const way = (ws) => (dir < 0 ? ws : mirror(ws));
    const held = (widths, extra = {}) => panelHolds(dir, { pressed: true, transition: T, widths, visibility: vis, ...extra });
    rule('panel curve', 1);
    if (!held(way(OK))) fail(`panel curve: ${name}, synthetic: a correct press with exactly one middle frame must hold`);
    const rows = [...ARMS.map(([what, arm, ws, extra]) => [what, arm, way(ws), extra]),
      ['it does not end at its end', 'end', end],
      [`it ends ${dir < 0 ? 'visible' : 'hidden'}`, 'visibility', way(OK), { visibility: dir < 0 ? 'visible' : 'hidden' }]];
    for (const [what, arm, ws, extra] of rows) {
      rule('panel curve', 1);
      if (held(ws, extra)) fail(`panel curve: ${name}, synthetic, the ${arm} arm: ${what} must fail`);
    }
  }
}

// Unscored boxes (task-9350f7d5eee2c573, report only): Gate A prints, per state, the oracle's boxes of
// 20x20 or more that no case scores. The viewer's picture is one: a box the gate never compares.
{
  const at = (id) => readState(`${id}.json`);
  const viewer = unscoredBoxes(at('oracle-picture-viewer'));
  rule('unscored boxes', 1);
  if (!viewer.some((e) => e.tag === 'img' && e.box.map(Math.round).join() === '436,213,256,256')) fail(`unscored boxes: oracle-picture-viewer's picture (img 436,213 256x256) is not in the unscored count (${viewer.length} boxes)`);
  // Control: a named control is never counted, nor a box that holds one, nor the conversation's.
  rule('unscored boxes', 1);
  const fake = { elements: [
    { i: 0, tag: 'div', box: [0, 0, 400, 400] },
    { i: 1, tag: 'button', label: 'Send', box: [10, 10, 40, 40], parent: 0 },
    { i: 2, tag: 'img', box: [100, 100, 50, 50] },
    { i: 3, tag: 'div', role: 'article', box: [200, 200, 100, 100] },
    { i: 4, tag: 'img', box: [210, 210, 40, 40], parent: 3 },
    { i: 5, tag: 'span', box: [300, 300, 19, 40] },
  ] };
  const got = unscoredBoxes(fake).map((e) => e.i);
  if (JSON.stringify(got) !== '[2]') fail(`unscored boxes: on the made-up state, want only the unlabelled img (2), got ${JSON.stringify(got)}`);
  // Gate A's box cases (lib/box-cases.mjs): the viewer's picture is one.
  rule('box cases', 1);
  const pic = boxElements(at('oracle-picture-viewer')).find(({ e }) => e.tag === 'img' && e.box.map(Math.round).join() === '436,213,256,256');
  if (pic?.key !== 'box:page › img#1') fail(`box cases: oracle-picture-viewer's picture is not the case box:page › img#1 (${pic?.key ?? 'none'})`);
  // Only what paints is a case: a clear wrapper (1) is not; a background (2), a top border (3), a
  // shadow (4), an img (5) and own text (6) are; a 19-wide box (7), a named control (8), the
  // control's own box again (9) and the transcript's time row (10) are not.
  rule('box cases', 1);
  const bg = { 'background-color': 'rgb(31, 31, 31)' };
  const paintState = { elements: [
    { i: 0, tag: 'div', box: [0, 0, 100, 100], style: { 'background-color': 'rgba(0, 0, 0, 0)' }, parent: 11 },
    { i: 1, tag: 'div', box: [0, 0, 90, 90], style: {}, parent: 0 },
    { i: 2, tag: 'div', box: [100, 0, 40, 40], style: bg, parent: 11 },
    { i: 3, tag: 'div', box: [150, 0, 40, 40], style: { 'border-top-width': '1px', 'border-top-color': 'rgba(245, 245, 245, 0.06)' }, parent: 11 },
    { i: 4, tag: 'div', box: [200, 0, 40, 40], style: { 'box-shadow': 'rgba(0, 0, 0, 0.5) 0px 1px 2px 0px' }, parent: 11 },
    { i: 5, tag: 'img', box: [250, 0, 40, 40], style: {}, parent: 11 },
    { i: 6, tag: 'p', box: [300, 0, 40, 40], style: {}, textLength: 12, parent: 11 },
    { i: 7, tag: 'div', box: [350, 0, 19, 40], style: bg, parent: 11 },
    { i: 8, tag: 'button', label: 'Go', box: [400, 0, 40, 40], style: bg, parent: 11 },
    { i: 9, tag: 'span', box: [400, 0, 40, 40], style: bg, parent: 8 },
    { i: 10, tag: 'time', box: [450, 0, 80, 28], style: {}, textLength: 13, parent: 11 },
    { i: 11, tag: 'div', box: [0, 0, 600, 100], style: { 'background-color': 'rgb(18, 18, 18)' } },
  ] };
  const painted = boxElements(paintState).map(({ e }) => e.i);
  if (JSON.stringify(painted) !== '[2,3,4,5,6,11]') fail(`box cases: what paints, want [2,3,4,5,6,11], got ${JSON.stringify(painted)}`);
  // Pairing by overlap, one to one, floor IoU > 0: ours has an extra painted box first and lacks one
  // of theirs. The extra reds only itself (extra) and moves nothing; the lacking one reds (missing);
  // concentric near-equal boxes pair with their own (24 and 25 of theirs; ours has only the 25: the
  // 24 is missing, never a green on the 25). A box of ours that shares no point with theirs (60,200)
  // does not pair with theirs at 0,200: both red.
  rule('box cases', 1);
  const els = (bs) => ({ page: 'rgb(18, 18, 18)', elements: bs.map(([x, y, w, h], i) => ({ i, tag: 'div', box: [x, y, w, h], style: bg })) });
  const them = els([[0, 0, 40, 40], [100, 0, 40, 40], [200, 0, 24, 24], [200, 0, 25, 25], [0, 200, 40, 40]]);
  const us = els([[50, 50, 30, 30], [0, 0, 40, 40], [100.5, 0, 40, 40], [200, 0, 25, 25], [60, 200, 40, 40]]);
  const res = boxCases(them, us).map((c) => (c.pass ? 'pass' : c.why.split(':')[0]));
  if (JSON.stringify(res) !== '["pass","pass","missing","pass","missing","extra","extra"]') fail(`box cases: pairing by overlap, want pass, pass, missing, pass, missing, extra, extra, got ${JSON.stringify(res)}`);
  // An svg by its centre, never its size: a padded 55 around a tight 33 at one centre passes; one
  // 2 pt off-centre fails. A background the colour of the box under it, opaque, is not paint (1 in 0);
  // a see-through one is (3 in 2), and so is another colour (4 in 0).
  rule('box cases', 1);
  const svg = (box) => ({ elements: [{ i: 0, tag: 'svg', box, style: {} }, { i: 1, tag: 'path', box: [box[0] + 2, box[1] + 2, 10, 10], style: {}, parent: 0 }] });
  const svgRes = [boxCases(svg([0, 0, 55, 55]), svg([11, 11, 33, 33]))[0].pass, boxCases(svg([0, 0, 55, 55]), svg([13, 11, 33, 33]))[0].pass];
  // Centre-only is for the oracle's svg alone. The oracle's 46 tile (a fill) against our 36 svg at its
  // centre is judged by the box and fails; an empty svg (no drawn part) is no paint at all, so the
  // oracle's 33 svg against our empty one at its place is missing (and ours is no extra).
  const tile = { page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'div', box: [100, 100, 46, 46], style: { 'background-color': 'rgba(245, 245, 245, 0.22)' } }] };
  const emptySvg = (box) => ({ elements: [{ i: 0, tag: 'svg', box, style: {} }, { i: 1, tag: 'g', box, style: {}, parent: 0 }] });
  const svgRes2 = [boxCases(tile, svg([105, 105, 36, 36])).map((c) => c.why?.split(' by')[0] ?? 'pass'), boxCases(svg([0, 0, 33, 33]), emptySvg([0, 0, 33, 33])).map((c) => c.why ?? 'pass')];
  if (JSON.stringify(svgRes2) !== '[["box off"],["missing"]]') fail(`box cases: centre-only for the oracle's svg only, and an svg paints only with a drawn part: want [["box off"],["missing"]], got ${JSON.stringify(svgRes2)}`);
  const same = { elements: [
    { i: 0, tag: 'div', box: [0, 0, 300, 300], style: { 'background-color': 'rgb(18, 18, 18)' } },
    { i: 1, tag: 'div', box: [10, 10, 100, 100], style: { 'background-color': 'rgb(18, 18, 18)' }, parent: 0 },
    { i: 2, tag: 'div', box: [120, 10, 100, 100], style: { 'background-color': 'rgba(245, 245, 245, 0.04)' }, parent: 0 },
    { i: 3, tag: 'div', box: [130, 20, 50, 50], style: { 'background-color': 'rgba(245, 245, 245, 0.04)' }, parent: 2 },
    { i: 4, tag: 'div', box: [10, 120, 100, 100], style: { 'background-color': 'rgb(31, 31, 31)' }, parent: 0 },
  ] };
  const sameRes = boxElements(same).map(({ e }) => e.i);
  if (JSON.stringify(svgRes) !== '[true,false]' || JSON.stringify(sameRes) !== '[0,2,3,4]') fail(`box cases: svg by centre want [true,false], got ${JSON.stringify(svgRes)}; same-colour background want [0,2,3,4], got ${JSON.stringify(sameRes)}`);
  // The perception floor: laid over what is behind it, a fill or top border must move the pixel by
  // 4/255 or more. On rgb(18,18,18) (0, which paints): a 0.01 white fill moves it 2.4 (1, no), a 0.06
  // white hairline 14 (2, yes), the same colour 0 (3, no), a 0.01 border 2.3 (4, no), a 0.02 fill 4.5
  // (5, yes), and a 0.06 hairline on a box filled the page's colour 14 (6, yes). And the
  // page-wide pairing: one box, under the page on the oracle's side and under a named button on ours,
  // is one passing case, not a missing one and an extra.
  rule('box cases', 1);
  const line = (a) => ({ 'border-top-width': '1px', 'border-top-color': `rgba(255, 255, 255, ${a})` });
  const faint = { elements: [
    { i: 0, tag: 'div', box: [0, 0, 600, 100], style: { 'background-color': 'rgb(18, 18, 18)' } },
    { i: 1, tag: 'div', box: [0, 0, 40, 40], style: { 'background-color': 'rgba(255, 255, 255, 0.01)' }, parent: 0 },
    { i: 2, tag: 'div', box: [50, 0, 40, 40], style: line(0.06), parent: 0 },
    { i: 3, tag: 'div', box: [100, 0, 40, 40], style: { 'background-color': 'rgb(18, 18, 18)' }, parent: 0 },
    { i: 4, tag: 'div', box: [150, 0, 40, 40], style: line(0.01), parent: 0 },
    { i: 5, tag: 'div', box: [200, 0, 40, 40], style: { 'background-color': 'rgba(255, 255, 255, 0.02)' }, parent: 0 },
    { i: 6, tag: 'div', box: [250, 0, 40, 40], style: { 'background-color': 'rgb(18, 18, 18)', ...line(0.06) }, parent: 0 },
  ] };
  const faintRes = boxElements(faint).map(({ e }) => e.i);
  // With no painted ancestor a box lies on the page's own background (body's): rgb(18,18,18) on a
  // page of that colour is no paint (0), rgb(31,31,31) is (1). With no page in the capture (the
  // oracle's, before `page`) what is behind is unknown: both are kept marked unknown (?), and no
  // case is made of an unknown box of theirs, nor of the box of ours it pairs with.
  const onBody = (page) => boxElements({ page, elements: [
    { i: 0, tag: 'div', box: [0, 0, 40, 40], style: { 'background-color': 'rgb(18, 18, 18)' } },
    { i: 1, tag: 'div', box: [50, 0, 40, 40], style: { 'background-color': 'rgb(31, 31, 31)' } },
  ] }).map(({ e, unknown }) => `${e.i}${unknown ? '?' : ''}`);
  // A see-through ancestor does not cover the page, so what is behind stays unknown.
  const veiled = boxElements({ elements: [
    { i: 0, tag: 'div', box: [0, 0, 400, 400], style: { 'background-color': 'rgba(0, 0, 0, 0.7)' } },
    { i: 1, tag: 'div', box: [10, 10, 40, 40], style: { 'background-color': 'rgb(31, 31, 31)' }, parent: 0 },
  ] }).map(({ e, unknown }) => `${e.i}${unknown ? '?' : ''}`);
  const bodyRes = [onBody('rgb(18, 18, 18)'), onBody(undefined), veiled];
  const onPage = { page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'div', box: [10, 10, 50, 50], style: { 'background-color': 'rgb(31, 31, 31)' } }] };
  const inButton = { page: 'rgb(18, 18, 18)', elements: [
    { i: 0, tag: 'button', label: 'Go', box: [0, 0, 100, 100] },
    { i: 1, tag: 'div', box: [10, 10, 50, 50], style: { 'background-color': 'rgb(31, 31, 31)' }, parent: 0 },
  ] };
  const pageRes = boxCases(onPage, inButton).map((c) => c.pass);
  const blind = boxCases({ elements: onPage.elements }, inButton).length;
  if (JSON.stringify(faintRes) !== '[0,2,5,6]' || JSON.stringify(pageRes) !== '[true]' || JSON.stringify(bodyRes) !== '[["1"],["0?","1?"],["0?","1?"]]' || blind !== 0) fail(`box cases: perception floor want [0,2,5,6], got ${JSON.stringify(faintRes)}; on the page's background want [["1"],["0?","1?"],["0?","1?"]], got ${JSON.stringify(bodyRes)}; behind unknown want no case, got ${blind}; page-wide pairing want [true], got ${JSON.stringify(pageRes)}`);
  // Paint that draws nothing is no paint (task-ebfec4c81747864d): each kind at the fills' 4/255
  // floor, at the box's opacity (collect.mjs `alpha`: its own times its ancestors'), on the page's
  // rgb(18,18,18). One row per kind; in each, the clear one (first) is no box, the one that shows
  // (second) is. A box with no `alpha` (the oracle's 1.2.3 captures) is at 1.
  const kinds = (a, b) => boxElements({ page: 'rgb(18, 18, 18)', elements: [{ i: 0, ...a, box: [0, 0, 40, 40] }, { i: 1, ...b, box: [50, 0, 40, 40] }] }).map(({ e }) => e.i);
  const fillOf = { tag: 'div', style: { 'background-color': 'rgb(245, 245, 245)' } };
  rule('box cases', 1);
  const byOpacity = kinds({ ...fillOf, alpha: 0.01 }, { ...fillOf, alpha: 0.5 });
  if (JSON.stringify(byOpacity) !== '[1]') fail(`box cases: a white fill at opacity 0.01 is no paint, at 0.5 it is: want [1], got ${JSON.stringify(byOpacity)}`);
  rule('box cases', 1);
  const byText = kinds({ tag: 'p', textLength: 12, style: { color: 'rgba(0, 0, 0, 0)' } }, { tag: 'p', textLength: 12, style: { color: 'rgb(245, 245, 245)' } });
  if (JSON.stringify(byText) !== '[1]') fail(`box cases: text in a clear colour is no paint, in white it is: want [1], got ${JSON.stringify(byText)}`);
  rule('box cases', 1);
  const byGradient = kinds({ tag: 'div', style: { 'background-image': 'linear-gradient(rgba(0, 0, 0, 0), rgba(255, 255, 255, 0))' } }, { tag: 'div', style: { 'background-image': 'linear-gradient(rgba(0, 0, 0, 0), rgba(255, 255, 255, 0.5))' } });
  if (JSON.stringify(byGradient) !== '[1]') fail(`box cases: a gradient whose stops are all clear is no paint, one with a stop that shows is: want [1], got ${JSON.stringify(byGradient)}`);
  // A stop in a colour function this does not read (Chrome's color(srgb ... / a) for a space-syntax
  // rgb in a gradient) beside a clear rgba one: it counts as showing, so the gradient paints (rev299's
  // round 1 on #337), and so does a shadow list written the same way.
  const byFunction = kinds({ tag: 'div', style: { 'background-image': 'linear-gradient(90deg, color(srgb 0.960784 0.960784 0.960784 / 0.4) 0%, rgba(0, 0, 0, 0) 100%)' } }, { tag: 'div', style: { 'box-shadow': 'color(srgb 1 1 1 / 0.5) 0px 0px 0px 1px, rgba(0, 0, 0, 0) 0px 0px 0px 0px' } });
  if (JSON.stringify(byFunction) !== '[0,1]') fail(`box cases: a color(srgb ...) stop or shadow beside a clear rgba one paints: want [0,1], got ${JSON.stringify(byFunction)}`);
  rule('box cases', 1);
  const byShadow = kinds({ tag: 'div', style: { 'box-shadow': 'rgba(0, 0, 0, 0) 0px 1px 2px 0px' } }, { tag: 'div', style: { 'box-shadow': 'rgba(0, 0, 0, 0.5) 0px 1px 2px 0px' } });
  if (JSON.stringify(byShadow) !== '[1]') fail(`box cases: a shadow in a clear colour is no paint, one that shows is: want [1], got ${JSON.stringify(byShadow)}`);
  // Content can pass under a positioned overlay (sticky, fixed or absolute), so what is behind it is
  // unknown (task-f7fdf44d2aa63bf3): a header whose gradient fades from the page's own colour to
  // clear, sticky, is a case, and so is the same scrim absolute (our .convo-head); the same box in
  // the flow moves no pixel over its ancestors and is none. A box inside a fixed one with an opaque
  // fill of its own lies on that fill, so behind it stays known.
  rule('box cases', 1);
  const scrim = { tag: 'header', style: { 'background-image': 'linear-gradient(rgb(18, 18, 18), rgba(0, 0, 0, 0))' } };
  const byPinned = [kinds({ ...scrim, position: 'sticky' }, scrim), kinds({ ...scrim, position: 'absolute' }, scrim)];
  const onFixed = boxElements({ page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'div', position: 'fixed', box: [0, 0, 400, 400], style: { 'background-color': 'rgb(31, 31, 31)' } }, { i: 1, tag: 'div', box: [10, 10, 40, 40], style: { 'background-color': 'rgb(31, 31, 31)' }, parent: 0 }] }).map(({ e, unknown }) => `${e.i}${unknown ? '?' : ''}`);
  if (JSON.stringify(byPinned) !== '[[0],[0]]' || JSON.stringify(onFixed) !== '["0?"]') fail(`box cases: a sticky or absolute scrim paints, the same in the flow does not: want [[0],[0]], got ${JSON.stringify(byPinned)}; inside a fixed opaque box behind is known: want ["0?"], got ${JSON.stringify(onFixed)}`);
  // Inside a pinned box behind stays unknown until an opaque fill comes first on the way up
  // (box-cases.mjs knownBehind; rev299's round 1 on #340: its pinned-ancestor arm had no row). A
  // fill the page's colour inside a sticky box is no paint over the page, but what it lies on is
  // what scrolls under the sticky box, so it is unknown; with an opaque fill between, it lies on that
  // fill, the same colour, and paints nothing.
  rule('box cases', 1);
  const sticky = { i: 0, tag: 'div', position: 'sticky', box: [0, 0, 400, 400], style: {} };
  const inPinned = (mid) => boxElements({ page: 'rgb(18, 18, 18)', elements: [sticky, ...(mid ? [{ i: 1, tag: 'div', box: [5, 5, 100, 100], style: { 'background-color': 'rgb(31, 31, 31)' }, parent: 0 }] : []),
    { i: 2, tag: 'div', box: [10, 10, 40, 40], style: { 'background-color': mid ? 'rgb(31, 31, 31)' : 'rgb(18, 18, 18)' }, parent: mid ? 1 : 0 }] }).map(({ e, unknown }) => `${e.i}${unknown ? '?' : ''}`);
  const pinRes = [inPinned(false), inPinned(true)];
  if (JSON.stringify(pinRes) !== '[["2?"],["1?"]]') fail(`box cases: inside a sticky box behind is unknown until an opaque fill: want [["2?"],["1?"]], got ${JSON.stringify(pinRes)}`);
  // An absolute box (task-203972e3d5c7cd05, box-cases.mjs absoluteKnown): a selected tile (0.22
  // white, absolute) in a fixed rgb(31,31,31) dialog. Behind it is known through its own scroller
  // ancestor (a), unknown with a sibling scroller over it (b), known with one beside it (c), and known
  // with a scroller outside the dialog over it (d); in a capture with no scroller at all (one from
  // before `scroll`) it stays unknown (e), as before the rule; and with a clear absolute box between it
  // and the dialog it is unknown (f), as a sticky or fixed one; hanging past its fill (a sticky strip's
  // shadow below the strip) it is unknown (g). One row each, so a rule broken one way reds one.
  {
    const dialog = { i: 0, tag: 'div', position: 'fixed', box: [0, 0, 400, 400], style: { 'background-color': 'rgb(31, 31, 31)' } };
    const tile = (parent) => ({ i: 2, tag: 'span', position: 'absolute', box: [100, 100, 40, 40], style: { 'background-color': 'rgba(245, 245, 245, 0.22)' }, parent });
    const scroller = (i, box, parent) => ({ i, tag: 'div', scroll: 'y', box, style: {}, ...(parent !== undefined && { parent }) });
    const tileRes = (elements) => boxElements({ page: 'rgb(18, 18, 18)', elements }).filter(({ e }) => e.i === 2).map(({ e, unknown }) => `${e.i}${unknown ? '?' : ''}`);
    const asStill = [
      ['a scroller ancestor', [dialog, scroller(1, [0, 0, 400, 400], 0), tile(1)], '["2"]'],
      ['an overlapping sibling scroller', [dialog, scroller(1, [0, 0, 400, 400], 0), tile(0)], '["2?"]'],
      ['a sibling scroller beside it', [dialog, scroller(1, [200, 0, 200, 400], 0), tile(0)], '["2"]'],
      ['a scroller outside the dialog', [{ ...dialog, parent: 3 }, scroller(1, [0, 0, 400, 400], 3), tile(0), { i: 3, tag: 'div', box: [0, 0, 800, 800], style: {} }], '["2"]'],
      ['no scroller in the capture (one from before scroll)', [dialog, { ...scroller(1, [0, 0, 400, 400], 0), scroll: undefined }, tile(1)], '["2?"]'],
      ['a clear absolute box between it and the dialog', [dialog, { ...scroller(1, [0, 0, 400, 400], 0), position: 'absolute', scroll: undefined }, tile(1), scroller(3, [500, 0, 100, 100], 0)], '["2?"]'],
      ['the tile hanging below a sticky strip, past its fill', [{ i: 0, tag: 'div', position: 'sticky', box: [0, 0, 400, 40], style: { 'background-color': 'rgb(31, 31, 31)' }, parent: 3 }, scroller(1, [500, 500, 50, 50], 3), { ...tile(0), box: [0, 40, 400, 24] }, { i: 3, tag: 'div', box: [0, 0, 800, 800], style: {} }], '["2?"]'],
    ];
    for (const [what, elements, want] of asStill) {
      rule('box cases', 1);
      const got = JSON.stringify(tileRes(elements));
      if (got !== want) fail(`box cases: an absolute tile in an opaque dialog with ${what}: want ${want}, got ${got}`);
    }
  }
  // A redacted span of theirs (a textLength, its text left out, O2) and placeholder words of ours
  // standing in for it (collect.mjs placeholder, task-f19cd92181342b3b) are one kind, a text box of
  // a length: at the same place they pair as one box case (a). A placeholder of ours with no partner
  // is an extra (b). Real words of ours stay a name, as before, so theirs stays missing there (c).
  {
    const ink = { color: 'rgba(245, 245, 245, 0.54)' };
    const redacted = { page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'span', box: [174, 437, 57, 20], style: ink, textLength: 7 }] };
    const ours = (extra) => ({ page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'span', box: [174, 437, 57, 20], style: ink, text: 'lorem i', ...extra }] });
    const res = (cs) => JSON.stringify(cs.map((c) => c.why ?? 'pass'));
    const rows = [
      ['a placeholder of ours at a redacted span of theirs is one passing case', res(boxCases(redacted, ours({ placeholder: true }))), '["pass"]'],
      ['a placeholder of ours with no partner is an extra', res(boxCases({ page: 'rgb(18, 18, 18)', elements: [] }, ours({ placeholder: true }))), '["extra: the oracle draws no box here"]'],
      ['real words of ours are a name, so the redacted span of theirs stays missing', res(boxCases(redacted, ours())), '["missing"]'],
    ];
    for (const [what, got, want] of rows) {
      rule('box cases', 1);
      if (got !== want) fail(`box cases: ${what}: want ${want}, got ${got}`);
    }
  }
  // A control whose own text is placeholder words (task-ded5283d335d8a28, controls.mjs controlName's
  // own-text arm): it is not named by them, so with no label and nothing else inside it has no name
  // (a). Control: the same button with real words is named by them (b), and with a label by the
  // label (c), so the row can tell the arm from a control that is never named.
  {
    const button = (extra) => controls({ elements: [{ i: 0, tag: 'button', box: [10, 10, 80, 30], style: {}, text: 'lorem i', ...extra }] }).map((c) => c.name);
    const rows = [
      ['a button whose own text is a placeholder is not named by it', JSON.stringify(button({ placeholder: true })), '[]'],
      ['the same button with real words is named by them', JSON.stringify(button()), '["lorem i"]'],
      ['a placeholder button with a label is named by the label', JSON.stringify(button({ placeholder: true, label: 'Weekly usage' })), '["Weekly usage"]'],
    ];
    for (const [what, got, want] of rows) {
      rule('controls', 1);
      if (got !== want) fail(`controls: ${what}: want ${want}, got ${got}`);
    }
  }
  // An icon glyph: on the oracle's side a text-less 24x24 <i> paints, and pairs with an svg by its
  // centre (a 24 svg at its place passes, 2 pt off fails); an <i> with text is text, an <i> under 20
  // is no box. On ours an empty <i> paints nothing: against the oracle's svg, or the oracle's own
  // glyph, at its place it is missing (rev299's round 1 on #330).
  rule('box cases', 1);
  const glyphs = (x) => ({ page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'i', box: [x, 0, 24, 24], style: {} }, { i: 1, tag: 'i', box: [100, 0, 16, 16], style: {} }] });
  const asSvg = (x) => ({ page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'svg', box: [x, 0, 24, 24], style: {} }, { i: 1, tag: 'path', box: [x + 4, 4, 16, 16], style: {}, parent: 0 }] });
  const glyphRes = [boxElements(glyphs(0), { oracle: true }).map(({ e }) => e.i), boxCases(glyphs(0), asSvg(0)).map((c) => c.pass), boxCases(glyphs(0), asSvg(2)).map((c) => c.pass)];
  const ourGlyph = [boxElements(glyphs(0)).map(({ e }) => e.i), boxCases(asSvg(0), glyphs(0)).map((c) => c.why ?? 'pass'), boxCases(glyphs(0), glyphs(0)).map((c) => c.why ?? 'pass')];
  if (JSON.stringify(ourGlyph) !== '[[],["missing"],["missing"]]') fail(`box cases: our empty <i> paints nothing, want [[],["missing"],["missing"]], got ${JSON.stringify(ourGlyph)}`);
  // A line: a box painted only by its top border is that border. Theirs a 216 x 1 rule at 23,503,
  // ours a 216 x 107 group whose top border is drawn half a point lower: one line, passing. Two
  // lower, the two strips share no point, so neither is the other's line: missing and extra.
  const rule1 = { page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'div', box: [23, 503, 216, 1], style: { 'border-top-width': '1px', 'border-top-color': 'rgba(255, 255, 255, 0.1)' } }] };
  const group = (y) => ({ page: 'rgb(18, 18, 18)', elements: [{ i: 0, tag: 'div', box: [23, y, 216, 107], style: { 'border-top-width': '0.5px', 'border-top-color': 'rgba(255, 255, 255, 0.1)' } }] });
  // And a line pairs by the strip it draws, not the box under it: theirs' menu item fill below the
  // rule must not pair with our group's box (it overlaps it 0.84), so the rule passes, the fill is missing.
  const item = { i: 1, tag: 'div', box: [23, 510, 216, 90], style: { 'background-color': 'rgb(31, 31, 31)' } };
  const lineRes = [boxCases(rule1, group(503.5)).map((c) => c.pass), boxCases(rule1, group(505)).map((c) => c.why?.split(':')[0] ?? 'pass'),
    boxCases({ ...rule1, elements: [...rule1.elements, item] }, group(503)).map((c) => c.why?.split(':')[0] ?? 'pass')];
  // A line paired with a fill is judged by the boxes, never by the top edge alone (rev299's round 1
  // on #330): theirs the rule, ours a 216 x 90 fill with no rule at its top, reds (our rule is
  // missing); theirs the 216 x 90 fill, ours only the rule at its top, reds (our fill is missing).
  const fill = { page: 'rgb(18, 18, 18)', elements: [{ ...item, i: 0, box: [23, 503, 216, 90] }] };
  const mixed = [boxCases(rule1, fill).map((c) => c.why?.split(' by')[0] ?? 'pass'), boxCases(fill, rule1).map((c) => c.why?.split(' by')[0] ?? 'pass')];
  if (JSON.stringify(mixed) !== '[["box off"],["box off"]]') fail(`box cases: a line paired with a fill, want [["box off"],["box off"]], got ${JSON.stringify(mixed)}`);
  // Card parts pair by overlap within a kind, never by order: ours has one more box part above the
  // two of theirs, which still pass; theirs' third, shifted 5 on ours, fails alone; and theirs' img
  // at the place of our extra box is missing: a part pairs only with a part of its own kind.
  const fileCard = (boxes, img) => ({ elements: [
    { i: 0, tag: 'div', role: 'article', box: [100, 0, 300, 400], style: {} },
    ...boxes.map((b, k) => ({ i: k + 1, tag: 'div', box: b, style: { 'background-color': 'rgb(37, 37, 37)' }, parent: 0 })),
    ...(img ? [{ i: boxes.length + 1, tag: 'img', box: img, style: { 'background-color': 'rgb(37, 37, 37)' }, parent: 0 }] : []),
  ] });
  const cardRes = cardCases(fileCard([[100, 100, 200, 72], [100, 180, 200, 72], [100, 260, 200, 72]], [100, 20, 200, 72]), fileCard([[100, 20, 200, 72], [100, 100, 200, 72], [100, 180, 200, 72], [100, 265, 200, 72]])).filter((c) => !c.key.endsWith('parts')).map((c) => c.pass);
  if (JSON.stringify(glyphRes) !== '[[0],[true],[false]]' || JSON.stringify(lineRes) !== '[[true],["missing","extra"],["pass","missing"]]' || JSON.stringify(cardRes) !== '[true,true,false,false]') fail(`box cases: icon glyph want [[0],[true],[false]], got ${JSON.stringify(glyphRes)}; line want [[true],["missing","extra"],["pass","missing"]], got ${JSON.stringify(lineRes)}; card parts by overlap want [true,true,false,false], got ${JSON.stringify(cardRes)}`);
}

// Press guard (the sweep's last look before a press, task-1c715b946dff6176, task-7521aa645350a9ed): the
// picked element is held in the page right after the pick (markPicked, found by collect's index and
// checked by its box and visible name), and the press must reach that very element (the nearest
// pressable ancestor-or-self of what is under the point), still in the picked box; a zero-size box is
// refused; pressLabel takes only the viewer's two openers. Run on a stand-in document whose elements
// answer what the page functions ask (closest, text, boxes, styles, aria-labels).
{
  let all = [];
  const view = { innerWidth: 1040, innerHeight: 760, __sweepPicked: null, getComputedStyle: (e) => e.style };
  const el = (tag, { label = null, text = '', role = null, rect, parent = null, style = {} }) => {
    const attrs = { ...(label ? { 'aria-label': label } : {}), ...(role ? { role } : {}) };
    const e = { tagName: tag.toUpperCase(), parentElement: parent, attrs, kids: [], rect, style: { visibility: 'visible', display: 'block', opacity: '1', ...style }, childNodes: text ? [{ nodeType: 3, textContent: text }] : [],
      getAttribute: (k) => attrs[k] ?? null };
    e.getBoundingClientRect = () => ({ x: e.rect[0], y: e.rect[1], width: e.rect[2], height: e.rect[3], left: e.rect[0], top: e.rect[1], right: e.rect[0] + e.rect[2], bottom: e.rect[1] + e.rect[3] });
    // A selector list of tag, tag[attr], [attr] and [attr=value] parts, as underPoint's PRESSABLE is.
    e.matches = (sel) => sel.split(',').map((x) => x.trim().match(/^(\w+)?(?:\[([\w-]+)(?:=([\w-]+))?\])?$/)).some((m) => m && (!m[1] || m[1].toUpperCase() === e.tagName) && (!m[2] || (m[2] in attrs && (m[3] === undefined || attrs[m[2]] === m[3]))) && (m[1] || m[2]));
    e.closest = (sel) => { for (let x = e; x; x = x.parentElement) if (x.matches(sel)) return x; return null; };
    e.querySelectorAll = () => { const out = []; const walk = (x) => x.kids.forEach((k) => { out.push(k); walk(k); }); walk(e); return out; };
    if (parent) parent.kids.push(e);
    all.push(e);
    return e;
  };
  const doc = (top, body) => ({ defaultView: view, body, elementFromPoint: () => top });
  const OPEN = 'Open image full screen', TILE = [386, 398, 156, 156], ROW = [600, 300, 200, 36], SET = [17, 698, 54, 54];
  const at = (box) => [box[0] + box[2] / 2, box[1] + box[3] / 2];
  const fresh = () => {
    all = []; delete view.__sweepPicked;
    const body = el('body', { rect: [0, 0, 1040, 760] });
    const tile = el('button', { label: OPEN, rect: TILE, parent: body }), img = el('img', { rect: TILE, parent: tile });
    const settings = el('button', { rect: SET, parent: body }), inner = el('span', { text: 'Settings', rect: SET, parent: settings });
    const menu = el('div', { role: 'menu', rect: [600, 264, 200, 108], parent: body }), row = el('div', { role: 'menuitem', text: 'Settings', rect: ROW, parent: menu });
    return { body, tile, img, settings, inner, menu, row };
  };
  // underPoint: [name, scene → [under the point, picked box, the held element], want].
  for (const [name, scene, want] of [
    ['the held tile itself under the point', ({ tile }) => [tile, TILE, tile], true],
    ["the held tile's own picture under the point (the press reaches its button)", ({ img, tile }) => [img, TILE, tile], true],
    ['a toast over the tile (nothing pressable under the point)', ({ body, tile }) => [el('div', { label: 'Saved', rect: [300, 420, 400, 60], parent: body }), TILE, tile], false],
    ['the right box with another label', ({ body, tile }) => [el('button', { label: 'Open the remaining 3 images full screen', rect: TILE, parent: body }), TILE, tile], false],
    ['nothing under the point', ({ tile }) => [null, TILE, tile], false],
    ['nothing held (markPicked did not run, or refused)', ({ tile }) => [tile, TILE, null], false],
    ['a plain press on the held control, reached through the text inside it', ({ inner, settings }) => [inner, SET, settings], true],
    ['a plain press with nothing pressable under the point', ({ body, settings }) => [el('div', { rect: [0, 600, 300, 160], parent: body }), SET, settings], false],
    // rev299 on #318 (b08f9a5 let each through):
    ['a label on a held parent, and a pressable child fills it ("Delete image" under the point)', ({ body }) => { const wrap = el('div', { label: OPEN, rect: TILE, parent: body }); return [el('button', { label: 'Delete image', rect: TILE, parent: wrap }), TILE, wrap]; }, false],
    ['a plain press after a one-row scroll: "Sign out" now in the held "Settings" box', ({ menu, row }) => [el('div', { role: 'menuitem', text: 'Sign out', rect: ROW, parent: menu }), ROW, row], false],
    ['two tiles swapped by a one-tile scroll', ({ body, tile }) => { tile.rect = [230, 398, 156, 156]; return [el('button', { label: OPEN, rect: TILE, parent: body }), TILE, tile]; }, false],
    ['a zero-size picked box, a button over its corner', ({ body }) => { const wrap = el('div', { rect: [17, 698, 0, 0], parent: body }); return [el('button', { text: 'Settings', rect: [7, 688, 40, 40], parent: wrap }), [17, 698, 0, 0], wrap]; }, false],
    ['a zero-size picked box that is itself pressable and held', ({ body }) => { const zero = el('button', { rect: [17, 698, 0, 0], parent: body }); return [el('span', { text: 'Settings', rect: [7, 688, 40, 40], parent: zero }), [17, 698, 0, 0], zero]; }, false],
    ['the held tile moved 10 px after the pick (only its box tells)', ({ tile }) => { tile.rect = [396, 398, 156, 156]; return [tile, TILE, tile]; }, false],
    // rev299 on #318's PASS (ac63acd let each through): a same-named twin in the picked box.
    ['a plain press: a second "Settings", scrolled up from below the fold, now in the held one\'s box', ({ menu, row }) => { row.rect = [600, 264, 200, 36]; return [el('div', { role: 'menuitem', text: 'Settings', rect: ROW, parent: menu }), ROW, row]; }, false],
    ['pressLabel: the held tile scrolled off the top, the next tile by that label now in its box', ({ body, tile }) => { tile.rect = [386, -170, 156, 156]; return [el('button', { label: OPEN, rect: TILE, parent: body }), TILE, tile]; }, false],
    ['pressLabel: an opacity-0 twin over the held tile turns visible', ({ body, tile }) => [el('button', { label: OPEN, rect: TILE, parent: body }), TILE, tile], false],
    ['control: the second of two tiles, held, under the point', ({ body }) => { const second = el('button', { label: OPEN, rect: [560, 398, 156, 156], parent: body }); return [second, [560, 398, 156, 156], second]; }, true],
  ]) {
    rule('press guard', 1);
    const s = fresh();
    const [top, box, held] = scene(s);
    view.__sweepPicked = held;
    const got = underPoint(...at(box), box, doc(top, s.body));
    if (got.ok !== want) fail(`press guard: ${name}: ok ${got.ok} (under ${got.under}), want ${want}`);
  }
  // markPicked: [name, scene → [collect's index, picked box, picked name, the element it must hold or null]].
  for (const [name, scene] of [
    // Counted as collect counts: body's children in document order, the hidden and the zero-size left out.
    ['holds the element collect gave that index, counting past a hidden and a zero-size one', ({ body }) => { el('div', { rect: [0, 0, 10, 10], parent: body, style: { display: 'none' } }); el('div', { rect: [0, 0, 0, 10], parent: body }); const b = el('button', { label: 'Close', rect: [900, 20, 30, 30], parent: body }); return [all.filter((x) => x !== body && x.rect[2] >= 1 && x.rect[3] >= 1 && x.style.display !== 'none').indexOf(b), [900, 20, 30, 30], 'Close', b]; }],
    ['refuses when that element moved between the pick and the mark', ({ tile }) => { tile.rect = [396, 398, 156, 156]; return [0, TILE, OPEN, null]; }],
    ['refuses when that index now holds another name', ({ row }) => { row.childNodes = [{ nodeType: 3, textContent: 'Sign out' }]; return [5, ROW, 'Settings', null]; }],
    // ac63acd read the first text inside, hidden or not, so a hidden first span made a good press refuse.
    ['a hidden first span inside the control: its visible text is its name, and the press goes', ({ body }) => { const b = el('button', { rect: [17, 600, 80, 30], parent: body }); el('span', { text: 'Beta', rect: [17, 600, 30, 30], parent: b, style: { display: 'none' } }); el('span', { text: 'Settings', rect: [47, 600, 50, 30], parent: b }); return [all.filter((x) => x !== body && x.rect[2] >= 1 && x.rect[3] >= 1 && x.style.display !== 'none').indexOf(b), [17, 600, 80, 30], 'Settings', b]; }],
  ]) {
    rule('press guard', 1);
    const s = fresh();
    const [i, box, want, held] = scene(s);
    const got = markPicked(i, box, want, doc(null, s.body));
    // A refusal leaves nothing on the window, not even a null (rev299 on #321).
    if (got.ok !== (held !== null) || (view.__sweepPicked ?? null) !== held || ('__sweepPicked' in view) !== (held !== null)) fail(`press guard: markPicked ${name}: ok ${got.ok} (${got.under}), held ${'__sweepPicked' in view ? view.__sweepPicked?.tagName ?? String(view.__sweepPicked) : 'nothing on the window'}`);
  }
  // markPicked's refusal says which changed: the box or the name (rev299's nit on #321).
  rule('press guard', 1);
  {
    const s = fresh(); s.tile.rect = [396, 398, 156, 156];
    const moved = markPicked(0, TILE, OPEN, doc(null, s.body)).under;
    const s2 = fresh(); s2.row.childNodes = [{ nodeType: 3, textContent: 'Sign out' }];
    const renamed = markPicked(5, ROW, 'Settings', doc(null, s2.body)).under;
    if (!/moved from the picked box/.test(moved) || /not the picked/.test(moved) || !/now named "Sign out", not the picked "Settings"/.test(renamed)) fail(`press guard: markPicked's refusal does not say which changed: ${JSON.stringify([moved, renamed])}`);
  }
  // press() itself, run as sweep.mjs's own text with stand-ins: whatever way it ends (pressed, refused,
  // or a throw after the mark), nothing of the pick is left on the window. cf8a058 left null on
  // every path and the held button on four throws (rev299 on #321).
  {
    const sweep = read('scripts/oracle/sweep.mjs');
    const from = sweep.indexOf('async function press('), to = sweep.indexOf('\n}\n', from) + 2;
    for (const [name, failAt, want] of [
      ['the press goes', null, /^pressed$/],
      ['the mark refuses: the control moved before it', 'mark', /^refusing.*moved from the picked box/],
      ['open -a fails after the mark', 'open', /no such app/],
      ['bringToFront fails after the mark', 'Page.bringToFront', /bringToFront failed/],
      ['mouseMoved fails after the mark', 'mouseMoved', /mouseMoved failed/],
      ['underPoint refuses: a twin took the box', 'under', /^refusing.*another element than the picked one/],
      ['mousePressed fails after underPoint said yes', 'mousePressed', /mousePressed failed/],
    ]) {
      rule('press guard', 1);
      all = []; delete view.__sweepPicked;
      const body = el('body', { rect: [0, 0, 1040, 760] });
      const button = el('button', { rect: SET, parent: body }), inner = el('span', { text: 'Settings', rect: SET, parent: button });
      const state = { elements: [{ i: 0, tag: 'button', box: SET, style: {} }, { i: 1, parent: 0, tag: 'span', text: 'Settings', box: SET, style: {} }] };
      const collect = () => state;
      const page = {
        evaluate: async (f, ...a) => {
          if (f === collect) return state;
          if (f === markPicked && failAt === 'mark') button.rect = [27, 698, 54, 54];
          if (f === markPicked && failAt !== 'mark') button.rect = SET;
          const top = failAt === 'under' ? el('button', { text: 'Settings', rect: SET, parent: body }) : inner;
          return f(...a, doc(top, body));
        },
        send: async (m, p) => { if (m === failAt || p?.type === failAt) throw new Error(`${m === failAt ? m : p.type} failed`); },
      };
      const deps = { mayPress: () => true, labelPressAllowed, VIEWER, page, collect, pickByLabel, controls, markPicked, pickedName, underPoint, dropPicked, wait: async () => {}, execFileSync: () => { if (failAt === 'open') throw new Error('open -a Grok Bot: no such app'); } };
      let got;
      try { await new Function(...Object.keys(deps), `return ${sweep.slice(from, to)}`)(...Object.values(deps))('Settings'); got = 'pressed'; } catch (e) { got = e.message; }
      if (!want.test(got) || '__sweepPicked' in view) fail(`press guard: press(), ${name}: ended "${got}", and the window ${'__sweepPicked' in view ? `still has __sweepPicked (${view.__sweepPicked?.tagName ?? String(view.__sweepPicked)})` : 'is clean'}`);
    }
  }
  // markPicked counts as collect does: collect.mjs's own two skip conditions, word for word.
  rule('press guard', 1);
  {
    const src = read('scripts/oracle/collect.mjs'), mark = markPicked.toString().replace(/view\.innerWidth/g, 'innerWidth').replace(/view\.innerHeight/g, 'innerHeight');
    const skips = [...src.matchAll(/if \(([^\n]*?)\) continue;/g)].map((m) => m[1]).filter((c) => /width < 1|visibility/.test(c));
    if (skips.length !== 2 || !skips.every((c) => mark.includes(c)) || !/document\.body\.querySelectorAll\('\*'\)/.test(src) || !/doc\.body\.querySelectorAll\('\*'\)/.test(mark)) fail(`press guard: markPicked no longer counts elements as collect.mjs does (${skips.length} skip conditions read from collect.mjs)`);
  }
  for (const [name, want] of [[OPEN, true], ['Open the remaining 3 images full screen', true], ['Settings', false], ['Close', false], ['Open image', false]]) {
    rule('press guard', 1);
    if (labelPressAllowed(name) !== want) fail(`press guard: pressLabel "${name}": allowed ${!want}, want ${want}`);
  }
}

// Behaviour rules run by name: gate-fast runs only the rules a pull request reaches (scripts/gate-fast.mjs),
// so each rule call in behaviour.mjs reads if (want('<its file>')) …, the name being the lib file the function
// comes from. Ungated, a rule would run in every gate-fast run; under another name, it would run when that
// other file changed and not when its own did. A call that loads its own page (passes open) runs through
// retry(() => …), so a flake is FLAKY and not a red; one that goes on from the page before it does not, as a
// second run would start on its own leftovers: it runs through oneTry(() => …). Either way one that stops ends alone,
// and the rules after it still run; called bare, it would take the whole run with it.
{
  const lines = read('scripts', 'behaviour.mjs').split('\n');
  const from = new Map();
  for (const l of lines) { const m = /^import \{ ([^}]+) \} from '\.\/lib\/([\w-]+)\.mjs';$/.exec(l); if (m) for (const n of m[1].split(',')) from.set(n.trim().split(' as ').pop().trim(), m[2]); }
  lines.forEach((l, i) => {
    const m = /^\s*(?:if \(want\('([^']+)'\)\) )?await (?:(retry|oneTry)\(\(\) => )?([\w$]+)\(/.exec(l);
    if (!m || !from.has(m[3])) return;
    rule('behaviour by name', 1);
    const [, id, again, fn] = m;
    const end = callEnd(lines, i);
    const opens = /\bopen\b/.test(lines.slice(i, end + 1).join('\n'));
    const want = opens ? `if (want('${from.get(fn)}')) await retry(() => ${fn}(…))` : `if (want('${from.get(fn)}')) await oneTry(() => ${fn}(…))`;
    if (!id) fail(`behaviour by name: behaviour.mjs line ${i + 1} runs ${fn} for every pull request: write ${want}`);
    else if (id !== from.get(fn)) fail(`behaviour by name: behaviour.mjs line ${i + 1} runs ${fn} as '${id}', but it comes from lib/${from.get(fn)}.mjs`);
    else if (again !== (opens ? 'retry' : 'oneTry')) fail(`behaviour by name: behaviour.mjs line ${i + 1}: ${fn} ${opens ? 'loads its own page, so a flake should be retried' : 'goes on from the page before it, so it runs once and ends alone'}: write ${want}`);
  });
}

// gate-fast's plan, on the changes that broke main after merging on check alone and on the edges: a change to
// speak.ts runs voice-chat (#560), one to transcript.css print-all (#722), a shared file or the behaviour
// harness every rule, docs none, anything else at least the core rules.
{
  const cases = [
    [['app/src/chat/speak.ts'], (p) => p.mode === 'some' && p.ids.includes('voice-chat'), 'runs voice-chat'],
    [['app/src/styles/transcript.css', 'app/src/components/MessageActions.tsx'], (p) => p.mode === 'some' && p.ids.includes('print-all'), 'runs print-all'],
    [['app/src/styles.css'], (p) => p.mode === 'all', 'runs every rule'],
    [['app/src/components/Shell.tsx', 'README.md'], (p) => p.mode === 'all', 'runs every rule'],
    [['scripts/lib/data.mjs'], (p) => p.mode === 'all', 'runs every rule: the harness'],
    [['README.md', 'docs/ROADMAP.md'], (p) => p.mode === 'none', 'runs nothing'],
    [['scripts/board.mjs'], (p) => p.mode === 'some' && CORE.every((id) => p.ids.includes(id)), 'runs the core rules'],
    [['scripts/lib/print-all.mjs'], (p) => p.mode === 'some' && p.ids.includes('print-all'), 'runs print-all'],
    [['app/src/chat/previews.ts'], (p) => p.mode === 'some' && p.ids.includes('preview-cut'), 'runs preview-cut (it imports /src/chat/previews.ts)'],
    [['scripts/oracle/recipes.mjs'], (p) => p.mode === 'some' && p.ids.includes('shift-enter'), 'runs shift-enter (its file imports it)'],
    [['app/src/server/barkpark.ts'], (p) => p.mode === 'all', 'runs every rule: the server is shared'],
  ];
  for (const [changed, ok, what] of cases) {
    rule('gate-fast plan', 1);
    const p = plan(changed);
    if (!ok(p)) fail(`gate-fast plan: ${changed.join(' + ')} should run ${what.replace(/^runs /, '')}; it ${p.mode === 'all' ? 'runs every rule' : p.mode === 'none' ? 'runs none' : `runs ${p.ids.join(', ')}`}`);
  }
  // A CSS change picks by the blocks it is in: a declaration edited inside .away {} runs away-card, and one
  // edited in another block of the same file does not pull it in.
  {
    const lines = read('app', 'src', 'styles', 'convo.css').split('\n');
    const at = lines.findIndex((l) => /^\s*\.away\b[^{]*\{/.test(l));
    rule('gate-fast plan', 1);
    if (at < 0) fail('gate-fast plan: convo.css has no .away block for the CSS case');
    else {
      const decl = lines.findIndex((l, i) => i >= at && /;/.test(l));
      const p = plan(['app/src/styles/convo.css'], { diffLines: () => [{ a: decl + 1, b: decl + 1, text: ['  padding: 0;'] }] });
      if (!p.ids.includes('away-card')) fail(`gate-fast plan: a declaration edited in convo.css's .away block (line ${decl + 1}) should run away-card; it runs ${p.ids.join(', ')}`);
    }
  }
  // A change in a block with no class (:root's custom properties) counts every class the file defines: the
  // large-text line in transcript.css runs text-size.
  {
    const lines = read('app', 'src', 'styles', 'transcript.css').split('\n');
    const at = lines.findIndex((l) => /^:root\[/.test(l));
    rule('gate-fast plan', 1);
    if (at < 0) fail('gate-fast plan: transcript.css has no :root[...] line for the CSS case');
    else {
      const p = plan(['app/src/styles/transcript.css'], { diffLines: () => [{ a: at + 1, b: at + 1, text: [lines[at]] }] });
      if (!p.ids.includes('text-size')) fail(`gate-fast plan: a change to transcript.css line ${at + 1} (${lines[at].trim().slice(0, 40)}) should run text-size; it runs ${p.ids.join(', ')}`);
    }
  }
  rule('gate-fast plan', 1);
  const missing = CORE.filter((id) => !behaviourRules().rules.has(id));
  if (missing.length) fail(`gate-fast plan: CORE names ${missing.join(', ')}, which behaviour.mjs does not run behind want()`);
}

// Scripts parse: a script that does not parse lands red here, not only in the macOS gate job
// (behaviour.mjs) or in no CI job at all (turn-live.mjs, cancel-live.mjs, scripts/oracle/*.mjs). Parse
// only: node --check resolves no import, so a missing module or export still passes. Every tracked
// scripts/ .mjs, .js or .cjs file and any file whose shebang names node goes through node --check;
// every .sh and any shebang naming sh through sh -n, or bash -n when it names bash
// (scripts/vm/barkbot-owner-setup); any shebang naming python3 through Python's own parser
// (scripts/locked/claude); any other shebang fails as unchecked. Eight at a time. CI's sh is
// dash, stricter than macOS's bash 3.2, so CI is the authority on a shell script.
{
  const run = promisify(execFile);
  const files = tracked.filter((f) => f.startsWith('scripts/'));
  const jobs = [];
  for (const f of files) {
    const first = read(f).split('\n')[0], bang = first.startsWith('#!') ? first : '';
    if (/\.(mjs|js|cjs)$/.test(f) || /\bnode\b/.test(bang)) jobs.push([f, process.execPath, ['--check', path(f)]]);
    else if (f.endsWith('.sh') || /\b(ba)?sh\b/.test(bang)) jobs.push([f, /\bbash\b/.test(bang) ? 'bash' : 'sh', ['-n', path(f)]]);
    else if (/\bpython3\b/.test(bang)) jobs.push([f, 'python3', ['-I', '-c', 'import ast, sys; ast.parse(open(sys.argv[1], encoding="utf-8").read())', path(f)]]);
    else if (bang) { rule('scripts parse', 1); fail(`scripts parse: ${f} starts ${bang}, which this rule cannot check: add its parser in check.mjs`); }
  }
  const one = async ([f, cmd, args]) => {
    rule('scripts parse', 1);
    try { await run(cmd, args, { cwd: path(), timeout: 30000 }); } catch (e) {
      // node --check: the error line (SyntaxError: …) and where (file:line); sh -n: its first line.
      const lines = String(e.stderr ?? '').split('\n').map((l) => l.trim().replace(`${path(f)}: `, '')).filter(Boolean);
      const at = lines.find((l) => l.startsWith(path(f)))?.slice(path(f).length);
      const line = (lines.find((l) => /^\w*Error\b/.test(l)) ?? lines[0] ?? e.message.split('\n')[0]) + (at && /^:\d+$/.test(at) ? ` (line ${at.slice(1)})` : '');
      fail(`scripts parse: ${f} does not parse: ${line}`);
    }
  };
  for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map(one));
}

// Settings descriptions: a gate scene shows a wrapped one its capture holds as placeholder words of
// the captured length (SettingsParts.tsx Description), so each `len` in SettingsPages.tsx is the
// length some capture shows under that label, and a row a capture shows as a length has its `len`
// (else the scene draws bars and Gate A reads the oracle's text box as missing).
{
  const src = read('app/src/components/overlays/SettingsPages.tsx');
  const shown = new Map();
  for (const [f, capture] of captures) if (f.startsWith('oracle-settings')) for (const [label, n] of capturedDescs(capture)) shown.set(label, [...(shown.get(label) ?? []), [f, n]]);
  const given = new Map(sourceDescs(src));
  for (const [label, n] of given) {
    rule('settings descriptions', 1);
    const at = shown.get(label);
    if (!at) fail(`settings descriptions: "${label}" has len ${n} in SettingsPages.tsx, but no oracle-settings capture shows a description under it`);
    else for (const [f, m] of at) if (m !== n) fail(`settings descriptions: "${label}" has len ${n} in SettingsPages.tsx, ${f} shows ${m}`);
  }
  for (const [label, at] of shown) {
    if (given.has(label) || !src.includes(`<DescRow label="${label}"`)) continue;
    rule('settings descriptions', 1);
    fail(`settings descriptions: ${at[0][0]} shows "${label}"'s description as ${at[0][1]} characters; give its DescRow desc={{lines: 2, len: ${at[0][1]}}}`);
  }
}

// Get mobile's picture stand-ins: the plain squares GetMobile.tsx draws (Art) sit where
// oracle-get-mobile draws the app's mark and the QR code (else Gate A reads box:page › svg#1 and
// box:page › img#1 as missing).
{
  const want = capturedMobileArt(captures.get('oracle-get-mobile.json'));
  const got = sourceMobileArt(read('app/src/components/overlays/GetMobile.tsx'));
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.05);
  for (const [part, name, what] of [['mark', 'markArt', "the app's mark"], ['code', 'codeArt', 'the QR code']]) {
    rule('get mobile picture stand-ins', 1);
    if (!want[part] || !same(got[part], want[part])) fail(`get mobile picture stand-ins: ${name} in GetMobile.tsx is ${JSON.stringify(got[part])}, oracle-get-mobile draws ${what} at ${JSON.stringify(want[part])}`);
  }
}

// Settings > Computer's device line: where a capture shows it as "Computer · Online now" (1.3.0 caught
// the owner's Mac online), the Settings overlay and page must carry that state to DeviceState, and
// its dot must use the captured fill. The fixture has no absolute last-opened time.
{
  const devices = read('app/src/gate/transcripts.ts').match(/export const devices[^=]*= \{([^}]*)\}/)?.[1] ?? '';
  const pages = read('app/src/components/overlays/SettingsPages.tsx');
  const scenes = read('app/src/gate/scenes.ts');
  const shell = read('app/src/components/Shell.tsx');
  const settings = read('app/src/components/overlays/Settings.tsx');
  const overlays = read('app/src/components/overlays/index.tsx');
  const computerOverlay = overlays.match(/'settings-computer':\s*\([^)]*\)\s*=>\s*<Settings\b([\s\S]*?)\/>/)?.[1];
  const css = read('app/src/styles/settings.css').match(/\.set-dot\.on \{[^}]*background: rgb\((\d+) (\d+) (\d+)\)/);
  for (const [f, capture] of captures) {
    const line = capture.elements.find((e) => e.text === 'Computer · Online now');
    if (!line) continue;
    const id = f.replace(/\.json$/, '');
    rule('settings device line', 1);
    if (!devices.includes(`${JSON.stringify(id)}: "Online now"`)) fail(`settings device line: ${f} shows "Computer · Online now", but app/src/gate/transcripts.ts devices does not feed it to ${id}'s scene (node scripts/transcript-scenes.mjs)`);
    if (!/devices\[id\] === 'Online now' \? \{online: true\}/.test(scenes)) fail('settings device line: gate/scenes.ts sceneFor does not turn a devices entry into the scene\'s online');
    if (!/<Overlay\s+name=\{scene\.overlay\}\s+scene=\{scene\}/.test(shell)) fail('settings device line: Shell.tsx must pass the scene to Overlay');
    if (!computerOverlay?.includes('online={scene?.online}')) fail('settings device line: the settings-computer overlay must pass the scene\'s online state to Settings');
    if (!/<Page\s[^>]*\bonline=\{online\}/.test(settings) || !/<DeviceState\s[^>]*\bonline=\{online\}/.test(pages)) {
      fail('settings device line: Settings and ComputerPage must pass online to DeviceState');
    }
    if (!pages.includes("'Computer · Online now'")) fail(`settings device line: ${f} reads "Computer · Online now"; SettingsPages.tsx DeviceState draws other words`);
    const dot = capture.elements.find((e) => e.parent === line.i && e.box[2] <= 8)?.style?.['background-color'];
    const ours = css && `rgb(${css[1]}, ${css[2]}, ${css[3]})`;
    if (!dot || ours !== dot) fail(`settings device line: ${f} draws Online now's dot ${dot ?? '(none found)'}; settings.css .set-dot.on is ${ours ?? '(no rgb background)'}`);
    rule('settings device timestamp', 1);
    if (/\bseen\s*:/.test(scenes)) fail(`settings device timestamp: ${f} supplies no absolute last-opened time; sceneFor must leave seen unset`);
  }
}

// Connect apps' logo stand-ins: each plain square ConnectApps.tsx draws (Art) sits where
// oracle-connect-apps draws that app's or plugin avatar's logo, and every captured logo has one
// (else Gate A reads the oracle's img as missing, box:control:Open <app> › img#1).
{
  const want = capturedArt(captures.get('oracle-connect-apps.json'));
  const got = sourceArt(read('app/src/components/overlays/data.ts'));
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.05);
  for (const [name, box] of want.apps) {
    rule('connect logo stand-ins', 1);
    if (!same(got.apps.get(name), box)) fail(`connect logo stand-ins: ${name}'s art in overlays/data.ts is ${JSON.stringify(got.apps.get(name) ?? null)}, oracle-connect-apps draws its logo at ${JSON.stringify(box)} in the tile`);
  }
  for (const name of got.apps.keys()) if (!want.apps.has(name)) fail(`connect logo stand-ins: ${name} has art in overlays/data.ts, but oracle-connect-apps draws no logo in its tile`);
  rule('connect logo stand-ins', 1);
  if (want.avatars.length !== 4 || !want.avatars.every((box, i) => same(got.avatars[i], box))) fail(`connect logo stand-ins: pluginAvatars' art in overlays/data.ts is ${JSON.stringify(got.avatars)}, oracle-connect-apps draws Your plugins' logos at ${JSON.stringify(want.avatars)}`);
}

// Settings' General pictures: each plain square Settings.tsx draws (Art) sits where oracle-settings
// draws the promo's art, its four logos and the owner's photo, and the promo copy's placeholder is the
// captured length (else Gate A reads box:page › img#1-5, the photo's img#1 and p#1 as missing).
{
  const want = capturedSettingsArt(captures.get('oracle-settings.json'));
  const got = sourceSettingsArt(read('app/src/components/overlays/Settings.tsx'));
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.05);
  for (const part of ['promo', 'photo']) {
    rule('settings picture stand-ins', 1);
    if (!want[part] || !same(got[part], want[part])) fail(`settings picture stand-ins: ${part} in Settings.tsx is ${JSON.stringify(got[part])}, oracle-settings draws it at ${JSON.stringify(want[part])}`);
  }
  rule('settings picture stand-ins', 1);
  if (want.logos.length !== 4 || got.logos.length !== 4 || !want.logos.every((box, i) => same(got.logos[i], box))) fail(`settings picture stand-ins: promoLogos in Settings.tsx are ${JSON.stringify(got.logos)}, oracle-settings draws the promo's logos at ${JSON.stringify(want.logos)}`);
  rule('settings picture stand-ins', 1);
  if (got.promoLen !== want.promoLen) fail(`settings picture stand-ins: PROMO_LEN in Settings.tsx is ${got.promoLen}, oracle-settings keeps the promo's copy as ${want.promoLen} characters`);
}

// F4: the Computer card asleep breathes and three z's rise, as the turn traces recorded it; details.css
// keeps the traces' keyframes and times, and its z places put every 1.3.0 capture's z's where the
// keyframes say (scripts/lib/computer-zzz.mjs). Each capture held is one more count.
{
  const { reds, held } = zzzReds(read('app/src/styles/details.css'), [...captures.values()]);
  rule('computer asleep zzz', 1 + held);
  for (const r of reds) fail(`computer asleep zzz: ${r}`);
}

// No skip-pass: every rule must have checked something. The list is every name this file passes to
// rule(), read from its own source, so a new rule cannot be left off (panel curve and controls were).
// A rule() whose name is not a plain quoted string could not be read, so that fails too.
{
  const own = readFileSync(new URL(import.meta.url), 'utf8');
  const names = new Set([...own.matchAll(/\brule\s*\(\s*'([^'\\\n]+)'/g)].map((m) => m[1]));
  const calls = [...own.matchAll(/\brule\s*\((?!\s*\))/g)].length; // rule() with nothing inside is this file's prose
  if (calls !== [...own.matchAll(/\brule\s*\(\s*'[^'\\\n]+'/g)].length) fail('no skip-pass: a rule() call in check.mjs names its rule with something other than a quoted string, so this list cannot read it');
  if (names.size < 20) fail(`no skip-pass: only ${names.size} rule names read from check.mjs`);
  for (const name of names) if (!ran[name]) fail(`${name}: checked nothing`);
}

const summary = Object.entries(ran).map(([k, v]) => `${k} ${v}`).join(' · ');
if (fails.length) {
  console.error(fails.map((f) => `✗ ${f}`).join('\n'));
  console.error(`\ncheck: ${fails.length} failure(s) · ${summary}`);
  process.exit(1);
}
console.log(`check: ok · ${summary}`);
