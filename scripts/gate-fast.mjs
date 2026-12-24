// Gate fast: which behaviour rules a change can reach, so a pull request runs those and not all of them.
// The full behaviour run (scripts/behaviour.mjs) takes about 30 minutes with three workers, on a merge train and on a push
// to main that does not lean on its train, and about an hour in one row, each night (night.yml). On other pull requests
// gate-fast runs the rules this picks (behaviour.mjs --only), plus CORE.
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
//   that queries a CSS class the file defines (in a CSS file with a diff to read: the classes of the blocks
//   the change is in), unless more than PLUMBING rules query that class (.bubble,
//   .prompt: those only find their way to the subject, and CORE covers them). A file no rule reaches this way
//   picks the rules of the files that import it, nearest first; a file nothing reaches picks every rule. A
//   rule names a file by its path, its name, or the /src/... path it imports it by.
// - A rule file: that rule, and every rule whose file imports it. A scripts file behaviour.mjs imports but
//   runs no rule from (data.mjs, oracle/cdp.mjs): every rule.
// - behaviour.mjs: each rule whose call (all its lines) changed; a change above the first rule (the stand-in,
//   the helpers): every rule. A change to the setup code between rules picks every rule in its section, and
//   every rule whose call passes a name declared on the changed lines (card, showing, clearPrompt).
// - A trace or fixture: each rule that names it.
// - Docs only (*.md outside app/, docs/images/): nothing to run (mode none). Anything else runs at least CORE.
// A rule call that loads no page of its own (no open) goes on from the page the calls before it left, so a
// picked rule brings the calls before it on that page (not the ones after: they lean on it, not it on them).
// Inline sections are in no chain: a picked rule after a skipped section runs on the state before that
// section, which is more likely a false red than a false green; the night (night.yml) runs them all in one row.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, normalize } from 'node:path';
import { path } from './lib/data.mjs';

// Every rule run on every pull request: printing, voice chat, and the layout at the three window sizes.
// print-all and voice-chat are the rules that broke main after merging on check alone (#722, #560).
export const CORE = ['print-all', 'voice-chat', 'speak-links', 'panel-narrow', 'panel-phone', 'phone-height'];

// Files every rule depends on: a change here runs them all. Paths, or directories ending in /.
export const SHARED = [
  'app/package.json', 'app/pnpm-lock.yaml', 'app/vite.config.ts', 'app/running-build.ts', 'app/tsconfig.json',
  'app/src/router.tsx', 'app/src/routeTree.gen.ts', 'app/src/routes/__root.tsx', 'app/src/routes/gate.$state.tsx',
  'app/src/components/Shell.tsx', 'app/src/styles.css', 'app/src/styles/base.css', 'app/src/styles/light.css',
  'app/src/gate/behaviour.tsx', 'app/src/gate/scenes.ts',
  // Every live rule goes through these, though few rules name them: the server functions, the two hooks
  // that hold a conversation and the fleet, and the stored rows every conversation open replays.
  'app/src/server/', 'app/src/chat/useConversation.ts', 'app/src/chat/useFleet.ts', 'app/src/chat/stored-row.ts',
  'scripts/gate-fast.mjs', '.github/workflows/gate-fast.yml',
];

// A class queried by more rules than this is plumbing (how a rule finds the page), not its subject.
export const PLUMBING = 10;

const DOCS = (f) => (f.endsWith('.md') && !f.startsWith('app/')) || f.startsWith('docs/images/');

const args = process.argv.slice(2);
const opt = (k) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : null);
const isMain = process.argv[1] && normalize(process.argv[1]) === normalize(new URL(import.meta.url).pathname);

const walk = (dir) => readdirSync(path(dir)).flatMap((n) => { const f = `${dir}/${n}`; return statSync(path(f)).isDirectory() ? walk(f) : [f]; });
const text = (f) => readFileSync(path(f), 'utf8');

// The line (0-based) where the statement starting on line i closes its brackets: parens and braces counted
// outside quotes and template text, from the start of the line.
export function callEnd(lines, i) {
  let depth = 0, q = null;
  for (let k = i; k < lines.length; k++) {
    const t = lines[k];
    for (let j = 0; j < t.length; j++) {
      const c = t[j];
      if (q) { if (c === '\\') j++; else if (c === q) q = null; }
      else if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '/' && t[j + 1] === '/') break;
      else if (c === '(' || c === '{' || c === '[') depth++;
      else if (c === ')' || c === '}' || c === ']') depth--;
    }
    if (depth <= 0 && !q) return k;
  }
  return lines.length - 1;
}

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
    // A rule call ends on the line that closes it: its arguments' closures are part of it.
    if (!id.startsWith('inline:')) end = callEnd(lines, i);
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
  // The setup sections: each Behaviour · header's line, for a change to the code between rules.
  const sections = lines.flatMap((l, i) => (/console\.log\(['"]Behaviour · /.test(l) ? [i + 1] : []));
  return { rules, harnessEnd: first + 1, chains: chains.filter((c) => c.length > 1), sections, lines };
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
function classesOf(f, s = text(f)) {
  if (f.endsWith('.css')) return new Set([...s.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
  const out = new Set();
  for (const m of s.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)) for (const c of (m[1] ?? m[2]).matchAll(/[a-zA-Z][\w-]*/g)) out.add(c[0]);
  return out;
}

// A CSS file's rule blocks: the selector of each (inside @media or @supports too) and its first and last line.
function cssBlocks(src) {
  const out = [], stack = [];
  let line = 1, sel = '', selLine = 1;
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  let q = null; // inside a quoted string (content: "}"), braces are text
  for (const c of clean) {
    if (q) { if (c === q) q = null; if (c === '\n') line++; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '{') { stack.push({ sel: sel.trim(), from: selLine }); sel = ''; }
    else if (c === '}') { const b = stack.pop(); if (b && !b.sel.startsWith('@')) out.push({ sel: b.sel, from: b.from, to: line }); sel = ''; }
    else if (c === ';') sel = '';
    else { if (!sel.trim() && c.trim()) selLine = line; sel += c; }
    if (c === '\n') line++;
  }
  return out;
}

// The classes a rule's source queries: .name inside a string.
const queried = (src) => new Set([...src.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g)].flatMap((q) => [...q[0].matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));

export function plan(changed, { diffLines = () => null } = {}) {
  const { rules, harnessEnd, chains, sections, lines: bLines } = behaviourRules();
  const all = [...rules.keys()];
  const libRule = (f) => { const m = /^scripts\/lib\/([\w-]+)\.mjs$/.exec(f); return m && rules.has(m[1]) ? m[1] : null; };

  // What behaviour.mjs depends on outside its rules: every script it imports, and theirs, that is not a rule.
  const harness = new Set(), todo = ['scripts/behaviour.mjs'];
  while (todo.length) { const f = todo.pop(); if (harness.has(f) || !existsSync(path(f))) continue; harness.add(f); if (f === 'scripts/behaviour.mjs' || !libRule(f)) todo.push(...scriptImports(f).filter((x) => !libRule(x))); }
  harness.delete('scripts/behaviour.mjs');

  // Each rule's files: its own and every script it imports, any folder (shift-enter reads oracle/recipes.mjs);
  // its source to search is those files, less the harness (data.mjs is everyone's), or its section.
  const ruleFiles = new Map(); // id -> [files]
  for (const id of all) {
    if (id.startsWith('inline:')) { ruleFiles.set(id, []); continue; }
    const seen = new Set(), todo = [`scripts/lib/${id}.mjs`];
    while (todo.length) { const f = todo.pop(); if (seen.has(f) || !existsSync(path(f))) continue; seen.add(f); todo.push(...scriptImports(f)); }
    ruleFiles.set(id, [...seen]);
  }
  const source = (id) => (id.startsWith('inline:') ? rules.get(id).source : ruleFiles.get(id).filter((f) => !harness.has(f)).map(text).join('\n'));
  const sources = new Map(all.map((id) => [id, source(id)]));

  // App files: the classes each defines, and who imports whom.
  const app = walk('app/src');
  const defines = new Map(app.map((f) => [f, classesOf(f)]));
  const importers = new Map();
  for (const f of app.filter((x) => /\.(tsx?|css)$/.test(x))) for (const g of appImports(f)) importers.set(g, [...(importers.get(g) ?? []), f]);
  const uses = new Map(all.map((id) => [id, queried(sources.get(id))]));
  const usedBy = new Map();
  for (const [id, cs] of uses) for (const c of cs) usedBy.set(c, (usedBy.get(c) ?? 0) + 1);

  // The rules an app file reaches directly, with the reason for each.
  const direct = (f, classes = defines.get(f), tokens = []) => {
    const out = new Map();
    const name = basename(f), stem = basename(f, extname(f));
    const gateScene = f.startsWith('app/src/gate/scenes/') || /^app\/src\/gate\/.*oracle-/.test(f);
    for (const id of all) {
      const s = sources.get(id);
      if (s.includes(f) || s.includes(f.replace(/^app\//, '/')) || new RegExp(`(?<![\\w.-])${name.replace(/[.$]/g, '\\$&')}(?![\\w])`).test(s)) out.set(id, `names ${name}`);
      else if (gateScene && new RegExp(`[/'"]${stem}(?![\\w-])`).test(s)) out.set(id, `opens ${stem}`);
      else {
        const hit = [...uses.get(id)].find((c) => classes?.has(c) && usedBy.get(c) <= PLUMBING);
        const token = tokens.find((t) => new RegExp(`(?<![\\w-])${t}(?![\\w-])`).test(s));
        if (hit) out.set(id, `queries .${hit}`);
        else if (token) out.set(id, `reads ${token}`);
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
      const hit = new Set(), setup = new Set();
      for (const { a, b, text: changedText } of ranges) {
        if (a < harnessEnd) {
          // Above the first rule, only a rule file's import line (each new rule adds one) picks just that rule.
          const imports = changedText.map((l) => /^import \{ [\w$, ]+ \} from '\.\/lib\/([\w-]+)\.mjs';$/.exec(l)?.[1]);
          if (imports.every((x) => x && rules.has(x))) { imports.forEach((x) => hit.add(x)); continue; }
          everything ??= `behaviour.mjs changed above its first rule (line ${a}: the stand-in, the helpers or a non-rule import)`; hit.add('ALL'); continue;
        }
        const own = [...rules].filter(([, r]) => r.lines.some(([x, y]) => a <= y && b >= x)).map(([id]) => id);
        own.forEach((id) => hit.add(id));
        // Setup code between rules (the hunk is not all rule lines): every rule in the sections it touches, and
        // every rule whose call passes a name the changed lines declare (a helper such as card or showing).
        const inRules = (n) => [...rules.values()].some((r) => r.lines.some(([x, y]) => n >= x && n <= y));
        let setupLines = false;
        for (let n = a; n <= b && !setupLines; n++) setupLines = !inRules(n);
        if (!setupLines) continue;
        const from = sections.filter((x) => x <= a).at(-1) ?? harnessEnd, to = sections.find((x) => x > b) ?? bLines.length + 1;
        for (const [id, r] of rules) if (r.lines.some(([x]) => x >= from && x < to)) { hit.add(id); setup.add(id); }
        const names = changedText.flatMap((l) => [...l.matchAll(/\b(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)|,\s*([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map((m) => m[1] ?? m[2]));
        for (const [id, r] of rules) if (!id.startsWith('inline:') && r.lines.some(([x, y]) => names.some((n) => new RegExp(`(?<![\\w$.])${n.replace(/\$/g, '\\$')}(?![\\w$])`).test(bLines.slice(x - 1, y).join('\n'))))) { hit.add(id); setup.add(id); }
      }
      hit.forEach((id) => id !== 'ALL' && pick(id, setup.has(id) ? 'setup it runs on changed in behaviour.mjs' : 'its call in behaviour.mjs changed'));
      why.push([f, hit.has('ALL') ? 'every rule (harness)' : hit.size ? `${hit.size} rule${hit.size === 1 ? '' : 's'}` : 'nothing a rule runs on']);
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
      // In a CSS file, the classes of the blocks the change is in (and on its own lines, for removed rules),
      // when the diff can be read: a rule that queries another block's class only passes through the file
      // (own-session reads .bubble-user). In a .tsx or .ts file, every class it defines.
      const hunks = f.endsWith('.css') ? diffLines(f) : null;
      let touched;
      const tokens = new Set();
      if (hunks) {
        const blocks = cssBlocks(text(f));
        touched = classesOf(f, hunks.flatMap((h) => h.text).join('\n'));
        // The attributes and custom properties the change touches (data-text, --text): a rule that reads
        // them is reached whatever class it queries (text-size sets <html data-text>).
        for (const t of hunks.flatMap((h) => h.text).join('\n').matchAll(/\[([a-z][\w-]*)|(--[a-zA-Z][\w-]*)/g)) tokens.add(t[1] ?? t[2]);
        for (const { a, b } of hunks) {
          const over = blocks.filter((bl) => bl.from <= b + 1 && bl.to >= a - 1);
          over.forEach((bl) => { for (const t of bl.sel.matchAll(/\[([a-z][\w-]*)/g)) tokens.add(t[1]); });
          const classes = over.flatMap((bl) => [...bl.sel.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((c) => c[1]));
          // A change in no block, or in any block with no class (:root and its custom properties, @keyframes,
          // element selectors, @font-face), can reach any rule on the file: every class it defines.
          if (!classes.length || over.some((bl) => !/\.[a-zA-Z]/.test(bl.sel))) { touched = undefined; break; }
          classes.forEach((c) => touched.add(c));
        }
      }
      let hit = direct(f, touched, [...tokens]), via = null;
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
  // -z: a path with unusual characters comes out as it is, not quoted.
  const changed = execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', `${base}...${head}`], { cwd: path(), encoding: 'utf8' }).split('\0').filter(Boolean);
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
