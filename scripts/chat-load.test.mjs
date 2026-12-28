import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import test, {after} from 'node:test';
import {fileURLToPath} from 'node:url';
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

// Each process has a fresh home. Only the ordinary HTTP cases use environment settings.
const home = mkdtempSync(join(tmpdir(), 'barkbot-load-'));
after(() => rmSync(home, {recursive: true, force: true}));
process.env.HOME = home;
process.env.USERPROFILE = home;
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

function barkpark(t, hosts, sessions = () => Response.json({sessions: []}), origin = fixture.BARKPARK_URL) {
  return t.mock.method(globalThis, 'fetch', async (href, options) => {
    const url = new URL(href);
    assert.ok(url.origin === origin, 'only the test service may be called');
    assert.equal(options.method, 'GET');
    if (url.pathname.endsWith('/chat-hosts')) return hosts();
    if (url.pathname === '/v1/chat/sessions') return sessions();
    assert.ok(/\/prefs\/production\/barkbot\./.test(url.pathname), 'expected a preference read');
    return refused(404);
  });
}

// conf keeps a successful read for the life of the process. Keep the file case separate in either order.
const fromFile = process.env.BARKBOT_FILE_RETRY === '1';
if (!fromFile) Object.assign(process.env, fixture);
const retry = 'missing setup makes no request on load or retry and Check again picks up a new bp login';
test(retry, async (t) => {
  if (!fromFile) {
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=^${retry}$`, fileURLToPath(import.meta.url)], {
      env: {HOME: home, USERPROFILE: home, BARKBOT_FILE_RETRY: '1'}, encoding: 'utf8', timeout: 8000,
    });
    assert.ok(run.status === 0 && run.stdout.includes(`ok 1 - ${retry}`) && /^# pass 1$/m.test(run.stdout),
      'the isolated file retry must run and reach enrollment');
    return;
  }

  t.mock.method(console, 'warn', () => {});
  const server = 'https://from-file.invalid';
  let hostReads = 0;
  const requests = barkpark(t, () => {
    hostReads++;
    return Response.json({hosts: []});
  }, undefined, server);
  const first = await loadChat({data: null});
  const again = await loadChat({data: null});
  assert.equal(requests.mock.callCount(), 0);
  const missing = {loadFailure: 'not-set-up'};
  assert.ok(isDeepStrictEqual([first, again], [missing, missing]), 'both loads must return only the missing setup reason');

  assert.ok(homedir() === home, 'write only inside the isolated home');
  const folder = join(home, '.config', 'barkpark');
  mkdirSync(folder, {recursive: true});
  writeFileSync(join(folder, 'config.json'), JSON.stringify({server, token: 'fixture'}), {flag: 'wx'});
  const loaded = await loadChat({data: null});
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
