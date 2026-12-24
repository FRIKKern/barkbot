// The files of BarkBot are switched while a page is open on its dev server: the page is loaded again, once, and no new code is
// put into it as it stands (app/vite.config.ts loadAgain). Before, the message box was swapped for a new one, empty, and words
// not sent were gone, also after a reload. A changed stylesheet still goes straight in, and when the server's own settings
// changed too it starts again and the page waits for it. Code that cannot be drawn leaves the page as it stands.
// However the files come, the page ends on the new code by itself: a new file after the one that names it, a change while the page
// is loading, a server with an address of its own.
// No browser: this stands in for the page. It fetches what a page fetches, so the server knows what the page has, hears what the
// page is told, and says which code its document was drawn from, as the document's own script does (routes/__root.tsx).
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { createServer } from 'node:net';
import { hostname, networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const QUIET = 2000; // well over the moment the server waits for
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const freePort = () => new Promise((resolve, reject) => { const s = createServer(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const MARK = '\n// changed\n';

// The app in a folder of its own, on a dev server started with these words after `vite dev`, asked for at this address.
async function rig(t, words = ['--host', '127.0.0.1'], at = '127.0.0.1') {
  const dir = mkdtempSync(join(tmpdir(), 'load-again-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  mkdirSync(join(dir, 'app'));
  for (const f of ['src', 'package.json', 'tsconfig.json', 'vite.config.ts', 'running-build.ts']) cpSync(join(APP, f), join(dir, 'app', f), { recursive: true });
  symlinkSync(join(APP, 'node_modules'), join(dir, 'app/node_modules'));
  const port = await freePort(), base = `http://${at}:${port}`;
  const env = { ...process.env, BARKBOT_VITE_CACHE_DIR: join(dir, '.cache/vite') };
  for (const k of Object.keys(env)) if (k.startsWith('BARKPARK_') || k.startsWith('GIT_') || k === 'NODE_TEST_CONTEXT') delete env[k];
  const kid = spawn(process.execPath, [join(APP, 'node_modules/vite/bin/vite.js'), 'dev', ...words, '--port', String(port), '--strictPort'], { cwd: join(dir, 'app'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { log += d; });
  const gone = new Promise((resolve) => kid.once('exit', resolve));
  t.after(async () => { kid.kill(); await gone; });
  const up = async () => { for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/version`)).ok) return; } catch {} if (i > 240 || kid.exitCode !== null) throw new Error(`the dev server did not answer at ${base}\n${log}`); await wait(250); } };
  await up();
  const file = (f) => join(dir, 'app', f);
  return { base, ws: `ws://${at}:${port}`, up, log: () => log, read: (f) => readFileSync(file(f), 'utf8'), write: (f, text) => writeFileSync(file(f), text), add: (f, text) => appendFileSync(file(f), text) };
}

// A tab: it loads when it is told to, as a browser does. `line`: how long after the document its line to the server opens.
const LINKS = (text) => [...text.matchAll(/["'](\/(?:src\/|@id\/|@vite\/client|@fs\/|node_modules\/)[^"'\s]*)["']/g)].map((m) => m[1]).filter((u) => !/\/deps\/|\.woff2(\?|$)/.test(u));
class Tab {
  constructor(at, line = 0) { Object.assign(this, { at, line, loads: 0, told: [], has: new Map() }); }
  async load() {
    const run = ++this.loads, get = async (u, accept) => { const r = await fetch(this.at.base + u, { headers: { accept } }); return { status: r.status, text: await r.text() }; };
    const doc = await get('/', 'text/html,*/*'), drawn = performance.now();
    if (run !== this.loads) return;
    this.ws?.close(); // a browser keeps the old page, and its line, until the new document is here
    Object.assign(this, { ws: null, status: doc.status, html: doc.text, has: new Map(), atDoc: Date.now() });
    this.onDoc?.();
    const next = LINKS(doc.text), seen = new Set();
    const crawl = async () => { while (next.length && run === this.loads) { const u = next.pop(); if (seen.has(u)) continue; seen.add(u); const { text } = await get(u, u.endsWith('.css') ? 'text/css,*/*' : '*/*'); if (run !== this.loads) return; this.has.set(u.replace(/[?&]t=\d+/, ''), text); next.push(...LINKS(text)); } };
    await crawl(); // one at a time from the document on: what is fetched early is old if it changes before the line opens
    await wait(Math.max(0, this.line - (performance.now() - drawn)));
    if (run !== this.loads) return;
    const token = /wsToken = "([^"]+)"/.exec((await get('/@vite/client', '*/*')).text)[1], ws = new WebSocket(`${this.at.ws}/?token=${token}`, 'vite-hmr');
    this.onBeforeLine?.();
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no line to the server')); });
    if (run !== this.loads) return ws.close();
    this.ws = ws;
    ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.type === 'update') this.told.push(...m.updates.map((u) => `${u.type} ${u.path}`)); else if (m.type === 'full-reload') { this.told.push('load again'); this.load().catch((e) => this.told.push(`failed: ${e.message}`)); } };
    const code = /__DRAWN_FROM__=(\d+)/.exec(doc.text)?.[1] ?? /'barkbot:drawn', (0)\)/.exec(doc.text)?.[1];
    if (code) ws.send(JSON.stringify({ type: 'custom', event: 'barkbot:drawn', data: Number(code) }));
    this.ready = run;
  }
  new(file, word) { return (this.has.get(`/${file}`) ?? '').includes(word); }
  // Waits until it holds, at most `ms`, and says whether it did.
  async until(what, ms = 15_000) { for (const from = Date.now(); Date.now() - from < ms; await wait(50)) if (what()) return true; return false; }
  close() { this.loads++; this.ws?.close(); }
}
const BOX = 'src/components/Composer.tsx', ROOT = 'src/routes/__root.tsx';
const word = (w) => `\nif (0) console.log('${w}')\n`;

test('files switched under an open page: loaded again once, never swapped; a stylesheet goes straight in', { timeout: 180_000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'load-again-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  mkdirSync(join(dir, 'app'));
  for (const f of ['src', 'package.json', 'tsconfig.json', 'vite.config.ts', 'running-build.ts']) cpSync(join(APP, f), join(dir, 'app', f), { recursive: true });
  symlinkSync(join(APP, 'node_modules'), join(dir, 'app/node_modules'));
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n.cache\n');
  git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'A');
  // Another version of these files, and back.
  const version = (name, files) => { git(dir, 'checkout', '-q', '-b', name); for (const f of files) appendFileSync(join(dir, 'app', f), f.endsWith('.css') ? '\n.changed { top: 0 }\n' : MARK); git(dir, 'commit', '-qam', name); git(dir, 'checkout', '-q', '-'); };
  const CHAT = ['src/chat/draft-kept.ts', 'src/chat/outbox.ts', 'src/chat/own-draft.ts', 'src/chat/useConversation.ts', 'src/routes/index.tsx'];
  version('box', ['src/components/Composer.tsx']);
  version('chat', CHAT);
  version('look', ['src/styles/composer.css']);
  version('looks', ['src/styles.css']);
  version('settings', [...CHAT, 'src/components/Composer.tsx', 'vite.config.ts']);

  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, BARKBOT_VITE_CACHE_DIR: join(dir, '.cache/vite') };
  for (const k of Object.keys(env)) if (k.startsWith('BARKPARK_') || k.startsWith('GIT_') || k === 'NODE_TEST_CONTEXT') delete env[k];
  const kid = spawn(process.execPath, [join(APP, 'node_modules/vite/bin/vite.js'), 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: join(dir, 'app'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { log += d; });
  const gone = new Promise((resolve) => kid.once('exit', resolve));
  t.after(async () => { kid.kill(); await gone; });
  const up = async () => { for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/version`)).ok) return; } catch {} if (i > 240 || kid.exitCode !== null) throw new Error(`the dev server did not answer\n${log}`); await wait(250); } };

  // A page: the document, every file of ours it reaches from there, and the line the server tells it things on.
  const open = async () => {
    const has = new Map(), html = await (await fetch(`${base}/gate/oracle-settings-updates`)).text();
    const links = (text) => [...text.matchAll(/["'](\/(?:src\/|@id\/|@vite\/client|@fs\/|node_modules\/)[^"'\s]*)["']/g)].map((m) => m[1]).filter((u) => !/\/deps\/|\.woff2(\?|$)/.test(u));
    const next = links(html);
    while (next.length) { const u = next.pop(); if (has.has(u)) continue; has.set(u, ''); const text = await (await fetch(base + u, { headers: { accept: u.endsWith('.css') ? 'text/css,*/*' : '*/*' } })).text(); has.set(u, text); next.push(...links(text)); }
    const token = /wsToken = "([^"]+)"/.exec(has.get('/@vite/client') ?? await (await fetch(`${base}/@vite/client`)).text())[1];
    const told = [], ws = new WebSocket(`ws://127.0.0.1:${port}/?token=${token}`, 'vite-hmr');
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no line to the server')); });
    ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.type === 'update') told.push(...m.updates.map((u) => `${u.type} ${u.path}`)); else if (m.type === 'full-reload') told.push('load again'); else if (m.type === 'error') told.push(`error ${m.err.message}`); };
    ws.onclose = () => told.push('the line closed');
    return { has, told, close: () => { ws.onclose = null; ws.close(); } };
  };
  await up();
  const heard = {};
  for (const name of ['box', 'chat', 'look', 'looks', 'settings']) {
    const page = await open();
    assert.ok([...page.has.keys()].some((u) => u.startsWith('/src/components/Composer.tsx')) && [...page.has.keys()].some((u) => u.startsWith('/src/routes/index.tsx')), 'the page has the message box and the chat page');
    await wait(500);
    assert.deepEqual(page.told, [], 'files switched with no page open: the next one is not told to load again');
    git(dir, 'checkout', '-q', name);
    await wait(QUIET);
    if (name === 'settings') await up();
    heard[name] = [...page.told];
    page.close();
    if (name === 'box') assert.match(await (await fetch(`${base}/src/components/Composer.tsx`)).text(), /\/\/ changed/, 'the page loaded again gets the new code');
    git(dir, 'checkout', '-q', 'box~1');
    await wait(QUIET); await up();
  }
  assert.deepEqual(heard.box, ['load again']);
  assert.deepEqual(heard.chat, ['load again']);
  for (const k of ['look', 'looks']) assert.ok(heard[k].length && heard[k].every((x) => x.startsWith('css-update')), `${k}: ${heard[k]}`);
  assert.deepEqual(heard.settings, ['the line closed']);
  assert.match(log, /restarting server/);

  // Saved half done, the code cannot be drawn: the page stands. Mended, it is loaded again.
  const page = await open(), told = () => [...page.told];
  appendFileSync(join(dir, 'app/src/components/Composer.tsx'), '\nconst half = (\n');
  await wait(QUIET);
  assert.equal((await fetch(base)).status, 500, 'the page cannot be drawn now');
  assert.deepEqual(told(), []);
  git(dir, 'checkout', '-q', '-f', '.');
  await wait(QUIET);
  assert.deepEqual(told(), ['load again']);
  page.close();
});

test('a new file that comes after the file that names it: the page loads by itself, also one that was loaded in between', { timeout: 180_000 }, async (t) => {
  const at = await rig(t);
  for (const [i, gap] of [400, 1500, 3000].entries()) {
    const tab = new Tab(at), hand = new Tab(at);
    await tab.load();
    await wait(600);
    const was = at.read(BOX);
    at.write(BOX, `import { fresh${i} } from '../chat/fresh${i}';\n${was}\nexport const uses${i} = fresh${i};\n`);
    await wait(gap);
    let first;
    if (gap > 1000) {
      assert.deepEqual(tab.told, [], 'the page stands while its code cannot be drawn');
      await hand.load();
      await wait(1500);
      first = { status: hand.status, html: hand.html, told: [...hand.told] };
    }
    at.write(`src/chat/fresh${i}.ts`, `export const fresh${i} = 'fresh';\n`);
    assert.ok(await tab.until(() => tab.ready === tab.loads && tab.new(BOX, `uses${i}`)), `${gap} ms: the open page has the new code; told ${tab.told}`);
    if (gap > 1000) assert.ok(await hand.until(() => hand.status === 200 && hand.ready === hand.loads && hand.new(BOX, `uses${i}`)), `${gap} ms: the page loaded in between has it too`);
    if (first) {
      assert.equal(first.status, 500);
      assert.match(first.html, /cannot be drawn[^]*fresh[12]/, 'a page loaded by hand shows the error');
      assert.deepEqual(first.told, [], 'and is told nothing until something changes');
    }
    await wait(QUIET);
    assert.deepEqual([tab.told, hand.told], [['load again'], gap > 1000 ? ['load again'] : []], 'once each, and never again without a change');
    tab.close(); hand.close();
  }
});

test('files changed while the page is loading, before it can hear the server: it ends on the new code, and then rests', { timeout: 240_000 }, async (t) => {
  const at = await rig(t);
  // From the moment the document was asked for to after its line has opened; the line opens 1.2 seconds after the document.
  for (const [i, after] of [0, 40, 300, 700, 1100, 1190, 1600].entries()) {
    const tab = new Tab(at, 1200);
    const loading = tab.load();
    if (after) await tab.until(() => tab.atDoc);
    await wait(after);
    for (const f of [ROOT, BOX]) at.add(f, word(`mark${i}`));
    await loading;
    const ends = () => tab.ready === tab.loads && [ROOT, BOX].every((f) => tab.new(f, `mark${i}`));
    assert.ok(await tab.until(ends), `changed ${after} ms after the document: old code stands`);
    await wait(QUIET);
    assert.ok(ends() && tab.told.length <= 2, `${after} ms: ${tab.told}`);
    const told = tab.told.length;
    await wait(QUIET);
    assert.equal(tab.told.length, told, 'no load without a change');
    tab.close();
  }
  // The same for a stylesheet: an open page gets it straight in, one still loading is loaded again.
  const tab = new Tab(at, 1200), loading = tab.load();
  await tab.until(() => tab.has.size > 20);
  at.add('src/styles/composer.css', '\n.late { top: 0 }\n');
  await loading;
  assert.ok(await tab.until(() => tab.told.length), 'a stylesheet changed before the line opened');
  await wait(QUIET);
  assert.deepEqual(tab.told, ['load again']);
  tab.close();
});

test('many files in quick order are one load; a slow switch at most one for each pause; two tabs both load', { timeout: 180_000 }, async (t) => {
  const at = await rig(t), files = ['src/chat/draft-kept.ts', 'src/chat/outbox.ts', 'src/chat/own-draft.ts', 'src/chat/useConversation.ts', 'src/routes/index.tsx', BOX, 'src/components/Shell.tsx', ROOT];
  for (const [i, [gap, most]] of [[100, 1], [600, files.length], [1500, files.length]].entries()) {
    const tabs = [new Tab(at, 300), new Tab(at, 900)];
    await Promise.all(tabs.map((x) => x.load()));
    await wait(500);
    for (const f of files) { at.add(f, word(`all${i}`)); await wait(gap); }
    for (const x of tabs) assert.ok(await x.until(() => x.ready === x.loads && files.every((f) => x.new(f, `all${i}`))), `${gap} ms apart: all files are new`);
    await wait(QUIET);
    for (const x of tabs) assert.ok(x.told.length >= 1 && x.told.length <= most, `${gap} ms apart: ${x.told.length} loads`);
    t.diagnostic(`${files.length} files ${gap} ms apart: ${tabs.map((x) => x.told.length)} loads in the two tabs`);
    for (const x of tabs) x.close();
  }
});

test('the number a document carries: from the start of its drawing, and lower than any after the server has started again', { timeout: 120_000 }, async (t) => {
  const at = await rig(t), number = async () => Number(/__DRAWN_FROM__=(\d+)/.exec(await (await fetch(at.base, { headers: { accept: 'text/html' } })).text())?.[1]);
  // Drawn slowly, with a change in the middle: the document says the number from when it was asked for, so it counts as old.
  at.write(ROOT, at.read(ROOT).replace('  head: () => ({', "  beforeLoad: async () => { if (typeof window === 'undefined') await new Promise((r) => setTimeout(r, 1500)) },\n  head: () => ({"));
  await wait(4000);
  const tab = new Tab(at);
  await tab.load(); // a change counts when a page has had the file
  tab.close();
  const old = await number();
  assert.ok(old > 0, 'a document carries its number');
  const slow = number();
  await wait(700);
  at.add(BOX, word('middle'));
  assert.equal(await slow, old, 'the number from the start of the drawing');
  await wait(4000);
  assert.ok(await number() > old);
  at.add(BOX, word('again')); at.add('vite.config.ts', MARK);
  await wait(QUIET); await at.up();
  assert.match(at.log(), /restarting server/);
  const now = await number();
  assert.ok(now > old, `${now} after ${old}`);
  // Its document is from before; its line opens to the new server.
  const token = /wsToken = "([^"]+)"/.exec(await (await fetch(`${at.base}/@vite/client`)).text())[1];
  const told = async (n) => { const heard = [], ws = new WebSocket(`${at.ws}/?token=${token}`, 'vite-hmr'); ws.onmessage = ({ data }) => heard.push(JSON.parse(data).type); await new Promise((ok) => { ws.onopen = ok; }); ws.send(JSON.stringify({ type: 'custom', event: 'barkbot:drawn', data: n })); await wait(QUIET + 1500); ws.close(); return heard.filter((x) => x === 'full-reload').length; };
  assert.equal(await told(old), 1);
  assert.equal(await told(now), 0);
});

test('a front page that never answers does not hold the load back for good', { timeout: 120_000 }, async (t) => {
  const at = await rig(t), tab = new Tab(at);
  await tab.load();
  await wait(500);
  const was = at.read('src/chat/outbox.ts');
  at.write('src/chat/outbox.ts', `${was}\nif (typeof window === 'undefined') await new Promise(() => {});\n`);
  await wait(3000);
  assert.deepEqual(tab.told, []);
  assert.ok(await tab.until(() => tab.told.length, 8000), 'told to load all the same');
  at.write('src/chat/outbox.ts', was + word('answers'));
  assert.ok(await tab.until(() => tab.ready === tab.loads && tab.new('src/chat/outbox.ts', 'answers')), 'and the mended page comes');
  tab.close();
});

test('a server with an address or a name of its own, with a bare --host and with none', { timeout: 240_000 }, async (t) => {
  const lan = Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address ?? '127.0.0.2'; // Linux answers there without a network
  let name;
  for (const n of [hostname(), `${hostname()}.local`, 'ip6-localhost']) if (!name && await lookup(n).then(() => true, () => false)) name = n.toLowerCase();
  assert.ok(name, 'this machine has a name to ask for');
  for (const [words, address] of [[['--host', lan], lan], [['--host', name], name], [['--host'], '127.0.0.1'], [[], 'localhost']]) {
    const at = await rig(t, words, address), tab = new Tab(at);
    await tab.load();
    await wait(500);
    at.add(BOX, word('host'));
    assert.ok(await tab.until(() => tab.ready === tab.loads && tab.new(BOX, 'host'), 10_000), `vite dev ${words.join(' ')}: old code stands`);
    assert.deepEqual(tab.told, ['load again']);
    tab.close();
  }
});
