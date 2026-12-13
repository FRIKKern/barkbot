#!/usr/bin/env node
// The unit tests in npm run check: every *.test.mjs under scripts/, found by its name, plus the two older checks
// that predate the .test.mjs name. A new test file joins npm run check by being named *.test.mjs, so it no longer
// edits the one-line check script in package.json, the line every test pull request used to conflict on (backlog 115).
//
//   node scripts/check-tests.mjs           run them all in one `node --test`, exit with its status
//   node scripts/check-tests.mjs --list    print the files, one per line, and run nothing
//   node scripts/check-tests.mjs --test-name-pattern=x   anything else is handed to `node --test` as is
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Run in check although not named *.test.mjs: both were on the check line before this runner, and renaming them
// would conflict with the pull requests open on them. They run first, as they did.
export const ALSO = ['scripts/host-enroll-check.mjs', 'scripts/behaviour-deadline-check.mjs'];

// Named *.test.mjs but left out of check, each with why. A file here that no longer exists fails the run, so the
// list cannot go stale. Taking a file off this list puts it in check.
export const SKIP = {
  'scripts/lib-oracle-vm.test.mjs': 'was never on the check line (#960 added it without wiring it in); kept out so this runner changes no set',
};

const IGNORED_DIRS = new Set(['node_modules', '.git', '.cache']);
function* walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (e.isDirectory()) { if (!IGNORED_DIRS.has(e.name)) yield* walk(join(dir, e.name)); }
    else if (e.name.endsWith('.test.mjs')) yield join(dir, e.name);
  }
}

// Repo-relative paths with forward slashes, ALSO first, then the found tests in name order, minus SKIP.
export function testFiles(root = ROOT) {
  const rel = (file) => relative(root, file).split(sep).join('/');
  const missing = [...ALSO, ...Object.keys(SKIP)].filter((file) => !existsSync(join(root, file)));
  if (missing.length) throw new Error(`check-tests.mjs names files that do not exist: ${missing.join(', ')}`);
  const found = [...walk(join(root, 'scripts'))].map(rel).filter((file) => !(file in SKIP) && !ALSO.includes(file));
  return [...ALSO, ...found];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  let files;
  try { files = testFiles(); } catch (e) { console.error(e.message); process.exit(1); }
  if (args.includes('--list')) {
    process.stdout.write(files.join('\n') + '\n');
  } else {
    const r = spawnSync(process.execPath, ['--test', ...args, ...files], { cwd: ROOT, stdio: 'inherit' });
    if (r.error) { console.error(r.error.message); process.exit(1); }
    process.exit(r.status ?? 1);
  }
}
