import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { path } from './lib/data.mjs';

const CODE = 'A'.repeat(43); // Synthetic, with the shape of a Barkpark enrollment code.
const URL = 'https://guerrilla.barkpark.cloud';
const STATE = JSON.stringify({ server_url: URL, credential: 'test-credential' });
const BIN_PATH = `${dirname(process.execPath)}:/usr/bin:/bin`;
function write(file, data, mode) {
  writeFileSync(file, data, { mode });
  if (mode !== undefined) chmodSync(file, mode);
}
const stub = (file, body) => write(file, `#!/bin/sh\n${body}\n`, 0o755);

// A script that stops before it reads stdin (an enrolled VM, a missing host program)
// closes the pipe while spawnSync may still be writing the input. That EPIPE only says
// the child did not read its input: its status and output are still real, so the error
// is dropped. Every other spawn error stays on the result.
function spawnInput(command, args, options) {
  const result = spawnSync(command, args, options);
  return result.error?.code === 'EPIPE' ? { ...result, error: undefined } : result;
}

function setup(t, vm = false) {
  const root = mkdtempSync(join(tmpdir(), 'barkbot enroll '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const checkout = join(root, "bot's checkout");
  const home = join(root, "owner's home");
  const bin = join(root, 'fake bin');
  const state = join(home, '.config', 'barkbot', 'chat-host.json');
  const vault = join(home, 'BarkBot', 'home');
  const hostBin = vm ? bin : join(checkout, '.cache', 'bin');
  for (const folder of [dirname(state), vault, hostBin, bin, join(checkout, 'scripts')]) {
    mkdirSync(folder, { recursive: true });
  }
  for (const file of ['host.sh', 'host-config.mjs']) {
    copyFileSync(path('scripts', file), join(checkout, 'scripts', file));
  }
  mkdirSync(join(checkout, 'scripts', 'locked'));
  for (const file of ['claude', 'bp']) write(join(checkout, 'scripts', 'locked', file), readFileSync(path('scripts', 'locked', file)), 0o755);
  const host = join(hostBin, 'barkpark-chat-host');
  const seen = join(root, 'seen');
  stub(host, `printf '%s\\n' "$@" > "$SEEN.argv"
cat > "$SEEN.stdin"
[ "\${ENROLL_CODE+x}" != x ] || : > "$SEEN.exported"
${vm ? 'test "$6" = --state && printf "%s\\n" "{}" > "$7" || exit 2' : ''}
exit "\${HOST_EXIT:-0}"`);
  stub(join(bin, 'claude'), ': > "$SEEN.claude"');
  stub(join(bin, 'launchctl'), '[ -n "$AGENT_PID" ] || exit 113; printf "pid = %s\\n" "$AGENT_PID"');
  stub(join(bin, 'ps'), `[ "$PS_FAIL" != yes ] || exit 1
case " $* " in
  *' -p '*) printf '%s\n' "$AGENT_CMD" ;;
  *) printf '%s\n' "$PS_ROWS" ;;
esac`);
  const script = vm ? path('scripts', 'vm', 'barkbot-owner-setup') : join(checkout, 'scripts', 'host.sh');
  const run = (args = [], input = `${CODE}\n`, override = {}) => {
    const result = spawnInput(vm ? 'bash' : 'sh', [script, ...args], {
      cwd: root, input, encoding: 'utf8', timeout: 5000,
      env: { HOME: home, BARKPARK_SRC: join(root, 'no Barkpark source'), SEEN: seen, PATH: `${bin}:${BIN_PATH}`, ...override },
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.ok(!result.stdout.includes(CODE) && !result.stderr.includes(CODE), 'printed the enrollment code');
    return result;
  };
  return { run, root, state, vault, host, seen };
}

function enrolled(fixture, code = CODE) {
  const { state, vault, seen } = fixture;
  const argv = readFileSync(`${seen}.argv`, 'utf8').trimEnd().split('\n');
  assert.ok(!argv.join('\n').includes(code), 'put the code in argv');
  assert.deepEqual(argv, ['enroll', '--url', URL, '--root', vault, '--state', state]);
  assert.ok(readFileSync(`${seen}.stdin`, 'utf8') === `${code}\n`, 'did not pass the code on stdin');
  assert.ok(!existsSync(`${seen}.exported`), 'exported the enrollment code');
}

function stopped(fixture, result, message, { status = 1, prompted = false } = {}) {
  assert.equal(result.status, status);
  assert.match(result.stderr + result.stdout, message);
  assert.equal(/One-time enrollment (token|code)/.test(result.stdout), prompted);
  assert.ok(!existsSync(`${fixture.seen}.argv`), 'started the host program');
}

test('a script that exits without reading a large input keeps its status and output', () => {
  // 1 MiB is past any pipe buffer, so the write is still pending when the child exits.
  const options = { input: 'x'.repeat(1 << 20), encoding: 'utf8', timeout: 5000 };
  const result = spawnInput('sh', ['-c', 'printf out; printf err >&2; exit 3'], options);
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.deepEqual([result.status, result.stdout, result.stderr], [3, 'out', 'err']);
  assert.equal(spawnInput(join(tmpdir(), 'barkbot no such program'), [], options).error?.code, 'ENOENT');
});

for (const [name, input] of [
  ['a line', `${CODE}\n`], ['no trailing newline', CODE], ['a padded CRLF paste', ` \t${CODE}\t \r\n`],
]) {
  test(`host.sh enroll passes ${name} only on stdin and preserves paths with spaces`, (t) => {
    const f = setup(t);
    assert.equal(f.run(['enroll'], input, { ENROLL_CODE: 'inherited-value' }).status, 0);
    enrolled(f);
  });
}

test('host.sh enroll accepts the cached build from a shallow Barkpark checkout', (t) => {
  const f = setup(t);
  const source = join(f.root, 'barkpark origin');
  mkdirSync(source);
  const git = (cwd, ...args) => execFileSync('git', args, {
    cwd, encoding: 'utf8', env: { PATH: BIN_PATH, HOME: join(f.root, 'unused git home'), GIT_CONFIG_NOSYSTEM: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  git(source, 'init', '-q', '-b', 'main');
  for (const m of ['one', 'two']) git(source, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', m);
  const clone = join(f.root, 'shallow Barkpark');
  git(f.root, 'clone', '-q', '--depth', '1', pathToFileURL(source).href, clone);
  assert.equal(git(clone, 'rev-parse', '--is-shallow-repository'), 'true');
  write(`${f.host}.commit`, `${git(clone, 'rev-parse', '--short=10', 'origin/main')}\n`);
  assert.equal(f.run(['enroll'], undefined, { BARKPARK_SRC: clone }).status, 0);
  enrolled(f);
});

for (const [name, input, message] of [
  ['EOF', '', /no enrollment code/],
  ['a blank line', '\n', /no enrollment code/],
  ['whitespace', ' \t\r\n', /no enrollment code/],
  ['a short code', 'too-short\n', /invalid enrollment code/],
  ['a long code', `${CODE}A\n`, /invalid enrollment code/],
  ['a code with embedded whitespace', `A ${CODE.slice(2)}\n`, /invalid enrollment code/],
  ['non-base64url punctuation', `!${CODE.slice(1)}\n`, /invalid enrollment code/],
]) {
  test(`host.sh enroll refuses ${name} without starting the host`, (t) => {
    const f = setup(t);
    stopped(f, f.run(['enroll'], input, { ENROLL_CODE: CODE }), message, { prompted: true });
  });
}

test('host.sh enroll rejects invalid URLs and unusable host programs before reading a code', (t) => {
  const f = setup(t);
  for (const badURL of ['not a URL', 'http://localhost:3000', 'https://', 'https:///path', 'https://host:70000']) {
    stopped(f, f.run(['enroll'], undefined, { BARKPARK_URL: badURL }), /BARKPARK_URL must be a valid HTTPS URL/);
  }
  rmSync(f.host);
  stopped(f, f.run(['enroll']), /no host program/);
  mkdirSync(f.host);
  stopped(f, f.run(['enroll']), /no host program/);
});

test('host.sh enroll renews only with --again and checks the exact state path with spaces', (t) => {
  const f = setup(t);
  const row = `321 ${process.getuid()} /some other/barkpark-chat-host run --state ${f.state}`;
  write(f.state, STATE, 0o600);
  stopped(f, f.run(['enroll']), /already enrolled.*--again/);
  stopped(f, f.run(['enroll', '--again'], undefined, { PS_ROWS: row }), /a host is running on this enrollment \(pid 321\)/);
  stopped(f, f.run(['enroll', '--again'], undefined, { AGENT_PID: '321', AGENT_CMD: `/some other/barkpark-chat-host run --state ${f.state}` }), /LaunchAgent .* runs on this enrollment/);
  stopped(f, f.run(['enroll', '--again'], undefined, { PS_FAIL: 'yes' }), /could not check for running hosts/);
  assert.equal(f.run(['enroll', '--again'], undefined, { PS_ROWS: `${row}.backup` }).status, 0);
  enrolled(f);
});

test('host.sh ignores processes whose executable only ends with the chat host name', (t) => {
  const f = setup(t);
  const command = `/other/not-barkpark-chat-host run --state ${f.state}`;
  write(f.state, STATE, 0o600);
  assert.equal(f.run(['enroll', '--again'], undefined, {
    AGENT_PID: '321', AGENT_CMD: command, PS_ROWS: `432 ${process.getuid()} ${command}`,
  }).status, 0);
  enrolled(f);
});

test('host.sh keeps the cached program when git archive exits unsuccessfully', (t) => {
  const f = setup(t);
  const bin = join(f.root, 'fake bin');
  const commit = 'deadbeef00';
  write(f.state, STATE, 0o600);
  write(`${f.host}.commit`, 'cafe000000\n');
  // A complete tar stream can arrive before git signals failure. Tar alone will exit 0.
  stub(join(bin, 'git'), `case "$3" in
  rev-parse) echo ${commit} ;;
  archive) tar -cf - -T /dev/null; exit 1 ;;
  *) exit 2 ;;
esac`);
  stub(join(bin, 'go'), `: > "$SEEN.go"; cp "$CACHED_HOST" "$3"`);
  const result = f.run(['run'], '', { CACHED_HOST: f.host });
  assert.equal(result.status, 0);
  assert.match(result.stderr, new RegExp(`could not build .*${commit}.*cafe000000`));
  assert.ok(!existsSync(`${f.seen}.go`), 'started Go after git failed');
  assert.equal(readFileSync(`${f.host}.commit`, 'utf8'), 'cafe000000\n');
});

test('host.sh enroll requires --again to replace broken state and reports host failure as exit 1', (t) => {
  const f = setup(t);
  write(f.state, '{bad json', 0o600);
  stopped(f, f.run(['enroll']), /contains invalid JSON/);
  const result = f.run(['enroll', '--again'], undefined, { HOST_EXIT: '17' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /enrollment failed/);
  assert.equal(readFileSync(f.state, 'utf8'), '{bad json');
  enrolled(f);
});

test('host.sh refuses directories used as enrollment files and rejects extra arguments', (t) => {
  const f = setup(t);
  mkdirSync(f.state);
  stopped(f, f.run(['enroll', '--again']), /must be a regular file/);
  for (const args of [['enroll', ''], ['enroll', '--again', 'extra'], ['install-agent', '--replace', 'extra'], ['help', 'extra']]) {
    stopped(f, f.run(args), /^usage: host.sh/m, { status: 2 });
  }
  stopped(f, f.run([CODE]), /unknown command/, { status: 2 });
});

test('host.sh run preserves the state argument and the host exit status', (t) => {
  const f = setup(t);
  write(f.state, STATE, 0o600);
  assert.equal(f.run(['run'], '', { HOST_EXIT: '17' }).status, 17);
  assert.equal(readFileSync(`${f.seen}.argv`, 'utf8'), `run\n--state\n${f.state}\n`);
});

for (const [name, mode, contents] of [
  ['no state file'], ['an empty state', 0o600, ''], ['malformed JSON', 0o600, '{'],
  ['a missing credential', 0o600, JSON.stringify({ server_url: URL })],
  ['a blank credential', 0o600, JSON.stringify({ server_url: URL, credential: ' ' })],
  ['a numeric credential', 0o600, JSON.stringify({ server_url: URL, credential: 123 })],
  ['an invalid server URL', 0o600, JSON.stringify({ server_url: 'file:///tmp', credential: 'test-credential' })],
  ['an insecure server URL', 0o600, JSON.stringify({ server_url: 'http://localhost', credential: 'test-credential' })],
  ['a public state file', 0o644, STATE],
]) {
  test(`host.sh run refuses ${name} cleanly`, (t) => {
    const f = setup(t);
    if (mode) write(f.state, contents, mode);
    const result = f.run(['run'], '');
    stopped(f, result, /host: .*npm run host:enroll/);
    assert.ok(!result.stderr.includes('test-credential'));
  });
}

test('host.sh run accepts an explicit loopback opt-in from Barkpark state', (t) => {
  const f = setup(t);
  write(f.state, JSON.stringify({ server_url: 'http://[::1]:3000', credential: 'test-credential', allow_insecure_loopback: true }), 0o600);
  assert.equal(f.run(['run'], '').status, 0);
  assert.ok(existsSync(`${f.seen}.argv`));
});

for (const existing of [undefined, '', STATE]) {
  const scenario = existing === undefined ? 'missing state' : existing ? 'existing state' : 'empty state';
  test(`VM owner setup handles ${scenario} without a real host or Claude`, (t) => {
    const f = setup(t, true);
    if (existing !== undefined) write(f.state, existing, 0o600);
    const result = f.run();
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(statSync(f.state).mode & 0o777, 0o600);
    assert.ok(existsSync(`${f.seen}.claude`));
    assert.match(result.stdout, /Now sign Claude in/);
    if (existing) {
      stopped(f, result, /already enrolled/, { status: 0 });
      assert.equal(readFileSync(f.state, 'utf8'), existing);
    } else {
      assert.match(result.stdout, /One-time enrollment code/);
      enrolled(f);
    }
  });
}

test('VM owner setup stops cleanly when the code or host executable is missing', (t) => {
  const f = setup(t, true);
  for (const blank of ['\n', '   \n']) stopped(f, f.run([], blank), /No enrollment code given/, { prompted: true });
  rmSync(f.host);
  stopped(f, f.run(), /barkpark-chat-host is not installed/);
  assert.ok(!existsSync(f.state) && !existsSync(`${f.seen}.claude`));
});
