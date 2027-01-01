// Settings > Updates' Check for updates, without a browser: chat/version.ts against stand-in answers
// from GET /api/version, the route itself, and the page's one live region (components/said.ts) on a
// small stand-in document. The browser half (the line, focus, aria-busy, the region outside the
// dialog, 390 px, both themes) is scripts/lib/updates-check.mjs in `npm run behaviour`.
import assert from 'node:assert/strict';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = new URL('../app/src/', import.meta.url).href;
const router = 'export const createFileRoute = (path) => (options) => ({path, ...options})';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@tanstack/react-router') return next(`data:text/javascript,${encodeURIComponent(router)}`, context);
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.tsx?$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(source) || !url.endsWith('.ts')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' }) };
  },
});
globalThis.__BARKBOT_VERSION__ = 'abc1234';

const { checkForUpdate, failureOf, updateWords, VERSION_PATH } = await import('../app/src/chat/version.ts');
const { Route } = await import('../app/src/routes/api/version.ts');
const { say, sayReady, SAID_ID } = await import('../app/src/components/said.ts');

const answer = (res) => {
  const asked = [];
  const get = async (href, init) => { asked.push({ href, init }); if (res instanceof Error) throw res; return typeof res === 'function' ? res() : res; };
  return { get, asked };
};
const quiet = (t) => t.mock.method(console, 'warn', () => {});

// Run the page's automatic check on its own. Hold each response until its turn, then await
// the same promise the page subscribed to first. The page's setter drives both the line and Reload.
async function automatic(run) {
  const route = readFileSync(new URL('routes/index.tsx', source), 'utf8');
  const effect = route.match(/useEffect\(\(\) => \{\s+if \(!prefs\.autoUpdates\)[^]*?\}, \[prefs\.autoUpdates\]\)/);
  assert.ok(effect, 'the automatic update effect');
  const document = Object.assign(new EventTarget(), { hidden: false });
  const requests = [], writes = [];
  const mount = (autoUpdates) => runInNewContext(effect[0], {
    document, CustomEvent, performance, prefs: { autoUpdates }, useEffect: (start) => start(), updateWords,
    setNewer: (line) => writes.push(line),
    checkForUpdate: () => {
      const { promise, resolve } = Promise.withResolvers();
      const result = checkForUpdate('abc1234', () => promise);
      requests.push({ resolve, result });
      return result;
    },
  });
  const show = (before) => {
    assert.deepEqual(writes, before);
    const count = requests.length;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(requests.length, count + 1);
    const { resolve, result } = requests[count];
    return (build, status = 200) => {
      resolve(Response.json({ build }, { status }));
      return result;
    };
  };
  let cleanup = mount(true);
  try {
    assert.equal(requests.length, 0);
    await run({ show, writes, off: () => { cleanup(); cleanup = mount(false); }, document, requests });
  } finally {
    cleanup?.();
    for (const request of requests) request.resolve(Response.json({ build: null }));
    await Promise.all(requests.map((r) => r.result));
  }
}

const notice = 'A newer BarkBot is running (def5678)';
// Run the live Updates page up to its JSX, with the same document as the tab's check.
// Its manual check sees this build. Leave the dialog mounted as the tab is shown again.
test('a tab shown again replaces the open Settings answer and clears Reload when current again', (t) => {
  quiet(t);
  return automatic(async ({ show, writes, document }) => {
    const pages = readFileSync(new URL('components/overlays/SettingsPages.tsx', source), 'utf8');
    const body = pages.match(/function UpdatesPage\([^]*?\n  return \(/)[0].split('\n  return (')[0];
    let answer;
    const check = runInNewContext(stripTypeScriptTypes(body + '\n  return check\n}\nUpdatesPage({live: true})'), {
      document, performance, updateWords, sayReady() {}, say() {},
      useState: (initial) => [initial, (u) => { answer = u; }],
      useRef: (current) => ({ current }), useEffect: (start) => { const stop = start(); if (stop) t.after(stop); },
      checkForUpdate: async () => ({ state: 'current' }),
    });
    await check();
    assert.equal(updateWords(answer), "You're up to date");
    await show([])('def5678');
    assert.deepEqual(writes, [notice]);
    assert.equal(updateWords(answer), notice, 'the open Updates page must show the same build as the conversation');
    await show([notice])(null, 503);
    assert.equal(updateWords(answer), notice);
    await show([notice])('abc1234');
    assert.equal(updateWords(answer), "You're up to date");
  });
});

test('an older automatic check cannot take away a newer notice and Reload', () =>
  automatic(async ({ show, writes }) => {
    const first = show([]), second = show([]);
    assert.deepEqual(await second('def5678'), { state: 'newer', build: 'def5678' });
    assert.deepEqual(writes, [notice]);
    assert.deepEqual(await first('abc1234'), { state: 'current' });
    assert.deepEqual(writes, [notice], 'the late current answer must not clear the notice');
  }));

test('failed automatic checks leave older successes and the notice alone, a later current clears it', (t) => {
  quiet(t);
  return automatic(async ({ show, writes }) => {
    const first = show([]), second = show([]);
    assert.equal((await second(null, 503)).state, 'failed');
    assert.deepEqual(writes, []);
    await first('def5678');
    assert.equal((await show([notice])(null, 503)).state, 'failed');
    await show([notice])('abc1234');
    assert.deepEqual(writes, [notice, null]);
  });
});

test('turning automatic updates off clears the notice and retires an outstanding check', () =>
  automatic(async ({ show, writes, off, document, requests }) => {
    await show([])('def5678');
    const pending = show([notice]);
    assert.deepEqual(writes, [notice]);
    off();
    assert.deepEqual(writes, [notice, null]);
    assert.equal(requests.length, 2);
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(requests.length, 2, 'no check when shown with automatic updates off');
    assert.equal((await pending('fed4321')).state, 'newer');
    assert.deepEqual(writes, [notice, null]);
  }));

test('a check asks GET /api/version, never cached, with a deadline', async (t) => {
  const { get, asked } = answer(Response.json({ build: 'abc1234' }));
  assert.deepEqual(await checkForUpdate('abc1234', get), { state: 'current' });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].href, VERSION_PATH);
  assert.equal(VERSION_PATH, '/api/version');
  assert.equal(asked[0].init.cache, 'no-store');
  assert.ok(asked[0].init.signal instanceof AbortSignal);
});

test('another build is newer; no name on either side is unknown', async () => {
  assert.deepEqual(await checkForUpdate('abc1234', answer(Response.json({ build: 'def5678' })).get), { state: 'newer', build: 'def5678' });
  assert.deepEqual(await checkForUpdate('abc1234', answer(Response.json({ build: null })).get), { state: 'unknown' });
  assert.deepEqual(await checkForUpdate(null, answer(Response.json({ build: 'def5678' })).get), { state: 'unknown' });
});

// Lasting (401, 403, 404) apart from for now (408, 429, 5xx, no answer): the line says whether pressing again can help.
for (const [status, why] of [[401, 'unauthorized'], [403, 'forbidden'], [404, 'not-found'], [408, 'unavailable'], [429, 'unavailable'], [500, 'unavailable'], [502, 'unavailable'], [503, 'unavailable']]) {
  test(`HTTP ${status} from the version check is ${why}`, async (t) => {
    quiet(t);
    assert.equal(failureOf(status), why);
    assert.deepEqual(await checkForUpdate('abc1234', answer(new Response('refused', { status })).get), { state: 'failed', why });
  });
}

test('no answer is unavailable, or offline when the browser says it is offline', async (t) => {
  quiet(t);
  assert.deepEqual(await checkForUpdate('abc1234', answer(new TypeError('fetch failed')).get), { state: 'failed', why: 'unavailable' });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  t.after(() => (had ? Object.defineProperty(globalThis, 'navigator', had) : delete globalThis.navigator));
  assert.deepEqual(await checkForUpdate('abc1234', answer(new TypeError('fetch failed')).get), { state: 'failed', why: 'offline' });
});

test('a 200 that is not the version (a sign-in page in front of BarkBot) is for now, not current', async (t) => {
  quiet(t);
  const html = new Response('<!doctype html><title>Sign in</title>', { headers: { 'content-type': 'text/html' } });
  assert.deepEqual(await checkForUpdate('abc1234', answer(html).get), { state: 'failed', why: 'unavailable' });
  assert.deepEqual(await checkForUpdate('abc1234', answer(Response.json({ build: 7 })).get), { state: 'failed', why: 'unavailable' });
});

test('the words: for now says check again; 401 says sign in again; 403 says pressing again will not help; 404 says reload', () => {
  const w = (why) => updateWords({ state: 'failed', why });
  assert.match(w('offline'), /offline.*Check for updates again/);
  assert.match(w('unavailable'), /did not answer.*Check for updates again/);
  assert.match(w('unauthorized'), /Sign in again/);
  assert.doesNotMatch(w('unauthorized'), /Check for updates again/);
  assert.match(w('forbidden'), /403.*will not help/);
  assert.doesNotMatch(w('forbidden'), /Check for updates again/);
  assert.match(w('not-found'), /404.*Reload/);
  assert.equal(updateWords({ state: 'current' }), "You're up to date");
  assert.equal(updateWords({ state: 'newer', build: 'def5678' }), 'A newer BarkBot is running (def5678)');
  // Every failure has its own words.
  assert.equal(new Set(['offline', 'unavailable', 'unauthorized', 'forbidden', 'not-found'].map(w)).size, 5);
});

test('GET /api/version answers the build this server runs, never cached', async () => {
  assert.equal(Route.path, '/api/version');
  const res = await Route.server.handlers.GET({});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { build: 'abc1234' });
});

// A stand-in document: enough of the DOM for said.ts, recording each line a region is given, and where.
function standInDocument() {
  const lines = [];
  const el = (tag) => {
    const node = {
      tag, id: '', className: '', attrs: {}, dataset: {}, children: [], parent: null, _text: '',
      setAttribute(k, v) { this.attrs[k] = String(v); },
      replaceChildren(...kids) { this.children = kids; if (kids.length) lines.push({ in: this.parent?.tag, text: kids.map((k) => k.textContent).join('') }); },
      append(...kids) { for (const k of kids) k.parent = this; this.children.push(...kids); },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; },
      closest(sel) { for (let n = this; n; n = n.parent) if (sel === '[aria-modal="true"]' && n.attrs['aria-modal'] === 'true') return n; return null; },
      get textContent() { return this._text || this.children.map((k) => k.textContent).join(''); },
      set textContent(v) { this._text = v; },
    };
    return node;
  };
  const body = el('body');
  const all = (n) => n.children.flatMap((c) => [c, ...all(c)]);
  return {
    lines, body, el,
    document: {
      body, activeElement: null, createElement: el,
      getElementById: (id) => all(body).find((c) => c.id === id) ?? null,
      querySelectorAll: (sel) => (sel === '[aria-modal="true"]' ? all(body).filter((c) => c.attrs['aria-modal'] === 'true') : []),
    },
  };
}

test('one live region on the body: made once, polite and atomic, each event one line, the same words twice said twice', async (t) => {
  const dom = standInDocument();
  globalThis.document = dom.document;
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
  t.after(() => { delete globalThis.document; delete globalThis.requestAnimationFrame; });

  const region = sayReady();
  assert.equal(sayReady(), region, 'a second part that speaks finds the same region');
  assert.equal(dom.body.children.length, 1);
  assert.equal(region.id, SAID_ID);
  assert.equal(region.attrs.role, 'status');
  assert.equal(region.attrs['aria-live'], 'polite');
  assert.equal(region.attrs['aria-atomic'], 'true');

  // Events that come together each get their own line, in order; none is dropped.
  void say('Checking for updates');
  void say("You're up to date");
  void say('Checking for updates');
  await say("You're up to date");
  assert.deepEqual(dom.lines.map((l) => l.text), ['Checking for updates', "You're up to date", 'Checking for updates', "You're up to date"]);
  assert.equal(region.dataset.said, '4');
  assert.equal(region.textContent, "You're up to date");
  assert.equal(dom.body.children.length, 1, 'still one region');
});

test('a quick answer leaves the start of the check in the live region for a frame', async (t) => {
  const dom = standInDocument(), frames = [];
  globalThis.document = dom.document;
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  t.after(() => { delete globalThis.document; delete globalThis.requestAnimationFrame; });

  const region = sayReady();
  void say('Checking for updates');
  const done = say("You're up to date");
  // Read after all the promise callbacks for each frame, as a mutation alone can vanish before paint.
  const seen = [];
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  await settle();
  while (frames.length && seen.length < 8) {
    for (const f of frames.splice(0)) f();
    await settle();
    seen.push(region.textContent);
  }
  assert.deepEqual(seen.filter((line, i) => line !== seen[i - 1]), ['', 'Checking for updates', '', "You're up to date"]);
  await done;
  assert.equal(region.dataset.said, '2');
});

// macOS takes everything outside an aria-modal dialog out of the accessibility tree, so a region on the
// body is never heard while Settings is open: there the message goes into the dialog, and only there.
test('with a modal dialog open, each message is said in a region inside it and not on the body; once it closes, on the body', async (t) => {
  const dom = standInDocument();
  globalThis.document = dom.document;
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
  t.after(() => { delete globalThis.document; delete globalThis.requestAnimationFrame; });

  const dialog = dom.el('dialog');
  dialog.setAttribute('aria-modal', 'true');
  dom.body.append(dialog);
  const inside = sayReady();
  assert.equal(inside.parent, dialog, 'made inside the open dialog before its first message');
  assert.equal(inside.attrs['aria-live'], 'polite');
  assert.ok(dom.document.getElementById(SAID_ID), 'the body region is made too, for after the dialog closes');
  assert.equal(sayReady(), inside, 'one region per dialog');

  await say('Checking for updates');
  await say("You're up to date");
  assert.deepEqual(dom.lines, [{ in: 'dialog', text: 'Checking for updates' }, { in: 'dialog', text: "You're up to date" }]);

  // Escape while a check runs: the dialog is gone before the answer, which is said on the body, once.
  void say('Checking for updates');
  dialog.remove();
  await say("You're up to date");
  assert.deepEqual(dom.lines.slice(2), [{ in: 'body', text: 'Checking for updates' }, { in: 'body', text: "You're up to date" }]);
  assert.equal(dom.lines.length, 4, 'no message said twice');
});

// The behaviour rule "Settings closed with Escape while a check runs" went red on main (run 49364374633) with the start
// said on the body: its Escape came while say() still waited for its two frames. Here the frames only pass when the test
// lets them, so both orders are fixed: Escape after the start was said in the dialog (what that rule now waits for),
// and Escape inside the frames (what the slow runner did), where the start is said on the body, once, by design.
test('Escape while a check runs: where the start is said hangs only on whether its frames passed before the dialog closed', async (t) => {
  const run = async (closeInsideFrames) => {
    const dom = standInDocument();
    globalThis.document = dom.document;
    const frames = [];
    globalThis.requestAnimationFrame = (f) => { frames.push(f); };
    const asked = async () => { while (!frames.length) await new Promise((ok) => setImmediate(ok)); };
    const pass = async () => { for (let i = 0; i < 2; i++) { await asked(); frames.shift()(); } };
    const dialog = dom.el('dialog');
    dialog.setAttribute('aria-modal', 'true');
    dom.body.append(dialog);
    sayReady();

    const start = say('Checking for updates');
    await asked(); // say() has found the dialog's region and waits for its first frame
    if (closeInsideFrames) dialog.remove();
    await pass();
    await start;
    if (!closeInsideFrames) dialog.remove();
    const answer = say("You're up to date");
    await pass();
    await answer;
    return dom.lines;
  };
  t.after(() => { delete globalThis.document; delete globalThis.requestAnimationFrame; });

  assert.deepEqual(await run(false), [{ in: 'dialog', text: 'Checking for updates' }, { in: 'body', text: "You're up to date" }],
    'Escape once the start was said: the start in the dialog, the answer on the body');
  assert.deepEqual(await run(true), [{ in: 'body', text: 'Checking for updates' }, { in: 'body', text: "You're up to date" }],
    'Escape inside the frames: both on the body, each once (what run 49364374633 read)');
});
