// The bot's computer answers with Claude Opus 5.6 or not at all: scripts/locked/claude, run whole, with a stand-in
// claude that says what each case says. No model runs, and no file made here needs to be executable.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { path } from './lib/data.mjs';

const LOCK = path('scripts', 'locked', 'claude');
const OPUS = 'claude-opus-5-6', PYTHON = '/usr/bin/python3', ID = '00000000-0000-4000-8000-000000000001';
// As the host starts it (Barkpark internal/chathost).
const HOST = ['--print', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', '--permission-prompt-tool', 'stdio', '--permission-mode', 'plan'];
const NEW = ['--session-id', ID], OLD = ['--resume', ID];
const TEXT = 'words of the answer';

// claude's lines, as 2.1.354 sends them (recorded 2026-12-22, words replaced).
const ev = (event, more = {}) => ({ type: 'stream_event', event, session_id: ID, parent_tool_use_id: null, ...more });
const init = (model, more = {}) => ({ type: 'system', subtype: 'init', model, session_id: ID, tools: [], ...more });
const start = (model) => ev({ type: 'message_start', message: { model, role: 'assistant', content: [] } });
const open = (index = 0, type = 'text') => ev({ type: 'content_block_start', index, content_block: { type, text: '' } });
const words = (text = TEXT, index = 0, more = {}) => ev({ type: 'content_block_delta', index, delta: { type: 'text_delta', text } }, more);
const whole = (model, more = {}) => ({ type: 'assistant', message: { model, content: [{ type: 'text', text: TEXT }] }, parent_tool_use_id: null, ...more });
const close = (index = 0) => ev({ type: 'content_block_stop', index });
const end = [ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }), ev({ type: 'message_stop' })];
const result = (...models) => ({ type: 'result', subtype: 'success', is_error: false, result: TEXT, modelUsage: Object.fromEntries(models.map((m) => [m, {}])) });
const notes = [{ type: 'system', subtype: 'status', status: 'requesting' }, { type: 'rate_limit_event', rate_limit_info: {} }];
const spoken = (model) => [start(model), open(), words(), whole(model), close(), ...end];
const answer = (model) => [{ type: 'system', subtype: 'ui_invalidate' }, init(OPUS), ...notes, ...spoken(model), result(model)];

function setup(t, change = (src) => src) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'barkbot-lock-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), folder = join(home, 'BarkBot', 'home'), temp = join(root, 'temp');
  for (const d of [folder, temp]) mkdirSync(d, { recursive: true });
  // The stand-in claude writes down its arguments, its environment and what it is sent, and says the case's lines; the
  // stand-in wall writes down its rules. A line {raw} is said as it is, without a line break.
  writeFileSync(join(root, 'claude.mjs'), `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(join(root, 'started'))}, JSON.stringify({ args: process.argv.slice(2), env: process.env }));
const lines = JSON.parse(readFileSync(${JSON.stringify(join(root, 'case'))}, 'utf8'));
const say = () => { for (const l of lines) process.stdout.write(l.long ? 'x'.repeat(l.long) + '\\n' : l.raw ?? JSON.stringify(l) + '\\n'); };
process.stdin.on('data', (d) => appendFileSync(${JSON.stringify(join(root, 'sent'))}, d)).on('end', say);`);
  writeFileSync(join(root, 'wall.py'), `import os, sys
open(${JSON.stringify(join(root, 'rules'))}, "w").write(sys.argv[2])
os.execv(sys.argv[3], sys.argv[3:])`);
  let src = readFileSync(LOCK, 'utf8');
  const put = (line, value) => { assert.equal(src.split(line).length, 2, `${line} is there once`); src = src.replace(line, () => value); };
  put('HOME = os.path.realpath(pwd.getpwuid(os.getuid()).pw_dir)', `HOME = ${JSON.stringify(home)}`);
  put('REAL = [f"{HOME}/.local/bin/claude"]', `REAL = ${JSON.stringify([process.execPath, join(root, 'claude.mjs')])}`);
  put('WALL = ["/usr/bin/sandbox-exec"]', `WALL = ${JSON.stringify([PYTHON, join(root, 'wall.py')])}`);
  writeFileSync(join(root, 'locked.py'), change(src));
  return {
    root, home, folder, temp,
    run(lines, args = [...HOST, ...NEW], { cwd = folder, env = {}, input = [{ type: 'user', message: { role: 'user', content: 'hi' } }] } = {}) {
      for (const f of ['started', 'sent', 'rules']) rmSync(join(root, f), { force: true });
      writeFileSync(join(root, 'case'), JSON.stringify(lines));
      const r = spawnSync(PYTHON, ['-I', join(root, 'locked.py'), ...args], { cwd, encoding: 'utf8', timeout: 20000, maxBuffer: 1 << 26,
        input: typeof input === 'string' ? input : input.map((l) => JSON.stringify(l) + '\n').join(''),
        env: { HOME: home, PATH: `${root}:/usr/bin:/bin`, TMPDIR: temp, ANTHROPIC_MODEL: 'claude-fable-5-2', ...env } });
      assert.ifError(r.error);
      const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : null);
      return { status: r.status, out: r.stdout, lines: r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)), started: JSON.parse(read('started')), sent: read('sent') ?? '', rules: read('rules') };
    },
  };
}

// Nothing of what was not confirmed gets out, and the last line says why in plain words.
function withheld(r, name, why = /^BarkBot (stopped this answer|did not answer): .+\.$/) {
  assert.ok(!r.out.includes(TEXT), `${name}: the answer's words got out`);
  assert.equal(r.status, 1, name);
  const last = r.lines.at(-1);
  assert.deepEqual([last?.type, last?.is_error, r.lines.filter((l) => l.type === 'result').length], ['result', true, 1], `${name}: ends as failed, once`);
  assert.match(last.result, why, name);
}
const said = (r) => r.lines.filter((l) => l.event?.delta).map((l) => l.event.delta.text).join('');

const ANOTHER = {
  'Fable answers': answer('claude-fable-5-2'),
  'Fable from the start': [init('claude-fable-5-2'), ...spoken(OPUS), result(OPUS)],
  'another model answers': answer('claude-sonnet-5-6'),
  'an older Opus answers': answer('claude-opus-5-5'),
  'the answer names no model': answer(undefined),
  'the answer names an empty model': answer(''),
  'the start names no model': [init(undefined), ...spoken(OPUS), result(OPUS)],
  'Fable in the second message': [init(OPUS), start(OPUS), ...end, ...spoken('claude-fable-5-2'), result(OPUS)],
  'a whole message from Fable': [init(OPUS), whole('claude-fable-5-2'), result(OPUS)],
  'a note that names another model': [init(OPUS), { type: 'system', subtype: 'status', model: 'claude-fable-5-2' }, ...spoken(OPUS), result(OPUS)],
};
// Names that only begin like the right one.
for (const more of ['0', '-fable', '-mini', '- ', '-', '[evil', '[1m]', '-20261201', ' ', '\n', '.1']) ANOTHER[`the name goes on: ${JSON.stringify(more)}`] = answer(OPUS + more);

const UNKNOWN = {
  'words before the start': [...spoken(OPUS), init(OPUS), result(OPUS)],
  'a whole message before the start': [whole(OPUS), init(OPUS), ...spoken(OPUS), result(OPUS)],
  'words before any model': [init(OPUS), open(), words(), result(OPUS)],
  'words after the message ended': [init(OPUS), start(OPUS), open(), ...end, words(), result(OPUS)],
  'a new block after the message ended': [init(OPUS), start(OPUS), ...end, open(), words(), result(OPUS)],
  'words outside a block': [init(OPUS), start(OPUS), words(), result(OPUS)],
  'words in a closed block': [init(OPUS), start(OPUS), open(), close(), words(), result(OPUS)],
  'words from another agent': [init(OPUS), start(OPUS), open(), words(TEXT, 0, { parent_tool_use_id: 'toolu_1' }), result(OPUS)],
  'a whole message from another agent': [init(OPUS), whole(OPUS, { parent_tool_use_id: 'toolu_1' }), result(OPUS)],
  'a line of an unknown kind': [init(OPUS), { type: 'streamlined_text', text: TEXT }, ...spoken(OPUS), result(OPUS)],
  'a line of an unknown kind first': [{ type: 'text', text: TEXT }, ...answer(OPUS)],
  'a line of no kind': [init(OPUS), { text: TEXT }, result(OPUS)],
  'an unknown event': [init(OPUS), start(OPUS), ev({ type: 'text', index: 0, text: TEXT }), result(OPUS)],
  'an unknown kind of words': [init(OPUS), start(OPUS), open(), ev({ type: 'content_block_delta', index: 0, delta: { type: 'other_delta', text: TEXT } }), result(OPUS)],
  'a tool is started': [init(OPUS), start(OPUS), open(0, 'tool_use'), result(OPUS)],
  'leave is asked for a tool': [init(OPUS), start(OPUS), { type: 'control_request', request_id: '1', request: { subtype: 'can_use_tool', tool_name: TEXT } }, result(OPUS)],
  'a result with no answer': [init(OPUS), result(OPUS)],
  'a result before the start': [result(OPUS)],
  'a result in the middle of a message': [init(OPUS), start(OPUS), result(OPUS)],
  'a failed result with words': [init(OPUS), { ...result(OPUS), is_error: true, subtype: 'error_during_execution' }],
  'a result that does not say how it went': [init(OPUS), start(OPUS), ...end, { type: 'result', result: TEXT, modelUsage: { [OPUS]: {} } }],
  'a result that names no model': [init(OPUS), start(OPUS), ...end, result()],
  'another conversation': [init(OPUS, { session_id: ID.replace('1', '2') }), ...spoken(OPUS), result(OPUS)],
  'a line that is not JSON': [init(OPUS), { raw: `${TEXT}\n` }, ...spoken(OPUS), result(OPUS)],
  'a line that is not a message': [init(OPUS), { raw: `"${TEXT}"\n` }, ...spoken(OPUS), result(OPUS)],
  'a line cut at the end': [init(OPUS), start(OPUS), open(), { raw: JSON.stringify(words()) }],
  'a line over 4 MiB': [init(OPUS), { long: 4 * 1024 * 1024 + 1 }, ...spoken(OPUS), result(OPUS)],
  'an end without a result': [init(OPUS), start(OPUS), open()],
};

test('never Fable: words go on only while Claude Opus 5.6 is named as their writer', (t) => {
  const lock = setup(t);
  for (const args of [NEW, OLD]) {
    const ok = lock.run(answer(OPUS), [...HOST, ...args]);
    assert.equal(ok.status, 0);
    assert.equal(said(ok), TEXT, 'an answer from Claude Opus 5.6 comes through');
    assert.deepEqual(ok.lines.map((l) => l.event?.type ?? l.subtype), ['init', 'message_start', 'content_block_start', 'content_block_delta', 'content_block_stop', 'success']);
    assert.equal(ok.lines[0].session_id, ID, 'the host learns the conversation');
    for (const [name, lines] of Object.entries(ANOTHER)) withheld(lock.run(lines, [...HOST, ...args]), `${name} (${args[0]})`, /^BarkBot stopped this answer: only Claude Opus 5\.6 may answer here, and (another|no) model was named\.$/);
  }
});

test('what is not known does not go on, and the turn says so', (t) => {
  const lock = setup(t);
  for (const args of [NEW, OLD]) for (const [name, lines] of Object.entries(UNKNOWN)) {
    withheld(lock.run(lines, [...HOST, ...args]), `${name} (${args[0]})`, name === 'a result that does not say how it went' ? /^The answer was cut off on the bot's computer\.$/ : undefined);
  }
});

test('without the check the same answers do get out, so the tests above are what holds it', (t) => {
  const gone = (line, instead) => setup(t, (src) => { assert.equal(src.split(line).length, 2, line); return src.replace(line, () => instead); });
  const unchecked = gone('        if model != MODEL:', '        if False:');
  for (const name of ['Fable answers', 'another model answers', 'the answer names no model', 'the name goes on: "-fable"']) assert.throws(() => withheld(unchecked.run(ANOTHER[name]), name), /words got out/);
  assert.throws(() => withheld(gone('        if not self.writing:\n', '        if False:\n').run([init(OPUS), start(OPUS), ...end, open(), words(), result(OPUS)]), 'after the end'), /words got out/);
});

test('lawful turns are not stopped: thinking, two messages, Stop, and a conversation that began on another model', (t) => {
  const lock = setup(t);
  const thinking = [start(OPUS), open(0, 'thinking'), ev({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'hm' } }), ev({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 's' } }), close(0), open(1), words('after', 1), close(1), ...end];
  const r = lock.run([init(OPUS), ...thinking, ...spoken(OPUS), result(OPUS)]);
  assert.deepEqual([r.status, said(r), r.out.includes('"hm"')], [0, 'after' + TEXT, false]);
  const stop = { type: 'control_request', request_id: 'bp-host-1', request: { subtype: 'interrupt' } };
  const s = lock.run([init(OPUS), start(OPUS), open(), words(), { type: 'control_response', response: { subtype: 'success', request_id: 'bp-host-1' } }, whole(OPUS), close(), ...end, { type: 'user', message: { role: 'user', content: [{ type: 'text', text: '[stopped]' }] }, parent_tool_use_id: null }, { ...result(OPUS), subtype: 'error_during_execution', is_error: true }],
    undefined, { input: [{ type: 'user', message: { role: 'user', content: 'hi' } }, stop] });
  assert.equal(said(s), TEXT);
  assert.deepEqual(s.lines.find((l) => l.type === 'control_response').response, { subtype: 'success', request_id: 'bp-host-1' });
  assert.equal(s.lines.at(-1).result, "The answer was cut off on the bot's computer.");
  // A resumed conversation's result also counts its earlier models; a new one's must not.
  const mixed = [init(OPUS), start(OPUS), ...end, result(OPUS, 'claude-fable-5-2')];
  assert.equal(lock.run(mixed, [...HOST, ...OLD]).status, 0);
  withheld(lock.run(mixed), 'a new conversation that used another model');
  withheld(lock.run([init(OPUS), start(OPUS), ...end, result('claude-fable-5-2')], [...HOST, ...OLD]), 'a resumed conversation whose result does not count Opus 5.6');
  // A message that is a command gets claude's own notice, never an answer.
  withheld(lock.run([init(OPUS), whole('<synthetic>'), result()]), 'a command', /a message that starts with \/ is a command/);
});

test('claude is started on Claude Opus 5.6, from a list of arguments made here', (t) => {
  const lock = setup(t);
  const made = (session, effort = []) => ['--print', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', ...session, ...effort,
    '--model', OPUS, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--safe-mode', '--disable-slash-commands', '--no-chrome', '--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--append-system-prompt'];
  for (const [more, effort] of [[[]], [['--model', 'fable']], [['--model', 'opus', '--effort', 'high'], ['--effort', 'high']], [['--mcp-config', '/x.json', '--strict-mcp-config']]]) {
    const { started } = lock.run(answer(OPUS), [...HOST, ...more, ...OLD]);
    assert.deepEqual(started.args.slice(0, -1), made(OLD, effort));
  }
  const { env } = lock.run(answer(OPUS)).started;
  assert.equal(env.PATH, '/usr/bin:/bin:/usr/sbin:/sbin');
  assert.equal(env.DISABLE_AUTOUPDATER, '1');
  assert.equal(env.ANTHROPIC_MODEL, undefined);
});

test('an argument that is unknown, given twice or malformed starts nothing', (t) => {
  const lock = setup(t);
  const without = (flag, n) => HOST.filter((_, i) => i < HOST.indexOf(flag) || i >= HOST.indexOf(flag) + n);
  const flags = ['--debug-file', '--mcp-config', '--add-dir', '--fallback-model', '--settings', '--plugin-url', '--model', '--tools'];
  for (const [name, args] of [
    ...flags.map((f) => [`${f}= as a conversation`, [...HOST, '--resume', `${f}=x`]]),
    ...flags.map((f) => [`${f}= as a new conversation`, [...HOST, '--session-id', `${f}=x`]]),
    ...flags.map((f) => [`${f}= as an effort`, [...HOST, ...OLD, '--effort', `${f}=x`]]),
    ...flags.map((f) => [`${f}= alone`, [...HOST, ...OLD, `${f}=x`]]),
    ['an unknown flag', [...HOST, ...OLD, '--dangerously-skip-permissions']], ['a word', [...HOST, ...OLD, 'word']],
    ['no conversation', HOST], ['two conversations', [...HOST, ...NEW, ...OLD]], ['the same twice', [...HOST, ...OLD, ...OLD]],
    ['two models', [...HOST, ...OLD, '--model', 'opus', '--model', 'opus']],
    ['an id with more after it', [...HOST, '--resume', `${ID} x`]], ['an id and a line break', [...HOST, '--resume', `${ID}\n`]], ['a name for an id', [...HOST, '--resume', 'latest']], ['an empty id', [...HOST, '--resume', '']],
    ['an unknown effort', [...HOST, ...OLD, '--effort', 'most']], ['a value missing', [...HOST, '--resume']],
    ['plain text out', [...without('--output-format', 2), '--output-format', 'text', ...OLD]], ['no output format', [...without('--output-format', 2), ...OLD]], ['no input format', [...without('--input-format', 2), ...OLD]],
    ['no partial messages', [...without('--include-partial-messages', 1), ...OLD]],
  ]) {
    const r = lock.run(answer(OPUS), args);
    withheld(r, name, /^BarkBot did not answer: .+\.$/);
    assert.equal(r.started, null, `${name}: claude was not started`);
  }
});

test('only messages and Stop reach claude; the model cannot be changed in a turn', (t) => {
  const lock = setup(t);
  const ask = (subtype, more = {}) => ({ type: 'control_request', request_id: subtype, request: { subtype, ...more } });
  const picture = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aGk=' } };
  const r = lock.run(answer(OPUS), undefined, { input: [ask('set_model', { model: 'fable' }), ask('set_permission_mode', { mode: 'bypassPermissions' }), { type: 'user', extra: 1, message: { role: 'user', content: [{ type: 'text', text: 'hi' }, picture] } }, ask('interrupt', { more: 1 })] });
  assert.deepEqual(r.sent.trim().split('\n').map((l) => JSON.parse(l)), [{ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'hi' }, picture] } }, ask('interrupt')]);
  assert.deepEqual(r.lines.filter((l) => l.type === 'control_response').map((l) => [l.response.request_id, l.response.subtype]), [['set_model', 'error'], ['set_permission_mode', 'error']]);
  for (const input of ['{"type":"user"', '[1]\n', JSON.stringify({ type: 'user', message: { content: [{ type: 'document' }] } }) + '\n']) {
    withheld(lock.run(answer(OPUS), undefined, { input }), input);
  }
});

test("a turn runs only in the bot's own folder, with a private place for temporary files", (t) => {
  const lock = setup(t);
  for (const [name, more, why] of [
    ['outside the folder', { cwd: lock.root }, /its own folder on the computer could not be confirmed/],
    ['no TMPDIR', { env: { TMPDIR: '' } }, /no private place for temporary files/],
    ['a TMPDIR that is a file', { env: { TMPDIR: join(lock.root, 'claude.mjs') } }, /no private place for temporary files/],
    ['a TMPDIR that cannot be written', { env: { TMPDIR: '/dev' } }, /no private place for temporary files/],
  ]) {
    const r = lock.run(answer(OPUS), undefined, more);
    withheld(r, name, why);
    assert.equal(r.started, null, name);
  }
  // A link in its place, to a folder someone else may read.
  symlinkSync(lock.root, join(lock.temp, 'barkbot-talk'));
  withheld(lock.run(answer(OPUS)), 'a link as the temporary folder', /no private place for temporary files/);
  rmSync(join(lock.temp, 'barkbot-talk'));
  const { rules, started } = lock.run(answer(OPUS));
  assert.match(rules, /\(deny file-read-data file-write\* process-exec\*\)/);
  assert.ok(rules.includes(`(subpath "${lock.folder}")`) && !rules.includes(`(subpath "${lock.home}")`));
  assert.equal(started.env.TMPDIR, join(lock.temp, 'barkbot-talk'));
});

test('npm run host and the LaunchAgent both run the locked claude', () => {
  assert.ok(statSync(LOCK).mode & 0o100, 'scripts/locked/claude is executable');
  const host = readFileSync(path('scripts', 'host.sh'), 'utf8');
  assert.match(host, /^LOCKED="\$ROOT_DIR\/scripts\/locked"\nHOST_PATH="\$LOCKED:\/usr\/bin:\/bin:\/usr\/sbin:\/sbin"$/m);
  assert.match(host, /^ {4}exec env PATH="\$HOST_PATH" BARKPARK_CHAT_HOST_STATUS_LABEL=off "\$BIN" run --state "\$STATE"$/m);
  assert.ok(host.includes('<string>$(xml "$HOST_PATH")</string>') && !host.includes('$(xml "$PATH")'));
});
