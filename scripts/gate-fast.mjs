// Gate fast: which behaviour rules a change can reach, so a pull request runs those and not all of them.
// The full behaviour run (gate-a, scripts/behaviour.mjs) takes about 32 minutes; it still runs on every
// push to main. Before a merge, gate-fast runs the rules this picks (behaviour.mjs --only), plus CORE.
//
//   node scripts/gate-fast.mjs --base <ref> [--head <ref>] [--out <file>]
//
// Writes the picked rule ids to --out, one per line, or the word ALL when every rule must run. Prints why
// each changed file picked what it did. Under GitHub Actions it also sets the step output mode (none,
// some or all) and writes the same explanation to the job summary.
//
// A rule is a rule file under scripts/lib that behaviour.mjs runs behind want('<its name>'), or one of
// behaviour.mjs's own sections behind want('inline:<name>'). What a changed file picks:
// - SHARED files (the app's shell, global styles, the build, the behaviour harness): every rule.
// - An app file: each rule whose source names the file (Composer.tsx, app/src/chat/speak.ts), and each rule
//   that queries a CSS class the file defines, unless more than PLUMBING rules query that class (.bubble,
//   .prompt: those only find their way to the subject, and CORE covers them). A file no rule reaches this way
//   picks the rules of the files that import it, nearest first; a file nothing reaches picks every rule.
// - A rule file: that rule, and every rule whose file imports it. A scripts file behaviour.mjs imports but
//   runs no rule from (data.mjs, oracle/cdp.mjs): every rule.
// - behaviour.mjs: each rule whose line changed; a change above the first rule (the stand-in, the helpers):
//   every rule. A change elsewhere is in the setup sections, which always run.
// - A trace or fixture: each rule that names it.
// - Docs only (*.md outside app/, docs/): nothing to run (mode none). Anything else runs at least CORE.
// A rule call that loads no page of its own (no open) goes on from the page the calls before it left, so a
// picked rule brings the calls before it on that page (not the ones after: they lean on it, not it on them).
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, normalize } from 'node:path';
import { path } from './lib/data.mjs';

// Every rule run on every pull request: printing, voice chat, and the layout at the three window sizes.
// print-all and voice-chat are the rules that broke main after merging on check alone (#722, #560).
export const CORE = ['print-all', 'voice-chat', 'speak-links', 'panel-narrow', 'panel-phone', 'phone-height'];

// Files every rule depends on: a change here runs them all. Paths, or directories ending in /.
export const SHARED = [
  'app/package.json', 'app/pnpm-lock.yaml', 'app/vite.config.ts', 'app/tsconfig.json',
  'app/src/router.tsx', 'app/src/routeTree.gen.ts', 'app/src/routes/__root.tsx', 'app/src/routes/gate.$state.tsx',
  'app/src/components/Shell.tsx', 'app/src/styles.css', 'app/src/styles/base.css', 'app/src/styles/light.css',
  'app/src/gate/behaviour.tsx', 'app/src/gate/scenes.ts',
  'scripts/gate-fast.mjs', '.github/workflows/gate-fast.yml',
];

// A class queried by more rules than this is plumbing (how a rule finds the page), not its subject.
export const PLUMBING = 10;

const DOCS = (f) => (f.endsWith('.md') && !f.startsWith('app/')) || f.startsWith('docs/');

const args = process.argv.slice(2);
const opt = (k) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : null);
const isMain = process.argv[1] && normalize(process.argv[1]) === normalize(new URL(import.meta.url).pathname);

const walk = (dir) => readdirSync(path(dir)).flatMap((n) => { const f = `${dir}/${n}`; return statSync(path(f)).isDirectory() ? walk(f) : [f]; });
const text = (f) => readFileSync(path(f), 'utf8');

// behaviour.mjs as rules: each want() id, the line it is on, and an inline section's own source.
export function behaviourRules(src = text('scripts/behaviour.mjs')) {
  const lines = src.split('\n');
  const first = lines.findIndex((l) => /^console\.log\('Behaviour · /.test(l));
  const rules = new Map(); // id -> { lines: [first, last] (1-based), source }
  // Rule calls that go on from the page the calls before them left (no open: they load no page of their own):
  // chains of ids in run order; a picked rule brings the ones before it.
  const chains = [];
  let last = null;
  lines.forEach((l, i) => {
    if (/console\.log\(['"]Behaviour · /.test(l)) last = null;
    const m = /if \(want\('([^']+)'\)\)/.exec(l);
    if (!m) return;
    const id = m[1];
    if (!id.startsWith('inline:')) {
      const call = l.slice(l.indexOf(')) await ') + 9).replace(/^retry\(\(\) => /, '');
      if (last && !/\bopen\b/.test(call)) last.push(id); else chains.push((last = [id]));
    }
    let end = i;
    if (id.startsWith('inline:')) {
      const indent = /^\s*/.exec(l)[0];
      // A section wrapped whole closes with "} // <id>" (its own lines hold braces at its indent); a block with "}".
      end = lines.findIndex((x, j) => j > i && x === `${indent}} // ${id}`);
      if (end < 0) end = lines.findIndex((x, j) => j > i && x === `${indent}}`);
      if (end < 0) throw new Error(`behaviour.mjs: the section ${id} (line ${i + 1}) has no closing brace at its own indent`);
    }
    const r = rules.get(id) ?? { lines: [], source: '' };
    r.lines.push([i + 1, end + 1]);
    if (id.startsWith('inline:')) r.source += lines.slice(i, end + 1).join('\n');
    rules.set(id, r);
  });
  return { rules, harnessEnd: first + 1, chains: chains.filter((c) => c.length > 1) };
}

// Relative imports of a script, resolved (scripts/lib/x.mjs).
const scriptImports = (f) => [...text(f).matchAll(/^import [^;]*?from '(\.[^']+)'/gm)].map((m) => normalize(join(dirname(f), m[1])));

// An app file's relative imports, resolved to files that exist.
function appImports(f) {
  const out = [];
  for (const m of text(f).matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
    const base = normalize(join(dirname(f), m[1]));
    const hit = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((x) => existsSync(path(x)) && statSync(path(x)).isFile());
    if (hit) out.push(hit);
  }
  return out;
}

// The CSS classes an app file defines: selectors in a .css file, className values in a .tsx or .ts file.
function classesOf(f) {
  const s = text(f);
  if (f.endsWith('.css')) return new Set([...s.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
  const out = new Set();
  for (const m of s.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)) for (const c of (m[1] ?? m[2]).matchAll(/[a-zA-Z][\w-]*/g)) out.add(c[0]);
  return out;
}

// The classes a rule's source queries: .name inside a string.
const queried = (src) => new Set([...src.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g)].flatMap((q) => [...q[0].matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));

export function plan(changed, { diffLines = () => null } = {}) {
  const { rules, harnessEnd, chains } = behaviourRules();
  const all = [...rules.keys()];
  const libRule = (f) => { const m = /^scripts\/lib\/([\w-]+)\.mjs$/.exec(f); return m && rules.has(m[1]) ? m[1] : null; };

  // Each rule's source: its file and the lib files it imports (helpers hold selectors too), or its section.
  const ruleFiles = new Map(); // id -> [files]
  for (const id of all) {
    if (id.startsWith('inline:')) { ruleFiles.set(id, []); continue; }
    const seen = new Set(), todo = [`scripts/lib/${id}.mjs`];
    while (todo.length) { const f = todo.pop(); if (seen.has(f) || !existsSync(path(f))) continue; seen.add(f); todo.push(...scriptImports(f).filter((x) => x.startsWith('scripts/lib/'))); }
    ruleFiles.set(id, [...seen]);
  }
  const source = (id) => (id.startsWith('inline:') ? rules.get(id).source : ruleFiles.get(id).map(text).join('\n'));
  const sources = new Map(all.map((id) => [id, source(id)]));

  // What behaviour.mjs depends on outside its rules: every script it imports, and theirs, that is not a rule.
  const harness = new Set(), todo = ['scripts/behaviour.mjs'];
  while (todo.length) { const f = todo.pop(); if (harness.has(f) || !existsSync(path(f))) continue; harness.add(f); if (f === 'scripts/behaviour.mjs' || !libRule(f)) todo.push(...scriptImports(f).filter((x) => !libRule(x))); }
  harness.delete('scripts/behaviour.mjs');

  // App files: the classes each defines, and who imports whom.
  const app = walk('app/src');
  const defines = new Map(app.map((f) => [f, classesOf(f)]));
  const importers = new Map();
  for (const f of app.filter((x) => /\.(tsx?|css)$/.test(x))) for (const g of appImports(f)) importers.set(g, [...(importers.get(g) ?? []), f]);
  const uses = new Map(all.map((id) => [id, queried(sources.get(id))]));
  const usedBy = new Map();
  for (const [id, cs] of uses) for (const c of cs) usedBy.set(c, (usedBy.get(c) ?? 0) + 1);

  // The rules an app file reaches directly, with the reason for each.
  const direct = (f) => {
    const out = new Map();
    const name = basename(f), stem = basename(f, extname(f));
    const gateScene = f.startsWith('app/src/gate/scenes/') || /^app\/src\/gate\/.*oracle-/.test(f);
    for (const id of all) {
      const s = sources.get(id);
      if (s.includes(f) || new RegExp(`(?<![\\w./-])${name.replace(/[.$]/g, '\\$&')}(?![\\w])`).test(s)) out.set(id, `names ${name}`);
      else if (gateScene && new RegExp(`[/'"]${stem}(?![\\w-])`).test(s)) out.set(id, `opens ${stem}`);
      else {
        const hit = [...uses.get(id)].find((c) => defines.get(f)?.has(c) && usedBy.get(c) <= PLUMBING);
        if (hit) out.set(id, `queries .${hit}`);
      }
    }
    return out;
  };

  const picked = new Map(); // id -> reasons
  const why = []; // [file, what it picked]
  let everything = null;
  const pick = (id, reason) => { if (!picked.has(id)) picked.set(id, new Set()); picked.get(id).add(reason); };
  const shared = (f) => SHARED.some((s) => (s.endsWith('/') ? f.startsWith(s) : f === s));

  for (const f of changed) {
    if (shared(f)) { everything ??= `${f} is shared by every rule`; why.push([f, 'every rule (shared)']); continue; }
    if (f === 'scripts/behaviour.mjs') {
      const ranges = diffLines(f);
      if (!ranges) { everything ??= 'behaviour.mjs changed in a way that could not be read line by line'; why.push([f, 'every rule (no line diff)']); continue; }
      const hit = new Set();
      for (const { a, b, text: changedText } of ranges) {
        if (a < harnessEnd) {
          // Above the first rule, only a rule file's import line (each new rule adds one) picks just that rule.
          const imports = changedText.map((l) => /^import \{ [\w$, ]+ \} from '\.\/lib\/([\w-]+)\.mjs';$/.exec(l)?.[1]);
          if (imports.every((x) => x && rules.has(x))) { imports.forEach((x) => hit.add(x)); continue; }
          everything ??= `behaviour.mjs changed above its first rule (line ${a}: the stand-in, the helpers or a non-rule import)`; hit.add('ALL'); continue;
        }
        for (const [id, r] of rules) if (r.lines.some(([x, y]) => a <= y && b >= x)) hit.add(id);
      }
      hit.forEach((id) => id !== 'ALL' && pick(id, 'its line in behaviour.mjs changed'));
      why.push([f, hit.has('ALL') ? 'every rule (harness)' : hit.size ? [...hit].join(' ') : 'setup sections only (they always run)']);
      continue;
    }
    if (f.startsWith('scripts/')) {
      if (harness.has(f)) { everything ??= `${f} is part of the behaviour harness`; why.push([f, 'every rule (harness)']); continue; }
      const own = libRule(f);
      const users = all.filter((id) => !id.startsWith('inline:') && ruleFiles.get(id).includes(f));
      if (own || users.length) { users.forEach((id) => pick(id, id === own ? 'its file changed' : `imports ${basename(f)}`)); why.push([f, users.join(' ')]); continue; }
      why.push([f, 'no behaviour rule (not imported by behaviour.mjs)']);
      continue;
    }
    if (f.startsWith('traces/') || f.startsWith('fixtures/')) {
      const hit = all.filter((id) => sources.get(id).includes(basename(f)));
      hit.forEach((id) => pick(id, `reads ${basename(f)}`));
      why.push([f, hit.length ? hit.join(' ') : 'no rule names it']);
      continue;
    }
    if (f.startsWith('app/')) {
      if (!f.startsWith('app/src/') || !existsSync(path(f))) {
        // A removed app file, or an app file outside src: what imported it is changed too, or it is the build.
        if (f.startsWith('app/src/')) { why.push([f, 'removed (its importers changed with it)']); continue; }
        everything ??= `${f} is part of the app's build`; why.push([f, 'every rule (build)']); continue;
      }
      let hit = direct(f), via = null;
      // Nothing names it or its classes: the rules of the nearest files that import it.
      if (!hit.size) {
        let ring = importers.get(f) ?? [], seen = new Set([f]);
        while (ring.length && !hit.size) {
          ring.forEach((g) => seen.add(g));
          for (const g of ring) for (const [id, r] of direct(g)) hit.set(id, `via ${basename(g)}: ${r}`);
          via = ring;
          ring = [...new Set(ring.flatMap((g) => importers.get(g) ?? []))].filter((g) => !seen.has(g));
        }
      }
      if (!hit.size) { everything ??= `${f}: no rule reaches it, nor any file that imports it`; why.push([f, 'every rule (unreached)']); continue; }
      for (const [id, r] of hit) pick(id, `${basename(f)}: ${r}`);
      why.push([f, `${hit.size} rule${hit.size === 1 ? '' : 's'}${via ? ` (through ${via.map((g) => basename(g)).join(', ')})` : ''}`]);
      continue;
    }
    if (DOCS(f)) { why.push([f, 'docs']); continue; }
    why.push([f, 'no behaviour rule']);
  }

  const relevant = changed.some((f) => !DOCS(f));
  if (relevant && !everything) for (const id of CORE) if (rules.has(id)) pick(id, 'core');
  // A rule called in two places (own-session) can sit in two chains: go round until nothing more joins.
  for (let n = -1; n !== picked.size;) {
    n = picked.size;
    for (const chain of chains) {
      const k = chain.findLastIndex((id) => picked.has(id));
      if (k < 1) continue;
      for (const id of chain.slice(0, k)) if (!picked.has(id)) pick(id, `sets up the page ${chain[k]} goes on from`);
    }
  }
  const mode = everything ? 'all' : picked.size ? 'some' : 'none';
  return { mode, everything, ids: everything ? all : [...picked.keys()].sort(), picked, why, total: all.length };
}

// The changed hunks of a file between base and head: the head-side line range (1-based, inclusive; a pure
// removal is the line after it) and the added and removed lines, without their + or -.
function diffLines(base, head, f) {
  try {
    const out = execFileSync('git', ['diff', '-U0', '--no-color', `${base}...${head}`, '--', f], { cwd: path(), encoding: 'utf8' });
    const hunks = [];
    for (const l of out.split('\n')) {
      const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(l);
      if (m) { const a = Number(m[1]), n = m[2] === undefined ? 1 : Number(m[2]); hunks.push({ a: Math.max(a, 1), b: a + Math.max(n, 1) - 1, text: [] }); }
      else if (hunks.length && /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l)) hunks.at(-1).text.push(l.slice(1));
    }
    return hunks;
  } catch { return null; }
}

if (isMain) {
  const base = opt('base'), head = opt('head') ?? 'HEAD', out = opt('out');
  if (!base) { console.error('gate-fast: --base <ref> is needed (the commit the change is measured from)'); process.exit(2); }
  const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', `${base}...${head}`], { cwd: path(), encoding: 'utf8' }).split('\n').filter(Boolean);
  const p = plan(changed, { diffLines: (f) => diffLines(base, head, f) });
  const lines = [
    `gate-fast: ${changed.length} changed file${changed.length === 1 ? '' : 's'}; ${p.mode === 'all' ? `every rule (${p.total}): ${p.everything}` : p.mode === 'none' ? 'no behaviour rule to run' : `${p.ids.length} of ${p.total} rules`}`,
    ...p.why.map(([f, w]) => `  ${f}: ${w}`),
    ...(p.mode === 'some' ? ['rules:', ...p.ids.map((id) => `  ${id}  (${[...p.picked.get(id)].slice(0, 3).join('; ')})`)] : []),
  ];
  console.log(lines.join('\n'));
  if (out) writeFileSync(out, p.mode === 'all' ? 'ALL\n' : p.ids.map((x) => `${x}\n`).join(''));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `mode=${p.mode}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## gate-fast plan\n\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
}
