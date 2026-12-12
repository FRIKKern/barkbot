import assert from 'node:assert/strict';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import test from 'node:test';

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

Object.assign(process.env, {
  BARKPARK_URL: 'https://chat-load.invalid',
  BARKPARK_TOKEN: 'fixture',
  BARKPARK_WORKSPACE: 'default',
  BARKPARK_PROJECT: 'default',
  BARKPARK_DATASET: 'production',
  BARKBOT_HOST_NAME: 'Test Host',
});

const {loadChat} = await import('../app/src/chat/api.ts');
const host = {id: 'test-host', name: 'Test Host', online: true, enrolled: true, revoked: false};
const refused = (status) => Response.json({error: {code: 'refused', message: 'internal upstream details'}}, {status});

function barkpark(t, hosts, sessions = () => Response.json({sessions: []})) {
  t.mock.method(globalThis, 'fetch', async (href, options) => {
    const url = new URL(href);
    assert.equal(url.origin, 'https://chat-load.invalid');
    assert.equal(options.method, 'GET');
    if (url.pathname.endsWith('/chat-hosts')) return hosts();
    if (url.pathname === '/v1/chat/sessions') return sessions();
    assert.match(url.pathname, /\/prefs\/production\/barkbot\./);
    return refused(404);
  });
}

for (const [status, expected] of [[401, 'unauthorized'], [403, 'forbidden'], [404, 'not-found'], [400, 'rejected'], [408, 'unavailable'], [429, 'unavailable'], [502, 'unavailable']]) {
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
  assert.equal(data.wants, 'Test Host');
});

test('a refused session list is classified when a computer is enrolled', async (t) => {
  barkpark(t, () => Response.json({hosts: [host]}), () => refused(403));
  assert.deepEqual(await loadChat({data: null}), {loadFailure: 'forbidden'});
});
