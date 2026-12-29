// The files of BarkBot are switched while a page is open on its dev server: the page is loaded again, once, and no new code is
// put into it as it stands (app/vite.config.ts loadAgain). Before, the message box was swapped for a new one, empty, and words
// not sent were gone, also after a reload. A changed stylesheet still goes straight in, and when the server's own settings
// changed too it starts again and the page waits for it. Code that cannot be drawn leaves the page as it stands.
// However the files come, the page ends on the new code by itself: a new file after the one that names it, a change while the page
// is loading, a server with an address of its own.
// A page whose drawing fails is a small page in plain words, whenever it is asked for, and it loads by itself when its address can
// be drawn again, also when a package or a file the code asks for was missing and has come.
// No browser: this stands in for the page. It fetches what a page fetches, so the server knows what the page has, hears what the
// page is told, and says which code its document was drawn from, as the document's own script does (routes/__root.tsx).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { createServer } from 'node:net';
import { hostname, networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTestApp } from './lib/start-test-app.mjs';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const QUIET = 2000; // well over the moment the server waits for
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const freePort = () => new Promise((resolve, reject) => { const s = createServer(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const MARK = '\n// changed\n';

// The app in a folder of its own, on a dev server started with these words after `vite dev`, asked for at this address.
// `before`: what is done to the files before the server starts.
async function rig(t, words = ['--host', '127.0.0.1'], at = '127.0.0.1', before) {
  const dir = mkdtempSync(join(tmpdir(), 'load-again-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  mkdirSync(join(dir, 'app'));
  for (const f of ['src', 'package.json', 'tsconfig.json', 'vite.config.ts', 'running-build.ts']) cpSync(join(APP, f), join(dir, 'app', f), { recursive: true });
  symlinkSync(join(APP, 'node_modules'), join(dir, 'app/node_modules'));
  const file = (f) => join(dir, 'app', f), files = { dir, read: (f) => readFileSync(file(f), 'utf8'), write: (f, text) => writeFileSync(file(f), text), add: (f, text) => appendFileSync(file(f), text) };
  before?.(files);
  const port = await freePort(), base = `http://${at}:${port}`;
  const env = { ...process.env, BARKBOT_VITE_CACHE_DIR: join(dir, '.cache/vite') };
  for (const k of Object.keys(env)) if (k.startsWith('BARKPARK_') || k.startsWith('GIT_') || k === 'NODE_TEST_CONTEXT') delete env[k];
  const kid = startTestApp(port, { cwd: join(dir, 'app'), env, args: words });
  let log = '';
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { log += d; });
  const gone = new Promise((resolve) => kid.once('exit', resolve));
  t.after(async () => { kid.kill(); await gone; });
  // Up: it draws. With an address that is no code of ours: it answers, whatever the code is.
  const up = async (path = '/api/version') => { for (let i = 0; ; i++) { try { if ((await fetch(base + path)).ok) return; } catch {} if (i > 240 || kid.exitCode !== null) throw new Error(`the dev server did not answer at ${base}\n${log}`); await wait(250); } };
  await up(before && '/@vite/client');
  return { ...files, base, ws: `ws://${at}:${port}`, up, log: () => log };
}

// A tab: it loads when it is told to, as a browser does. `line`: how long after the document its line to the server opens.
const LINKS = (text) => [...text.matchAll(/["'](\/(?:src\/|@id\/|@vite\/client|@fs\/|node_modules\/)[^"'\s]*)["']/g)].map((m) => m[1]).filter((u) => !/\/deps\/|\.woff2(\?|$)/.test(u));
class Tab {
  constructor(at, line = 0, path = '/') { Object.assign(this, { at, line, path, loads: 0, told: [], has: new Map() }); }
  async load() {
    const run = ++this.loads, get = async (u, accept) => { const r = await fetch(this.at.base + u, { headers: { accept } }); return { status: r.status, text: await r.text() }; };
    const doc = await get(this.path, 'text/html,*/*'), drawn = performance.now();
    if (run !== this.loads) return;
    this.ws?.close(); // a browser keeps the old page, and its line, until the new document is here
    Object.assign(this, { ws: null, status: doc.status, html: doc.text, has: new Map(), atDoc: Date.now() });
    this.onDoc?.();
    const next = LINKS(doc.text), seen = new Set();
    const crawl = async () => { while (next.length && run === this.loads) { const u = next.pop(); if (seen.has(u)) continue; seen.add(u); const { text } = await get(u, u.endsWith('.css') ? 'text/css,*/*' : '*/*'); if (run !== this.loads) return; this.has.set(u.replace(/[?&]t=\d+/, ''), text); next.push(...LINKS(text)); } };
    await crawl(); // one at a time from the document on: what is fetched early is old if it changes before the line opens
    await wait(Math.max(0, this.line - (performance.now() - drawn)));
    if (run !== this.loads) return;
    if (!doc.text.includes('/@vite/client')) return void (this.ready = run); // the server's bare answer has no line to it
    const token = /wsToken = "([^"]+)"/.exec((await get('/@vite/client', '*/*')).text)[1], ws = new WebSocket(`${this.at.ws}/?token=${token}`, 'vite-hmr');
    this.onBeforeLine?.();
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no line to the server')); });
    if (run !== this.loads) return ws.close();
    this.ws = ws;
    ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.type === 'update') this.told.push(...m.updates.map((u) => `${u.type} ${u.path}`)); else if (m.type === 'full-reload') { this.told.push('load again'); this.load().catch((e) => this.told.push(`failed: ${e.message}`)); } };
    const say = (event, data) => ws.send(JSON.stringify({ type: 'custom', event, data })), code = /__DRAWN_FROM__=(\d+)/.exec(doc.text)?.[1];
    if (code) say('barkbot:drawn', Number(code));
    const to = new URL(this.path, this.at.base);
    if (doc.text.includes("'barkbot:failed', [location.pathname, location.search]")) say('barkbot:failed', [to.pathname, to.search]);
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
  const kid = startTestApp(port, { cwd: join(dir, 'app'), env, args: ['--host', '127.0.0.1'] });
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
  // The server draws the page before it tells an open one, and may take five seconds. Then a quiet moment: it is told once.
  const hear = async ({ told }) => { for (const from = Date.now(); !told.length && Date.now() - from < 10_000;) await wait(50); await wait(QUIET); };
  await up();
  const heard = {};
  for (const name of ['box', 'chat', 'look', 'looks', 'settings']) {
    const page = await open();
    assert.ok([...page.has.keys()].some((u) => u.startsWith('/src/components/Composer.tsx')) && [...page.has.keys()].some((u) => u.startsWith('/src/routes/index.tsx')), 'the page has the message box and the chat page');
    await wait(500);
    assert.deepEqual(page.told, [], 'files switched with no page open: the next one is not told to load again');
    git(dir, 'checkout', '-q', name);
    await hear(page);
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
  await hear(page);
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
      assert.match(first.html, /can't show this page[^]*fresh[12]/, 'a page loaded by hand shows the error');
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

// The small page: what a person reads, and a screen reader says.
const small = (tab) => {
  assert.equal(tab.status, 500);
  assert.match(tab.html, /<html lang="en">[^]*<title>BarkBot can't show this page right now<\/title>[^]*<main[^]*<h1[^]*can't show this page right now[^]*comes back by itself/);
  assert.doesNotMatch(tab.html, /"status":500/);
};
const back = (tab, ms) => tab.until(() => tab.status === 200 && tab.ready === tab.loads, ms);
const HALF = '\nconst half = (\n';

test('a server started on broken code: the small page, which rests, and loads when the code is mended; a call gets its own answer', { timeout: 120_000 }, async (t) => {
  let was;
  const at = await rig(t, undefined, undefined, (files) => { was = files.read(BOX); files.add(BOX, HALF); }), tab = new Tab(at);
  await tab.load();
  small(tab);
  assert.match(tab.html, /What the server says[^]*Composer\.tsx/);
  assert.ok(!tab.html.includes(at.dir), 'no folder of the machine in it');
  const call = await fetch(`${at.base}/api/version`, { headers: { accept: 'text/html' } });
  assert.deepEqual([call.status, (await call.json()).status], [500, 500], 'a call to the server is answered as before');
  await wait(QUIET * 2);
  assert.deepEqual(tab.told, [], 'it rests while the code is broken');
  at.write(BOX, was);
  assert.ok(await back(tab), 'mended: the page is there by itself');
  await wait(QUIET);
  // Vite loads the first page a server draws once more, when it had packages to make ready: its own, and only then.
  assert.equal(tab.told.length, at.log().includes('optimized dependencies changed. reloading') ? 2 : 1);
  tab.close();
});

test('the settings first and a new file late: the page asked for in between is the small page, and loads when the file is there', { timeout: 120_000 }, async (t) => {
  const at = await rig(t);
  await new Tab(at).load().then(() => wait(600));
  at.add('vite.config.ts', MARK);
  at.write(BOX, `import { fresh } from '../chat/fresh';\n${at.read(BOX)}\nexport const uses = fresh;\n`);
  await wait(3000); await at.up('/@vite/client');
  assert.match(at.log(), /restarting server/);
  const tab = new Tab(at);
  await tab.load();
  small(tab);
  at.write('src/chat/fresh.ts', "export const fresh = 'fresh';\n");
  assert.ok(await back(tab) && tab.new(BOX, 'uses'), 'the page is there by itself, with the new code');
  await wait(QUIET);
  assert.deepEqual(tab.told, ['load again']);
  tab.close();
});

test('a drawing that fails after 6 seconds: the small page, which rests, and loads when the code is mended', { timeout: 120_000 }, async (t) => {
  const at = await rig(t), tab = new Tab(at), was = at.read('src/chat/outbox.ts');
  await tab.load();
  await wait(600);
  at.write('src/chat/outbox.ts', `${was}\nif (typeof window === 'undefined') { await new Promise((r) => setTimeout(r, 6000)); throw new Error('late'); }\n`);
  assert.ok(await tab.until(() => tab.loads === 2 && tab.ready === 2, 30_000), 'the open page waits 5 seconds and is loaded');
  small(tab);
  await wait(14_000);
  assert.deepEqual(tab.told, ['load again'], 'it rests while the drawing fails');
  at.write('src/chat/outbox.ts', was);
  assert.ok(await back(tab, 10_000), 'mended: the page is there by itself, before the server would have tried without a change');
  await wait(QUIET);
  assert.deepEqual(tab.told, ['load again', 'load again']);
  tab.close();
});

test('one page cannot be drawn and the front page can: it rests, and is not loaded again and again', { timeout: 120_000 }, async (t) => {
  const GATE = 'src/routes/gate.$state.tsx', at = await rig(t), tab = new Tab(at, 0, '/gate/oracle-settings-updates?a=1'), was = at.read(GATE), broken = was.replace("createFileRoute('/gate/$state')({", (m) => `${m}\n  beforeLoad: () => { throw new Error('in gate') },`);
  assert.notEqual(broken, was);
  const front = new Tab(at);
  await front.load(); // a change counts when a page has had the file
  at.write(GATE, broken);
  await wait(QUIET);
  await tab.load();
  small(tab);
  assert.equal((await fetch(at.base)).status, 200);
  at.add('src/chat/outbox.ts', word('other')); // a change that does not mend it
  await wait(8000);
  assert.deepEqual([tab.told, front.told], [[], ['load again', 'load again']]);
  front.close();
  at.write(GATE, was);
  assert.ok(await back(tab));
  await wait(QUIET);
  assert.deepEqual(tab.told, ['load again']);
  tab.close();
});

test('the server tries by itself in the middle of its look at a change: one load, not one for each', { timeout: 120_000 }, async (t) => {
  // The front page takes 2 seconds, and the other page fails while there is a file outside the app.
  const at = await rig(t, undefined, undefined, (files) => {
    writeFileSync(join(files.dir, 'away'), '');
    for (const [f, id, does] of [['src/routes/index.tsx', '/', 'await new Promise((r) => setTimeout(r, 2000))'], ['src/routes/gate.$state.tsx', '/gate/$state', `if (process.getBuiltinModule('node:fs').existsSync(${JSON.stringify(join(files.dir, 'away'))})) throw new Error('away')`]]) files.write(f, files.read(f).replace(`createFileRoute('${id}')({`, (m) => `${m}\n  beforeLoad: async () => { if (typeof window === 'undefined') { ${does} } },`));
  });
  const front = new Tab(at), tab = new Tab(at, 0, '/gate/oracle-settings-updates');
  await front.load(); // a change counts when a page has had the file
  await wait(5000);
  await tab.load();
  small(tab);
  await wait(500);
  rmSync(join(at.dir, 'away'));
  at.add(BOX, word('meanwhile'));
  assert.ok(await back(tab));
  await wait(QUIET * 2);
  assert.deepEqual(tab.told, ['load again']);
  front.close(); tab.close();
});

test('a fault outside the code: the page comes back with no file changed, after few tries, each wait longer', { timeout: 120_000 }, async (t) => {
  // Drawing the page reads a file outside the app: "away" fails, "in turns" fails every other time. Each drawing leaves a line.
  const at = await rig(t, undefined, undefined, (files) => {
    writeFileSync(join(files.dir, 'state'), 'away');
    files.write(ROOT, files.read(ROOT).replace('  head: () => ({', `  beforeLoad: () => { if (typeof window !== 'undefined') return; const fs = process.getBuiltinModule('node:fs'), dir = ${JSON.stringify(files.dir)}; fs.appendFileSync(dir + '/drawn', Date.now() + '\\n'); const state = fs.readFileSync(dir + '/state', 'utf8'); if (state === 'away' || (state === 'in turns' && fs.readFileSync(dir + '/drawn', 'utf8').split('\\n').length % 2)) throw new Error('away') },\n  head: () => ({`));
  });
  const drawn = () => readFileSync(join(at.dir, 'drawn'), 'utf8').trim().split('\n').map(Number), state = (s) => writeFileSync(join(at.dir, 'state'), s);
  const tab = new Tab(at);
  await tab.load();
  small(tab);
  await wait(10_000);
  const at0 = drawn(), gaps = at0.slice(1).map((x, i) => x - at0[i]);
  t.diagnostic(`tried after ${gaps.map((g) => (g / 1000).toFixed(1))} seconds`);
  assert.ok(gaps.length >= 2 && gaps.length <= 3, `${gaps.length} tries in 10 seconds`);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1] * 1.6, `each wait is longer: ${gaps}`);
  assert.deepEqual(tab.told, []);
  state('here');
  assert.ok(await tab.until(() => tab.status === 200 && tab.ready === tab.loads, 60_000), `it comes back by itself; status ${tab.status}, told ${tab.told}, drawn after ${drawn().map((x) => x - at0[0])}`);
  assert.deepEqual(tab.told, ['load again']);
  tab.close();
  // Drawn for the try and not for the page, over and over: the loads grow further apart too. A change starts the waits anew.
  const other = new Tab(at);
  at.add(ROOT, word('anew'));
  await wait(QUIET);
  state('in turns');
  if (drawn().length % 2 === 0) await fetch(at.base).then((r) => r.text());
  await other.load();
  small(other);
  await wait(20_000);
  t.diagnostic(`a page drawn every other time: ${other.told.length} loads in 20 seconds`);
  assert.ok(other.told.length >= 2 && other.told.length <= 3, `${other.told.length} loads`);
  other.close();
});

// A package, and a file beside the code's own folder, both made up.
const PACKAGE = (dir) => { const at = join(dir, 'node_modules/made-up'); mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'package.json'), '{"name":"made-up","version":"1.0.0","type":"module","main":"index.js"}'); writeFileSync(join(at, 'index.js'), 'export default 1;\n'); };
const FILE = (dir) => writeFileSync(join(dir, 'app/made-up.ts'), 'export default 1;\n');
const asks = (files, f, from) => files.write(f, `import made from '${from}';\n${files.read(f)}\nif (made !== 1) throw new Error('made-up');\n`);
for (const [what, from, come] of [['package', 'made-up', PACKAGE], ['file', '../../made-up', FILE]]) for (const [who, f] of [['the page', 'src/routes/index.tsx'], ['a file the page uses', BOX]]) for (const running of [false, true]) {
  test(`a ${what} that ${who} asks for is missing ${running ? 'while the server runs' : 'as the server starts'}, and comes: the page is there by itself, once`, { timeout: 120_000 }, async (t) => {
    const at = await rig(t, undefined, undefined, running ? undefined : (files) => asks(files, f, from)), tab = new Tab(at);
    if (running) {
      const first = new Tab(at);
      await first.load(); // a change counts when a page has had the file
      first.close();
      asks(at, f, from);
      await wait(QUIET);
    }
    await tab.load();
    small(tab);
    assert.match(tab.html, /What the server says[^]*made-up/);
    await wait(3000);
    assert.deepEqual(tab.told, [], 'it rests while it is missing');
    come(at.dir);
    assert.ok(await back(tab, 20_000) && tab.new(f, 'made-up'), `it comes back by itself, with the new code; status ${tab.status}, told ${tab.told}`);
    await wait(QUIET);
    for (const u of tab.has.keys()) if (u.includes('made-up')) assert.equal((await fetch(at.base + u)).status, 200, `the browser gets ${u}`);
    // Vite makes a new package ready for the browser and then loads the page once more: its own, and only then.
    assert.equal(tab.told.length, at.log().includes('optimized dependencies changed. reloading') ? 2 : 1);
    tab.close();
  });
}

test('a missing file outside the folder the server watches, asked for by code for the server only: it comes, and so does the page', { timeout: 120_000 }, async (t) => {
  const at = await rig(t, undefined, undefined, (files) => asks(files, 'src/server/bots.ts', '../../../made-up')), tab = new Tab(at);
  await tab.load();
  small(tab);
  await wait(3000);
  writeFileSync(join(at.dir, 'made-up.ts'), 'export default 1;\n');
  assert.ok(await back(tab, 20_000), 'it comes back by itself');
  tab.close();
});

test('a missing package that comes: the browser gets its code too, what was loaded well is not run again, and code that never finishes holds nothing back', { timeout: 120_000 }, async (t) => {
  const ran = (dir) => join(dir, 'ran'), at = await rig(t, undefined, undefined, (files) => {
    asks(files, BOX, 'made-up');
    files.write('src/chat/well.ts', `if (typeof window === 'undefined') process.getBuiltinModule('node:fs').appendFileSync(${JSON.stringify(ran(files.dir))}, 'x');\nexport const well = 1;\n`);
    files.write('src/chat/never.ts', 'await new Promise(() => {});\nexport {};\n');
    files.write(ROOT, `import { well } from '../chat/well';\n${files.read(ROOT)}\nif (well && typeof window === 'undefined') void import('../chat/never');\n`);
  }), tab = new Tab(at), box = async () => (await fetch(`${at.base}/${BOX}`)).status;
  await tab.load();
  small(tab);
  assert.equal(await box(), 500, 'a browser that asks for the file while the package is missing');
  await wait(3000);
  PACKAGE(at.dir);
  assert.ok(await back(tab, 20_000), 'it comes back by itself');
  assert.equal(await box(), 200, 'the file the page needs in the browser');
  assert.equal(readFileSync(ran(at.dir), 'utf8'), 'x', 'loaded well: run once');
  tab.close();
});

test('code that fails as it is loaded, for a reason outside it: few tries, each wait longer, and the page comes back with no file changed', { timeout: 120_000 }, async (t) => {
  // Each time the file is run leaves a line; it fails while there is a file outside the app.
  const at = await rig(t, undefined, undefined, (files) => {
    writeFileSync(join(files.dir, 'away'), '');
    files.add('src/chat/outbox.ts', `\nif (typeof window === 'undefined') { const fs = process.getBuiltinModule('node:fs'), dir = ${JSON.stringify(files.dir)}; fs.appendFileSync(dir + '/ran', Date.now() + '\\n'); if (fs.existsSync(dir + '/away')) throw new Error('away'); }\n`);
  }), tab = new Tab(at);
  await tab.load();
  small(tab);
  await wait(10_000);
  const ran = readFileSync(join(at.dir, 'ran'), 'utf8').trim().split('\n').map(Number), gaps = ran.slice(1).map((x, i) => x - ran[i]);
  t.diagnostic(`run again after ${gaps.map((g) => (g / 1000).toFixed(1))} seconds`);
  assert.ok(gaps.length >= 2 && gaps.length <= 3, `run again ${gaps.length} times in 10 seconds`);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1] * 1.6, `each wait is longer: ${gaps}`);
  assert.deepEqual(tab.told, []);
  rmSync(join(at.dir, 'away'));
  assert.ok(await back(tab, 60_000), 'it comes back by itself');
  await wait(QUIET);
  assert.deepEqual(tab.told, ['load again']);
  tab.close();
});

for (const [what, answer] of [['fails', "{ throw new Error('made-up'); }"], ['never answers', 'new Promise(() => {})']]) {
  test(`being told that a package may have come ${what}: the server still tries, and the page comes back`, { timeout: 120_000 }, async (t) => {
    const at = await rig(t, undefined, undefined, (files) => {
      writeFileSync(join(files.dir, 'away'), '');
      files.add('src/chat/outbox.ts', `\nif (typeof window === 'undefined' && process.getBuiltinModule('node:fs').existsSync(${JSON.stringify(join(files.dir, 'away'))})) throw new Error('away');\n`);
      files.write('vite.config.ts', files.read('vite.config.ts').replace('viteReact(), loadAgain()', `viteReact(), loadAgain(), {name: 'made-up', watchChange: () => ${answer}}`));
    }), tab = new Tab(at);
    assert.match(at.read('vite.config.ts'), /name: 'made-up'/);
    await tab.load();
    small(tab);
    await wait(3000);
    rmSync(join(at.dir, 'away'));
    assert.ok(await back(tab, 40_000), 'it comes back by itself');
    tab.close();
  });
}
