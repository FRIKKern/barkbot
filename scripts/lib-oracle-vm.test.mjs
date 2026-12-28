import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import * as names from './lib/controls.mjs';
import { fileNumbers } from './lib/file-numbers.mjs';
import { beforeSend, sidOf } from './lib/host-guard.mjs';
import { esc, mark } from './lib/svg.mjs';
import { bubbles, transcriptCases } from './lib/transcript.mjs';
import { judged, scorer } from './lib/versions.mjs';
import { NO_BROWSER_MARKERS } from './lib/no-browser.mjs';
import { connect, mainPage, targets } from './oracle/cdp.mjs';
import { collect } from './oracle/collect.mjs';

const source = (file) => fileURLToPath(new URL(file, import.meta.url));
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-cli-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
// On a busy machine a program can take far longer than 5 s to start. One that is ended for its time gave no answer, and says so.
const RUN_MS = 120_000;
function start(what, program, args, options, ms = RUN_MS) {
  const result = spawnSync(program, args, { encoding: 'utf8', timeout: ms, ...options });
  if (result.error?.code === 'ETIMEDOUT') assert.fail(`${what} ran out of time: it was not done after ${ms / 1000} s, so this says nothing about its answer (a busy machine?)`);
  // EPIPE: the program ended before it had read its input, as one that refuses at once may do. Its exit code and words are the answer.
  if (result.error?.code !== 'EPIPE') assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}
const script = (file, lines) => writeFileSync(file, ['#!/bin/sh', 'set -eu', ...lines, ''].join('\n'), { mode: 0o755 });

test('a program that is ended for its time says so, and is not taken for a wrong answer', () => {
  assert.throws(() => start('slow', process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {}, 300), /^AssertionError.*: slow ran out of time: it was not done after 0\.3 s/);
});

const target = { type: 'page', url: 'about:blank', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/fixture' };
test('CDP discovery accepts a page and reports HTTP, JSON and connection failures', async (t) => {
  const url = 'http://127.0.0.1:9222/json/list';
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([
    null, { type: 'page' }, { type: 'page', url: 'devtools://devtools/' }, target,
  ]));
  assert.deepEqual(await mainPage(9222), target);
  const [[requested, options]] = fetch.mock.calls.map(({ arguments: args }) => args);
  assert.equal(requested, url);
  assert.equal(options.redirect, 'error');
  assert.ok(options.signal instanceof AbortSignal);
  fetch.mock.mockImplementationOnce(async () => new Response('{}', { status: 503 }));
  await assert.rejects(targets(9222), /returned HTTP 503/);
  fetch.mock.mockImplementationOnce(async () => new Response('not JSON'));
  await assert.rejects(targets(9222), /could not read the browser target list/);
  fetch.mock.mockImplementationOnce(async () => Response.json({}));
  await assert.rejects(targets(9222), /is not an array/);
  fetch.mock.mockImplementationOnce(async () => Response.json([]));
  await assert.rejects(mainPage(9222), /no page on port 9222/);
  fetch.mock.mockImplementationOnce(async () => { throw new Error('fixture refusal'); });
  await assert.rejects(targets(), /open Grok Bot with --remote-debugging-port=/);
});

function fakeSocket(t) {
  const sockets = [];
  const original = globalThis.WebSocket;
  globalThis.WebSocket = class {
    static OPEN = 1;
    readyState = 0;
    calls = [];
    closes = 0;
    constructor() { sockets.push(this); }
    open() { this.readyState = 1; this.onopen?.(); }
    remoteClose() { this.readyState = 3; this.onclose?.(); }
    close() { this.closes++; this.remoteClose(); }
    send(data) {
      if (this.sendError) throw this.sendError;
      this.calls.push(JSON.parse(data));
    }
    frame(data) { this.onmessage?.({ data }); }
    reply(message) { this.frame(JSON.stringify(message)); }
  };
  t.after(() => { globalThis.WebSocket = original; });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  return sockets;
}

async function connected(t) {
  const sockets = fakeSocket(t);
  const opening = connect(target, 9222);
  const [socket] = sockets;
  socket.open();
  return { page: await opening, socket };
}

test('CDP closes an expired or failed handshake and rejects an early remote close', async (t) => {
  const sockets = fakeSocket(t);
  const expired = assert.rejects(connect(target, 9222), /timed out connecting.*9222/);
  t.mock.timers.tick(5000);
  await expired;
  assert.equal(sockets[0].closes, 1);

  const failed = assert.rejects(connect(target, 9222), /could not connect.*9222/);
  sockets[1].onerror();
  await failed;
  assert.equal(sockets[1].closes, 1);
  const closed = assert.rejects(connect(target, 9222), /browser closed the connection/);
  sockets[2].remoteClose();
  await closed;
  assert.equal(sockets[2].closes, 0);
  await assert.rejects(connect({ ...target, webSocketDebuggerUrl: 'http://127.0.0.1:9222/' }, 9222), /no valid debugger WebSocket URL/);
  assert.equal(sockets.length, 3);
});

test('CDP correlates responses, dispatches events, and reports protocol errors', async (t) => {
  const { page, socket } = await connected(t);
  const events = [];
  page.on('Page.event', (params) => events.push(params));
  const first = page.send('Page.enable');
  const error = assert.rejects(page.send('Page.disable'), /fixture method error/);
  const evaluated = page.evaluate((s) => s, 'fixture');
  const [a, b, c] = socket.calls;
  assert.equal(c.method, 'Runtime.evaluate');
  assert.equal(c.params.awaitPromise, true);
  socket.reply({ method: 'Page.event', params: { sent: true } });
  socket.reply({ id: c.id, result: { result: { value: 'fixture' } } });
  socket.reply({ id: b.id, error: { message: 'fixture method error' } });
  socket.reply({ id: a.id, result: {} });
  assert.deepEqual(await first, {});
  assert.equal(await evaluated, 'fixture');
  assert.deepEqual(events, [{ sent: true }]);
  await error;

  const incomplete = assert.rejects(page.send('Page.enable'), /no DevTools result/);
  socket.reply({ id: socket.calls.at(-1).id });
  await incomplete;
  page.close();
});

test('CDP expires a silent command, ignores its late reply, and accepts later commands', async (t) => {
  const { page, socket } = await connected(t);
  const timeout = assert.rejects(page.send('Page.enable'), /timed out waiting for Page.enable after 30 s/);
  const late = socket.calls.at(-1).id;
  t.mock.timers.tick(30000);
  await timeout;
  const next = page.send('Page.disable');
  socket.reply({ id: late, result: { expired: true } });
  socket.reply({ id: socket.calls.at(-1).id, result: { active: true } });
  assert.deepEqual(await next, { active: true });
  page.close();
});

test('CDP rejects synchronous send failures and clears pending calls on a malformed frame', async (t) => {
  const { page, socket } = await connected(t);
  socket.sendError = new Error('fixture send failure');
  await assert.rejects(page.send('Page.enable'), /fixture send failure/);
  delete socket.sendError;
  const cyclic = {};
  cyclic.self = cyclic;
  await assert.rejects(page.send('Page.enable', cyclic), /circular structure/);
  assert.equal(socket.calls.length, 0);

  const pending = ['Page.enable', 'Page.disable'].map((method) => assert.rejects(page.send(method), /invalid DevTools message/));
  socket.frame('not JSON');
  await Promise.all(pending);
  await assert.rejects(page.send('Page.enable'), /invalid DevTools message/);
  assert.equal(socket.closes, 1);
  t.mock.timers.tick(30000);
});

test('CDP local close immediately rejects in-flight calls and closes the socket once', async (t) => {
  const { page, socket } = await connected(t);
  socket.close = () => { socket.closes++; socket.readyState = 2; };
  const pending = assert.rejects(page.send('Page.enable'), /connection was closed/);
  page.close();
  page.close();
  await pending;
  await assert.rejects(page.send('Page.disable'), /connection was closed/);
  assert.equal(socket.closes, 1);
  t.mock.timers.tick(30000);
});

test('the host guard recognizes only conversation event paths and checks the page origin', async () => {
  const sid = '00000000-0000-4000-8000-0000000002a8';
  const origin = 'http://localhost:3170';
  const stream = `/api/chat/${sid}/events`;
  const wrong = [`/other${stream}`, `${stream}/more`, `/?next=${stream}`, `/api/chat/${'-'.repeat(36)}/events`, `https://other.invalid${stream}`];
  assert.equal(sidOf(wrong, origin), null);
  assert.equal(sidOf([`${stream}?resume=1`, ...wrong], origin), sid);
  assert.equal(sidOf([`${origin}${stream}`]), sid);
  assert.ok((await beforeSend({ streams: wrong, origin }, 1, null)).refuse);
});

const element = (i, props) => ({ i, tag: 'div', box: [4, 8, 20, 16], style: {}, ...props });
test('version exceptions mask descendants of the details panel and reject broken ancestry', () => {
  const state = { id: 'oracle-ask-choice', elements: [
    element(0, { tag: 'aside', label: 'Conversation details' }),
    element(1, { parent: 0 }),
    element(2, { parent: 1 }),
    element(3, {}),
  ] };
  assert.deepEqual(judged(state).elements.map((e) => [e.notJudged, e.box]), [
    [true, [4, 8, 0, 0]], [true, [4, 8, 0, 0]], [true, [4, 8, 0, 0]], [undefined, [4, 8, 20, 16]],
  ]);
  const baseline = { ...state, id: 'oracle-main-1600' };
  assert.equal(judged(baseline), baseline);
  assert.throws(() => judged({ ...state, elements: [element(0, { parent: 1 })] }), /oracle-ask-choice: element 0 has invalid parent 1/);
});

test('transcript ancestry failures identify the state and offending parent', () => {
  assert.throws(() => bubbles({ id: 'fixture', elements: [
    element(0, { role: 'article', style: { 'border-radius': '4px' } }),
    element(1, { parent: 2 }),
  ] }), /fixture: element 1 has invalid parent 2/);
});

test('transcript time labels compare without an oracle row and fail on invalid measurements', () => {
  const time = element(0, { tag: 'time', text: 'Today' });
  const oracle = { elements: [time] };
  const ours = { elements: [time, element(1, { role: 'article', box: [4, 35, 20, 16] })] };
  assert.deepEqual(transcriptCases(oracle, ours), [{ key: 'time', pass: true, why: undefined }]);
  const [missing] = transcriptCases(ours, oracle);
  assert.equal(missing.pass, false);
  assert.match(missing.why, /no row under it/);
  const [invalid] = transcriptCases(oracle, { elements: [{ ...time, box: [undefined, 8, 20, 16] }] });
  assert.equal(invalid.pass, false);
  assert.match(invalid.why, /x has an invalid measurement/);
});

test('SVG text keeps Unicode and escapes XML markup and invalid characters', () => {
  assert.equal(esc('🐾 & < >\u0000\ud800'), '🐾 &amp; &lt; &gt;\ufffd\ufffd');
  assert.match(mark(20, 20, 20, { fill: 'url("#ear&ink")' }), /fill="url\(&quot;#ear&amp;ink&quot;\)"/);
});

test('collection works with an element that exposes attributes without dataset', () => {
  const body = { querySelectorAll: () => [el], parentElement: null };
  const el = {
    tagName: 'EXAMPLE',
    parentElement: body,
    childNodes: [],
    getBoundingClientRect: () => ({ x: 1, y: 2, left: 1, top: 2, width: 3, height: 4, right: 4, bottom: 6 }),
    getAttribute: (key) => (key === 'data-role' ? 'fixture' : null),
    hasAttribute: () => false,
    closest: () => null,
    matches: () => false,
  };
  const styles = { opacity: '1', backgroundColor: '#fff', getPropertyValue: () => '' };
  const env = {
    document: { body, documentElement: {} },
    getComputedStyle: () => styles,
    innerWidth: 32,
    innerHeight: 32,
    devicePixelRatio: 1,
  };
  const snapshot = runInNewContext(`(${collect})()`, env);
  assert.equal(snapshot.elements[0].dataRole, 'fixture');
  assert.throws(() => runInNewContext(`(${collect})()`, { document: { body: null } }), /cannot collect a page without a body/);
});

// The conversation is inert, its composer transparent, and the viewer comes later in the DOM.
// Keep the reference independent of collect so losing both prompts cannot give a pass.
const promptBox = [333, 715.5, 426, 20];
const covered = { inert: true, wrap: { opacity: '0' } };
function gatePage(...rows) {
  const all = [], body = { querySelectorAll: () => all };
  function add(parentElement, tag, attrs, style, [x, y, width, height]) {
    const el = {
      parentElement, tagName: tag.toUpperCase(), childNodes: [],
      style: { visibility: parentElement.style?.visibility ?? 'visible', ...style },
      getBoundingClientRect: () => ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height }),
      getAttribute: (k) => attrs[k] ?? null, hasAttribute: (k) => k in attrs,
      matches: (s) => s.split(',').some((part) => part === tag || part === `[role=${attrs.role}]` || (part === '[inert]' && 'inert' in attrs)),
      closest(s) { return this.matches(s) ? this : parentElement.closest?.(s) ?? null; },
    };
    all.push(el);
    return el;
  }
  for (const { box = promptBox, label = 'Prompt', inert, wrap, self, ownInert } of rows) {
    const section = add(body, 'section', inert ? { inert: '' } : {}, {}, box);
    const parent = add(section, 'div', {}, wrap, box);
    const attrs = { 'aria-label': label, ...(ownInert && { inert: '' }) };
    if (label === 'Prompt') attrs.role = 'textbox';
    add(parent, attrs.role ? 'div' : 'button', attrs, self, box);
  }
  const env = {
    document: { body }, innerWidth: 1040, innerHeight: 760, devicePixelRatio: 2, selector: names.CONTROL_SELECTOR,
    getComputedStyle: (e) => ({ opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'rgb(18, 18, 18)', getPropertyValue: (k) => e.style?.[k] ?? '', ...e.style }),
  };
  return { ours: runInNewContext(`(${collect})(null, selector)`, env), sweep: runInNewContext(`(${collect})()`, env) };
}
function promptCases(ours) {
  const want = { elements: [element(0, { role: 'textbox', label: 'Prompt', box: promptBox })] };
  return scorer(want, ours, 1, [])(want);
}

test('Gate A measures the viewer prompt even when the transparent conversation comes first', () => {
  const { ours, sweep } = gatePage({ ...covered, box: [148, 712, 476, 20] }, { box: [332.5, 715.5, 427, 20] });
  assert.deepEqual(names.controls(sweep).map(({ e }) => e.box[0]), [148, 332.5]);
  assert.deepEqual(promptCases(ours), [{ key: 'control:Prompt', pass: true, why: undefined }]);
  assert.deepEqual(names.controls(ours).map(({ e }) => e.box[0]), [332.5]);
});

test('Gate A fails a missing viewer prompt even with a covered twin at exactly the right place', () => {
  const { ours, sweep } = gatePage(covered, { label: 'Back to chat' });
  assert.deepEqual(names.controls(sweep).map((c) => c.name), ['Prompt', 'Back to chat']);
  assert.deepEqual(promptCases(ours), [{ key: 'control:Prompt', pass: false, why: 'missing' }]);
  assert.deepEqual(names.controls(ours).map((c) => c.name), ['Back to chat']);
});

test('Gate A fails the viewer prompt at the wrong size even when the covered twin fits', () => {
  const { ours } = gatePage(covered, { box: [333, 715.5, 428, 20] });
  assert.deepEqual(promptCases(ours), [{ key: 'control:Prompt', pass: false, why: 'box off by 0,0,2,0' }]);
});

test('Gate A fails a misplaced viewer prompt even when the covered twin fits', () => {
  const { ours } = gatePage(covered, { box: [335, 715.5, 426, 20] });
  assert.deepEqual(promptCases(ours), [{ key: 'control:Prompt', pass: false, why: 'box off by 2,0,0,0' }]);
});

test('Gate A keeps the usual visibility checks and drops only the inert control under a transparent parent', () => {
  const { ours, sweep } = gatePage(
    { ...covered, label: 'Behind' }, { label: 'Visible', inert: true }, { label: 'Usable', wrap: { opacity: '0' } },
    { label: 'Clear', self: { opacity: '0' } }, { label: 'Fading', ownInert: true, wrap: { opacity: '0.00001' } },
    { label: 'Hidden without inert', self: { visibility: 'hidden' } },
    { label: 'Hidden', ownInert: true, wrap: { visibility: 'hidden' } }, { label: 'Off', ownInert: true, self: { opacity: '0' } },
  );
  const kept = ['Visible', 'Usable', 'Fading'];
  assert.deepEqual(names.controls(sweep).map((c) => c.name), ['Behind', ...kept]);
  assert.deepEqual(names.controls(ours).map((c) => c.name), kept);
  assert.deepEqual(names.namedElements(ours).map((c) => c.key), kept.map((n) => `control:${n}`));
});

test('file-number checks isolate concurrent files and clean up after failures', async (t) => {
  const dir = workspace(t);
  const path = (...parts) => join(dir, ...parts);
  const stubs = [{ rows: [] }, { rows: [] }];
  const release = Promise.withResolvers();
  let started = 0;
  const open = async () => {
    if (++started === 2) release.resolve();
    await release.promise;
    const dirs = readdirSync(path('.cache'));
    assert.equal(dirs.length, 2);
    for (const d of dirs) assert.equal(readFileSync(path('.cache', d, 'b', 'note.txt'), 'utf8'), 'note 2\n');
    throw new Error('fixture open failed');
  };
  await Promise.all(stubs.map((stub) => assert.rejects(fileNumbers({ path, port: 42, stub, base: 'fixture', open }), /fixture open failed/)));
  assert.deepEqual(readdirSync(path('.cache')), []);
  assert.deepEqual(stubs.map((stub) => stub.rows), [[], []]);
});

test('board CLI refuses malformed or duplicate data and replaces a valid snapshot', (t) => {
  const dir = workspace(t);
  for (const subdir of ['scripts/lib', 'parity', 'bin']) mkdirSync(join(dir, subdir), { recursive: true });
  copyFileSync(source('board.mjs'), join(dir, 'scripts', 'board.mjs'));
  copyFileSync(source('lib/data.mjs'), join(dir, 'scripts', 'lib', 'data.mjs'));
  writeFileSync(join(dir, '.barkpark.json'), '{"goal":"task-fixture"}');
  const board = join(dir, 'parity', 'board.json');
  writeFileSync(board, 'prior snapshot');
  script(join(dir, 'bin', 'bp'), ['printf "%s\\n" "$BOARD_FIXTURE"']);
  const run = (payload) => start('board.mjs', process.execPath, [join(dir, 'scripts', 'board.mjs')], {
    env: { PATH: join(dir, 'bin'), BOARD_FIXTURE: payload },
  });
  const row = { title: 'BarkBot S2 test', doc_id: 'task-2', lifecycle_status: 'open' };
  for (const [payload, error] of [
    ['bad JSON', /board: bp did not return JSON/],
    ['{"children":{}}', /board: bp did not return a children array/],
    [JSON.stringify({ children: [{ title: row.title }] }), /without an id or status/],
    [JSON.stringify({ children: [row, row] }), /more than one task for S2/],
  ]) {
    const result = run(payload);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, error);
    assert.equal(readFileSync(board, 'utf8'), 'prior snapshot');
  }
  const good = run(JSON.stringify({ children: [{ ...row, title: 'BarkBot S10 test' }, row] }));
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(board, 'utf8')).slices), ['S2', 'S10']);
  assert.deepEqual(readdirSync(join(dir, 'parity')), ['board.json']);
});

// The gate CLIs run with no way to start anything: every child process, server, fetch and WebSocket throws or
// answers 503. So the no-browser markers (scripts/lib/no-browser.mjs) read as absent here, and these tests judge the
// gate's own order on every machine, the marked Studio too; no-browser.test.mjs judges the refusal itself.
const gatePreload = `data:text/javascript,${encodeURIComponent(`
  import child from 'node:child_process';
  import fs from 'node:fs';
  import net from 'node:net';
  import { syncBuiltinESMExports } from 'node:module';
  for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
    child[name] = () => { throw new Error('unexpected child process'); };
  }
  net.createServer = () => { throw new Error('unexpected server'); };
  const markers = new Set(${JSON.stringify(NO_BROWSER_MARKERS)});
  const existsSync = fs.existsSync;
  fs.existsSync = (p) => !markers.has(String(p)) && existsSync(p);
  syncBuiltinESMExports();
  globalThis.fetch = async () => new Response(null, { status: 503 });
  globalThis.WebSocket = class { constructor() { throw new Error('unexpected WebSocket'); } };
`)}`;
// A private cache: Gate A makes .cache/gate-chrome-<port> and deletes it on exit, so a run against the repo's
// .cache would take a real profile on that port with it (and race no-browser.test.mjs).
function gate(t, file, ...args) {
  return start(file, process.execPath, ['--import', gatePreload, source(file), ...args], {
    env: { ...process.env, BARKBOT_TEST_CACHE_DIR: workspace(t) },
  });
}

test('both gate CLIs reject --ci with --accept before creating any process or server', (t) => {
  for (const file of ['gate.mjs', 'gate-b.mjs']) {
    const result = gate(t, file, '--ci', '--accept');
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /--accept requires a recording run without --ci/);
  }
});

test('Gate A reports a scene server failure before trying to launch Chrome', (t) => {
  const result = gate(t, 'gate.mjs', '--ci', '--url', 'http://fixture.invalid', '--port', '3170', '--chrome-port', '9222', '--only', 'oracle-main-1280');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Gate A: \/gate\/oracle-main-1280 returned HTTP 503/);
});

function vmFixture(t, enroll) {
  const dir = workspace(t);
  const home = join(dir, "VM owner's home");
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  mkdirSync(join(home, 'BarkBot', 'home'), { recursive: true });
  script(join(bin, 'barkpark-chat-host'), [
    'printf "%s\\n" "$@" > "$VM_FIXTURE/args"',
    'IFS= read -r code',
    '[ "$code" = fixture-code ]',
    ...enroll,
  ]);
  script(join(bin, 'claude'), ['pwd > "$VM_FIXTURE/claude"']);
  const run = () => start('barkbot-owner-setup', '/bin/bash', [source('vm/barkbot-owner-setup')], {
    env: { HOME: home, PATH: `${bin}:/usr/bin:/bin`, VM_FIXTURE: dir },
    input: '  fixture-code \t\r\n',
  });
  return { dir, home, run };
}

test('VM enrollment passes the code on stdin, preserves spaced arguments, and creates private state', (t) => {
  const { dir, home, run } = vmFixture(t, [
    'umask > "$VM_FIXTURE/umask"',
    'mkdir -p "${7%/*}"',
    'printf "{}\\n" > "$7"',
  ]);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const state = join(home, '.config', 'barkbot', 'chat-host.json');
  assert.deepEqual(readFileSync(join(dir, 'args'), 'utf8').trimEnd().split('\n'), [
    'enroll', '--url', 'https://guerrilla.barkpark.cloud', '--root', join(home, 'BarkBot', 'home'), '--state', state,
  ]);
  assert.equal(Number.parseInt(readFileSync(join(dir, 'umask'), 'utf8'), 8), 0o077);
  assert.equal(statSync(state).mode & 0o777, 0o600);
  assert.equal(readFileSync(join(dir, 'claude'), 'utf8').trimEnd(), join(home, 'BarkBot', 'home'));
});

test('VM refuses to start Claude when the enrollment command leaves no state', (t) => {
  const { dir, run } = vmFixture(t, []);
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Enrollment did not write/);
  assert.throws(() => statSync(join(dir, 'claude')), { code: 'ENOENT' });
});

test('VM refuses a directory at the state path before enrolling or starting Claude', (t) => {
  const { dir, home, run } = vmFixture(t, []);
  mkdirSync(join(home, '.config', 'barkbot', 'chat-host.json'), { recursive: true });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Enrollment state is not a file/);
  assert.throws(() => statSync(join(dir, 'args')), { code: 'ENOENT' });
  assert.throws(() => statSync(join(dir, 'claude')), { code: 'ENOENT' });
});
