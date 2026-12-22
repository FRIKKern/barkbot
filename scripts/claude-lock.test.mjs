// The bot's computer answers with Claude Opus 5.6 or not at all: scripts/locked/claude, run whole, with a stand-in
// claude that says what each case says. No model runs, and no file made here needs to be executable.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { path } from './lib/data.mjs';

const LOCK = path('scripts', 'locked', 'claude');
const OPUS = 'claude-opus-5-6', PYTHON = '/usr/bin/python3';
// As the host starts it (Barkpark internal/chathost).
const HOST = ['--print', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', '--permission-prompt-tool', 'stdio', '--permission-mode', 'plan'];
const NEW = ['--session-id', '00000000-0000-4000-8000-000000000001'], OLD = ['--resume', '00000000-0000-4000-8000-000000000001'];
const TEXT = 'words of the answer';

const init = (model) => ({ type: 'system', subtype: 'init', model });
const start = (model) => ({ type: 'stream_event', event: { type: 'message_start', message: { model } } });
const delta = { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: TEXT } } };
const whole = (model) => ({ type: 'assistant', message: { model, content: [{ type: 'text', text: TEXT }] } });
const result = (...models) => ({ type: 'result', subtype: 'success', is_error: false, result: TEXT, modelUsage: Object.fromEntries(models.map((m) => [m, {}])) });
const answer = (model) => [init(OPUS), start(model), delta, whole(model), result(model)];

function setup(t, change = (src) => src) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'barkbot-lock-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), folder = join(home, 'BarkBot', 'home');
  mkdirSync(folder, { recursive: true });
  // The stand-in claude writes down its arguments and what it is sent, and says the case's lines; the stand-in wall writes down its rules.
  writeFileSync(join(root, 'claude.mjs'), `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(join(root, 'started'))}, JSON.stringify(process.argv.slice(2)));
for (const line of JSON.parse(readFileSync(${JSON.stringify(join(root, 'case'))}, 'utf8'))) process.stdout.write((typeof line === 'string' ? line : JSON.stringify(line)) + '\\n');
process.stdin.on('data', (d) => appendFileSync(${JSON.stringify(join(root, 'sent'))}, d));`);
  writeFileSync(join(root, 'wall.py'), `import os, sys
open(${JSON.stringify(join(root, 'rules'))}, "w").write(sys.argv[2])
os.execv(sys.argv[3], sys.argv[3:])`);
  let src = readFileSync(LOCK, 'utf8');
  const put = (line, value) => { assert.equal(src.split(line).length, 2, `${line} is there once`); src = src.replace(line, value); };
  put('REAL = [f"{HOME}/.local/bin/claude"]', `REAL = ${JSON.stringify([process.execPath, join(root, 'claude.mjs')])}`);
  put('WALL = ["/usr/bin/sandbox-exec"]', `WALL = ${JSON.stringify([PYTHON, join(root, 'wall.py')])}`);
  writeFileSync(join(root, 'locked.py'), change(src));
  return {
    root, folder,
    run(lines, args = [...HOST, ...NEW], { cwd = folder, input = [{ type: 'user', message: { role: 'user', content: 'hi' } }] } = {}) {
      for (const f of ['started', 'sent', 'rules']) rmSync(join(root, f), { force: true });
      writeFileSync(join(root, 'case'), JSON.stringify(lines));
      const r = spawnSync(PYTHON, ['-I', join(root, 'locked.py'), ...args], { cwd, encoding: 'utf8', timeout: 20000, input: input.map((l) => JSON.stringify(l) + '\n').join(''), env: { HOME: home, PATH: '/usr/bin:/bin', ANTHROPIC_MODEL: 'claude-fable-5-2' } });
      assert.ifError(r.error);
      const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : null);
      return { status: r.status, out: r.stdout, lines: r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)), err: r.stderr, started: JSON.parse(read('started')), sent: read('sent') ?? '', rules: read('rules') };
    },
  };
}

function withheld(r, name) {
  assert.ok(!r.out.includes(TEXT), `${name}: the answer's words got out`);
  assert.equal(r.status, 1, name);
  const last = r.lines.at(-1);
  assert.equal(last.type, 'result', name);
  assert.equal(last.is_error, true, name);
  assert.match(last.result, /^BarkBot stopped this answer: only Claude Opus 5\.6 may answer here, and .+\.$/, name);
}

const OTHERS = {
  'Fable answers': answer('claude-fable-5-2'),
  'Fable from the start': [init('claude-fable-5-2'), start('claude-fable-5-2'), delta],
  'another model answers': answer('claude-sonnet-5-6'),
  'an older Opus answers': answer('claude-opus-5-5'),
  'a longer number is another model': answer(`${OPUS}0`),
  'the answer names no model': answer(undefined),
  'the start names no model': [init(undefined), start(OPUS), delta],
  'no start': [start(OPUS), delta],
  'words before any model': [init(OPUS), delta],
  'Fable in the second message': [init(OPUS), start(OPUS), start('claude-fable-5-2'), delta],
  'a whole message from Fable': [init(OPUS), whole('claude-fable-5-2')],
  'a line that is not JSON': [init(OPUS), 'not json', start(OPUS), delta],
};

test('never Fable: an answer is held back unless Claude Opus 5.6 is named as its writer', async (t) => {
  const lock = setup(t);
  for (const args of [NEW, OLD]) {
    const ok = lock.run(answer(OPUS), [...HOST, ...args]);
    assert.equal(ok.status, 0, ok.err);
    assert.deepEqual(ok.lines, JSON.parse(JSON.stringify(answer(OPUS))), 'an answer from Claude Opus 5.6 comes through whole');
    for (const [name, lines] of Object.entries(OTHERS)) withheld(lock.run(lines, [...HOST, ...args]), `${name} (${args[0]})`);
  }
});

test('without the check the same answers do get out, so the test above is what holds it', (t) => {
  const open = setup(t, (src) => {
    assert.equal(src.split('        if wrong:\n').length, 2);
    return src.replace('        if wrong:\n', '        if False:\n');
  });
  for (const name of ['Fable answers', 'another model answers', 'the answer names no model']) assert.throws(() => withheld(open.run(OTHERS[name]), name), /words got out/);
});

test('a new conversation whose result counts another model fails; a resumed one counts its earlier turns', (t) => {
  const lock = setup(t);
  const mixed = [init(OPUS), start(OPUS), result(OPUS, 'claude-fable-5-2')];
  withheld(lock.run(mixed), 'new');
  assert.equal(lock.run(mixed, [...HOST, ...OLD]).status, 0);
});

test('claude is always started on Claude Opus 5.6, without tools, settings or a fallback', (t) => {
  const lock = setup(t);
  const only = (args, flag) => { assert.equal(args.filter((a) => a === flag).length, 1, flag); return args[args.indexOf(flag) + 1]; };
  for (const more of [[], ['--model', 'fable'], ['--model', 'opus', '--effort', 'high'], ['--mcp-config', '/x.json', '--strict-mcp-config']]) {
    const { started } = lock.run(answer(OPUS), [...HOST, ...more, ...OLD]);
    assert.equal(only(started, '--model'), OPUS);
    assert.equal(only(started, '--tools'), '');
    assert.equal(only(started, '--setting-sources'), '');
    assert.equal(only(started, '--resume'), OLD[1]);
    only(started, '--strict-mcp-config');
    for (const gone of ['fable', '--fallback-model', '--mcp-config', '--permission-prompt-tool']) assert.ok(!started.includes(gone), gone);
  }
  for (const args of [[...HOST, '--fallback-model', 'sonnet'], [...HOST, '--dangerously-skip-permissions'], ['--print', '--output-format', 'text']]) {
    const r = lock.run(answer(OPUS), args);
    assert.deepEqual([r.status, r.started, r.out], [1, null, ''], args.at(-1));
  }
});

test('the model cannot be changed in a turn; a message and Stop still reach claude', (t) => {
  const ask = (subtype, more = {}) => ({ type: 'control_request', request_id: subtype, request: { subtype, ...more } });
  const r = setup(t).run(answer(OPUS), undefined, { input: [ask('set_model', { model: 'fable' }), ask('set_permission_mode', { mode: 'bypassPermissions' }), { type: 'user', message: { content: 'hi' } }, ask('interrupt')] });
  assert.deepEqual(r.sent.trim().split('\n').map((l) => JSON.parse(l)).map((l) => l.request?.subtype ?? l.type), ['user', 'interrupt']);
  assert.deepEqual(r.lines.filter((l) => l.type === 'control_response').map((l) => [l.response.request_id, l.response.subtype]), [['set_model', 'error'], ['set_permission_mode', 'error']]);
});

test("a turn runs only in the bot's own folder", (t) => {
  const lock = setup(t);
  const r = lock.run(answer(OPUS), undefined, { cwd: lock.root });
  assert.deepEqual([r.status, r.started], [1, null]);
  assert.equal(r.lines[0].result, 'BarkBot did not answer: its own folder on the computer could not be confirmed.');
  const { rules } = lock.run(answer(OPUS));
  assert.match(rules, /\(deny file-read-data file-write\* process-exec\*\)/);
  assert.ok(rules.includes(`(subpath "${lock.folder}")`) && !rules.includes(`(subpath "${join(lock.root, 'home')}")`));
});

test('npm run host and the LaunchAgent both run the locked claude', () => {
  assert.ok(statSync(LOCK).mode & 0o100, 'scripts/locked/claude is executable');
  const host = readFileSync(path('scripts', 'host.sh'), 'utf8');
  assert.match(host, /^LOCKED="\$ROOT_DIR\/scripts\/locked"\nHOST_PATH="\$LOCKED:\/usr\/bin:\/bin:\/usr\/sbin:\/sbin"$/m);
  assert.match(host, /^ {4}exec env PATH="\$HOST_PATH" BARKPARK_CHAT_HOST_STATUS_LABEL=off "\$BIN" run --state "\$STATE"$/m);
  assert.ok(host.includes('<string>$(xml "$HOST_PATH")</string>') && !host.includes('$(xml "$PATH")'));
});
