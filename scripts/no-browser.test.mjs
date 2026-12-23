// The no-browser guard (scripts/lib/no-browser.mjs), owner rule 2026-12-11. Two markers: the machine-wide
// /Users/Shared/fleet/no-browser first, then ~/.config/fleet/no-browser. With a marker (a temp file here, never
// the real one) every launcher refuses with FLEET_NO_BROWSER and the message that names mac-run.sh, before it starts
// anything; with no marker the guard returns. No test here starts a browser: the real entry points run only with a
// marker, where they stop first. The last test is a fence: every file that starts Chrome, Playwright or the oracle's
// DevTools connection calls the guard.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { path, ROOT } from './lib/data.mjs';
import {
  NO_BROWSER_MARKER, NO_BROWSER_MARKERS, NO_BROWSER_MESSAGE, assertBrowserAllowed, noBrowserMessage,
} from './lib/no-browser.mjs';

// What a real launcher says here: on a machine with the machine-wide marker (the Studio) that one is found first.
const HERE_SAYS = existsSync(NO_BROWSER_MARKERS[0]) ? noBrowserMessage(NO_BROWSER_MARKERS[0]) : NO_BROWSER_MESSAGE;

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-no-browser-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the markers are /Users/Shared/fleet/no-browser, then ~/.config/fleet/no-browser', () => {
  assert.equal(NO_BROWSER_MARKER, join(homedir(), '.config', 'fleet', 'no-browser'));
  assert.deepEqual(NO_BROWSER_MARKERS, ['/Users/Shared/fleet/no-browser', NO_BROWSER_MARKER]);
  assert.ok(Object.isFrozen(NO_BROWSER_MARKERS));
  assert.match(NO_BROWSER_MESSAGE, /^Nettleseren startes ikke her: maskinen er merket med ~\/\.config\/fleet\/no-browser/);
  assert.ok(NO_BROWSER_MESSAGE.includes("zsh ~/rex-tailscale-setup/scripts/mac-run.sh mac-mini '<kommando>'"));
});

test('a marker refuses with FLEET_NO_BROWSER and the words that name it and mac-run.sh', (t) => {
  const marker = join(temp(t), 'no-browser');
  writeFileSync(marker, '');
  assert.throws(() => assertBrowserAllowed(marker), (e) => {
    assert.equal(e.code, 'FLEET_NO_BROWSER');
    assert.equal(e.marker, marker);
    assert.equal(e.message, noBrowserMessage(marker));
    return true;
  });
});

test('the machine-wide marker comes first and is named', (t) => {
  const dir = temp(t);
  const shared = join(dir, 'shared'), home = join(dir, 'home');
  writeFileSync(shared, '');
  writeFileSync(home, '');
  assert.throws(() => assertBrowserAllowed([shared, home]), (e) => {
    assert.equal(e.code, 'FLEET_NO_BROWSER');
    assert.equal(e.marker, shared);
    assert.ok(e.message.includes(`merket med ${shared} (eierens`));
    assert.ok(e.message.includes('mac-run.sh mac-mini'));
    return true;
  });
});

test('only the home marker: refuses as before, with ~/.config/fleet/no-browser in the words', (t) => {
  const home = temp(t);
  mkdirSync(join(home, '.config', 'fleet'), { recursive: true });
  writeFileSync(join(home, '.config', 'fleet', 'no-browser'), '');
  const js = `import { NO_BROWSER_MARKER, assertBrowserAllowed } from ${JSON.stringify(pathToFileURL(path('scripts', 'lib', 'no-browser.mjs')).href)};
    try { assertBrowserAllowed([process.argv[1], NO_BROWSER_MARKER]); } catch (e) { console.log(JSON.stringify([e.code, e.marker, e.message])); }`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', js, join(home, 'no-shared')], {
    env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 30000,
  });
  assert.ifError(r.error);
  assert.deepEqual(JSON.parse(r.stdout), ['FLEET_NO_BROWSER', join(home, '.config', 'fleet', 'no-browser'), NO_BROWSER_MESSAGE]);
});

test('no marker: the guard returns', (t) => {
  const dir = temp(t);
  assert.equal(assertBrowserAllowed(join(dir, 'no-browser')), undefined);
  assert.equal(assertBrowserAllowed([join(dir, 'shared'), join(dir, 'home')]), undefined);
});

function chromeProfiles(cacheDir) {
  try {
    return readdirSync(cacheDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /chrome/.test(entry.name))
      .map((entry) => entry.name);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

// The real entry points, with HOME at a temp folder that holds the marker: each exits before its app, its Chrome
// or its profile (on the Studio the machine-wide marker is found first and named). Not one runs without a marker,
// so none can start a browser.
const ENTRIES = [
  ['scripts/behaviour.mjs', '--url', 'http://127.0.0.1:9'], ['scripts/gate.mjs'], ['scripts/gate-b.mjs'], ['scripts/turn-live.mjs'],
  ['scripts/hero/measure-text.mjs'], ['scripts/oracle/capture.mjs', 'x'], ['scripts/oracle/sweep.mjs'],
];
test('every launcher stops first with the message on a machine with the marker', (t) => {
  const home = temp(t);
  const cacheDir = join(home, 'cache');
  mkdirSync(join(home, '.config', 'fleet'), { recursive: true });
  writeFileSync(join(home, '.config', 'fleet', 'no-browser'), '');
  // A launcher might bypass the test cache override and write to the repo's cache.
  const repoCache = join(ROOT, '.cache');
  const existingProfiles = new Set(chromeProfiles(repoCache));
  for (const [file, ...args] of ENTRIES) {
    const r = spawnSync(process.execPath, [path(file), ...args], {
      env: { ...process.env, HOME: home, BARKBOT_TEST_CACHE_DIR: cacheDir, CHROME: '/nonexistent/no-chrome-here' },
      encoding: 'utf8', timeout: 30000,
    });
    assert.ifError(r.error);
    assert.notEqual(r.status, 0, file);
    assert.ok(r.stderr.includes(HERE_SAYS), `${file} did not refuse with the message:\n${r.stderr.slice(0, 400)}`);
    assert.match(r.stderr, /FLEET_NO_BROWSER/, file);
  }
  assert.deepEqual(chromeProfiles(cacheDir), [], 'a launcher made a Chrome profile in the test cache before it refused');
  const newProfiles = chromeProfiles(repoCache).filter((name) => !existingProfiles.has(name));
  assert.deepEqual(newProfiles, [], 'a launcher made a Chrome profile in the repo cache before it refused');
});

// What starts Chrome, Playwright or a DevTools session on the oracle's window, as written in code. A file with one
// calls assertBrowserAllowed, or is on SPARED with why.
const LAUNCH = /--headless|remote-debugging-port|chromium\.launch|puppeteer\.launch|launchPersistentContext|simctl\s+boot|screencapture|--screenshot|oracle\/cdp\.mjs|from '\.\/cdp\.mjs'|\/chrome-launch\.mjs'/;
const SPARED = {
  'scripts/oracle/cdp.mjs': 'the DevTools client: it starts nothing, and every entry point that imports it calls the guard first',
  'scripts/lib-oracle-vm.test.mjs': 'tests cdp.mjs against a stubbed fetch and WebSocket; no browser',
  'scripts/gate-fast.mjs': 'plans which rules run; names cdp.mjs in a comment and starts nothing',
  'scripts/no-browser.test.mjs': 'this fence: the spellings are its list',
  'scripts/lib/chrome-launch.mjs': 'builds the arguments and starts what it is handed; every entry point that imports it calls the guard first',
  'scripts/chrome-launch.test.mjs': 'tests chrome-launch.mjs with a stand-in that is not a browser',
};
function* code(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', '.git', '.cache'].includes(e.name)) yield* code(p); }
    else if (/\.(mjs|cjs|js|ts|tsx|sh|py)$/.test(e.name)) yield p;
  }
}
test('every launcher calls the guard', () => {
  const found = [], bare = [];
  for (const top of ['scripts', 'docs/brand', 'app/src', 'tui']) {
    if (!existsSync(path(top))) continue;
    for (const file of code(path(top))) {
      const rel = relative(path(), file);
      const src = readFileSync(file, 'utf8');
      if (!LAUNCH.test(src)) continue;
      found.push(rel);
      if (!(rel in SPARED) && !/assertBrowserAllowed/.test(src)) bare.push(rel);
    }
  }
  assert.deepEqual(bare, [], 'these start a browser without the no-browser guard (scripts/lib/no-browser.mjs)');
  assert.ok(found.includes('scripts/behaviour.mjs'), 'the fence read no launcher: it reads the wrong folders');
});

// Check the routing itself. A marked machine would refuse only after the job reached it.
for (const [workflow, job] of [['gate-fast', 'behaviour'], ['gate', 'gate-a'], ['night', 'messages']]) {
  test(`${workflow}.yml: ${job} runs on hosted macOS`, () => {
    const lines = readFileSync(path('.github', 'workflows', workflow + '.yml'), 'utf8').split(/\r?\n/);
    const start = lines.indexOf(`  ${job}:`);
    assert.notEqual(start, -1, `missing job ${job}`);
    const runners = [];
    for (const line of lines.slice(start + 1)) {
      if (/^ {0,2}[^ #]/.test(line)) break;
      if (/^    runs-on:/.test(line)) runners.push(line);
    }
    assert.equal(runners.length, 1, `expected one runs-on in ${job}`);
    assert.match(runners[0], /^    runs-on:\s+(['"]?)macos-(?:\d+|latest)\1\s*(?:#.*)?$/);
  });
}
