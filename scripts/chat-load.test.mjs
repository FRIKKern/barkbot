import assert from 'node:assert/strict';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {mkdtempSync, readFileSync, rmdirSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import test, {after} from 'node:test';
import {isDeepStrictEqual} from 'node:util';

// Run the real loadChat handler with Barkpark responses, without a browser or a real account.
const source = new URL('../app/src/', import.meta.url).href;
const start = 'export const createServerFn = () => ({validator: validate => ({handler: handle => ({data}) => handle({data: validate(data)})})})';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@tanstack/react-start') return next(`data:text/javascript,${encodeURIComponent(start)}`, context);
    if (specifier === '@tanstack/react-start/server-only') return next('data:text/javascript,', context);
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(source) || !url.endsWith('.ts')) return next(url, context);
    return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), {mode: 'transform'})};
  },
});

// This test file runs in its own process. Start without a login, before conf can cache a success.
const home = mkdtempSync(join(tmpdir(), 'barkbot-load-'));
after(() => rmdirSync(home));
process.env.HOME = home;
assert.ok(homedir() === home, 'the test requires an isolated home');
delete process.env.BARKPARK_URL;
delete process.env.BARKPARK_TOKEN;
const fixture = {
  BARKPARK_URL: 'https://chat-load.invalid',
  BARKPARK_TOKEN: 'fixture',
  BARKPARK_WORKSPACE: 'default',
  BARKPARK_PROJECT: 'default',
  BARKPARK_DATASET: 'production',
  BARKBOT_HOST_NAME: 'Test Host',
};

const {loadChat} = await import('../app/src/chat/api.ts');
const host = {id: 'test-host', name: 'Test Host', online: true, enrolled: true, revoked: false};
const refused = (status) => Response.json({error: {code: 'refused', message: 'internal upstream details'}}, {status});

function barkpark(t, hosts, sessions = () => Response.json({sessions: []})) {
  Object.assign(process.env, fixture);
  t.mock.method(globalThis, 'fetch', async (href, options) => {
    const url = new URL(href);
    assert.ok(url.origin === fixture.BARKPARK_URL, 'only the test service may be called');
    assert.equal(options.method, 'GET');
    if (url.pathname.endsWith('/chat-hosts')) return hosts();
    if (url.pathname === '/v1/chat/sessions') return sessions();
    assert.ok(/\/prefs\/production\/barkbot\./.test(url.pathname), 'expected a preference read');
    return refused(404);
  });
}

test('missing setup makes no request on load or retry, and checking again after setup works', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const unexpected = t.mock.method(globalThis, 'fetch', async () => refused(503));
  const first = await loadChat({data: null});
  const again = await loadChat({data: null});
  assert.equal(unexpected.mock.callCount(), 0);
  unexpected.mock.restore();

  let hostReads = 0;
  barkpark(t, () => {
    hostReads++;
    return Response.json({hosts: []});
  });
  const loaded = await loadChat({data: null});
  const missing = {loadFailure: 'not-set-up'};
  assert.ok(isDeepStrictEqual([first, again], [missing, missing]), 'both loads must return only the missing setup reason');
  assert.equal(hostReads, 1);
  assert.ok(loaded.host === null && loaded.botId === 'no-computer', 'setup should lead to enrollment');
});

for (const [status, expected] of [[401, 'unauthorized'], [403, 'forbidden'], [404, 'not-found'], [400, 'rejected'], [408, 'unavailable'], [429, 'unavailable'], [502, 'unavailable'], [503, 'unavailable']]) {
  test(`loading the bot list classifies HTTP ${status} without exposing upstream details`, async (t) => {
    barkpark(t, () => refused(status));
    assert.deepEqual(await loadChat({data: null}), {loadFailure: expected});
  });
}

test('a network failure can be retried, and a successful empty list can be shown', async (t) => {
  let offline = true;
  barkpark(t, () => {
    if (offline) throw new TypeError('fetch failed');
    return Response.json({hosts: []});
  }, () => refused(503));
  assert.deepEqual(await loadChat({data: null}), {loadFailure: 'unavailable'});
  offline = false;
  const data = await loadChat({data: null});
  assert.equal(data.host, null);
  assert.equal(data.botId, 'no-computer');
  assert.ok(data.wants === fixture.BARKBOT_HOST_NAME, 'enrollment should name the test computer');
});

test('a refused session list is classified when a computer is enrolled', async (t) => {
  barkpark(t, () => Response.json({hosts: [host]}), () => refused(403));
  assert.deepEqual(await loadChat({data: null}), {loadFailure: 'forbidden'});
});
