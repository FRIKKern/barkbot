// Settings > Updates' Check for updates, without a browser: chat/version.ts against stand-in answers
// from GET /api/version, the route itself, and the page's one live region (components/said.ts) on a
// small stand-in document. The browser half (the line, focus, aria-busy, the region outside the
// dialog, 390 px, both themes) is scripts/lib/updates-check.mjs in `npm run behaviour`.
import assert from 'node:assert/strict';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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

// A stand-in document: enough of the DOM for said.ts, recording each line the region is given.
function standInDocument() {
  const lines = [];
  const el = (tag) => {
    const node = {
      tag, id: '', className: '', attrs: {}, dataset: {}, children: [], _text: '',
      setAttribute(k, v) { this.attrs[k] = String(v); },
      replaceChildren(...kids) { this.children = kids; if (kids.length) lines.push(kids.map((k) => k.textContent).join('')); },
      append(...kids) { this.children.push(...kids); },
      get textContent() { return this._text || this.children.map((k) => k.textContent).join(''); },
      set textContent(v) { this._text = v; },
    };
    return node;
  };
  const body = el('body');
  return {
    lines, body,
    document: { body, createElement: el, getElementById: (id) => body.children.find((c) => c.id === id) ?? null },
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
  assert.deepEqual(dom.lines, ['Checking for updates', "You're up to date", 'Checking for updates', "You're up to date"]);
  assert.equal(region.dataset.said, '4');
  assert.equal(region.textContent, "You're up to date");
  assert.equal(dom.body.children.length, 1, 'still one region');
});
