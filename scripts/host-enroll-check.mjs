// The one-time enrollment code reaches barkpark-chat-host on stdin, never in its argv (task-364357bd30fb1571):
// argv is in the process list for anyone on the computer to read. Runs scripts/host.sh enroll (the Mac)
// and scripts/vm/barkbot-owner-setup (the VM) against a stand-in barkpark-chat-host that writes down
// its argv and stdin, in a scratch folder, with a made-up code. Part of npm run check.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { path } from './lib/data.mjs';

const CODE = `code-${Math.random().toString(36).slice(2, 12)}`;
const tmp = mkdtempSync(join(tmpdir(), 'barkbot-enroll-'));
const fails = [];
const stub = (file, body) => { writeFileSync(file, `#!/bin/sh\n${body}\n`); chmodSync(file, 0o755); };
// The stand-in: one argument per line to argv, then stdin as given.
const host = (file, out) => stub(file, `for a in "$@"; do printf '%s\\n' "$a"; done > '${out}.argv'\ncat > '${out}.stdin'\necho "enrolled host stand-in"`);
const seen = (out) => ({ argv: readFileSync(`${out}.argv`, 'utf8'), stdin: readFileSync(`${out}.stdin`, 'utf8') });
const judge = (name, s) => {
  if (s.argv.includes(CODE)) fails.push(`${name}: the code is in barkpark-chat-host's argv`);
  if (/^--token$/m.test(s.argv)) fails.push(`${name}: barkpark-chat-host is given --token`);
  if (s.stdin.trim() !== CODE) fails.push(`${name}: barkpark-chat-host's stdin is not the code`);
  if (!/^enroll$/m.test(s.argv) || !/^--root$/m.test(s.argv)) fails.push(`${name}: barkpark-chat-host was not asked to enroll with a root`);
};
try {
  // The Mac: a copy of host.sh with a host program already built, and no Barkpark checkout to build from.
  // Once with the code as a line, once as pbpaste gives it: no newline at the end.
  for (const [name, input] of [['scripts/host.sh enroll', `${CODE}\n`], ['scripts/host.sh enroll, a code piped with no newline', CODE]]) {
    const mac = join(tmp, `mac-${input.length}`);
    mkdirSync(join(mac, 'scripts'), { recursive: true }); mkdirSync(join(mac, '.cache', 'bin'), { recursive: true }); mkdirSync(join(mac, 'home'));
    copyFileSync(path('scripts', 'host.sh'), join(mac, 'scripts', 'host.sh'));
    host(join(mac, '.cache', 'bin', 'barkpark-chat-host'), join(mac, 'seen'));
    execFileSync('sh', [join(mac, 'scripts', 'host.sh'), 'enroll'], { input, env: { ...process.env, HOME: join(mac, 'home'), BARKPARK_SRC: join(mac, 'no-barkpark') }, stdio: ['pipe', 'pipe', 'pipe'] });
    judge(name, seen(join(mac, 'seen')));
  }
  // A shallow Barkpark clone, built at its origin/main: the stdin reader's commit (9df5f9e192) is
  // not in it, so nothing can say the build predates it, and enroll goes on.
  try {
    const mac = join(tmp, 'mac-shallow'), git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
    mkdirSync(join(mac, 'scripts'), { recursive: true }); mkdirSync(join(mac, '.cache', 'bin'), { recursive: true }); mkdirSync(join(mac, 'home')); mkdirSync(join(mac, 'origin'));
    git(join(mac, 'origin'), 'init', '-q', '-b', 'main'); // not the runner's default branch (master on CI)
    for (const m of ['one', 'two']) git(join(mac, 'origin'), '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', m);
    git(mac, 'clone', '-q', '--depth', '1', `file://${join(mac, 'origin')}`, 'barkpark');
    if (git(join(mac, 'barkpark'), 'rev-parse', '--is-shallow-repository') !== 'true') fails.push('host.sh enroll, shallow clone: the scratch clone is not shallow');
    copyFileSync(path('scripts', 'host.sh'), join(mac, 'scripts', 'host.sh'));
    host(join(mac, '.cache', 'bin', 'barkpark-chat-host'), join(mac, 'seen'));
    writeFileSync(join(mac, '.cache', 'bin', 'barkpark-chat-host.commit'), git(join(mac, 'barkpark'), 'rev-parse', '--short=10', 'origin/main') + '\n');
    try {
      execFileSync('sh', [join(mac, 'scripts', 'host.sh'), 'enroll'], { input: `${CODE}\n`, env: { ...process.env, HOME: join(mac, 'home'), BARKPARK_SRC: join(mac, 'barkpark') }, stdio: ['pipe', 'ignore', 'pipe'] });
      judge('scripts/host.sh enroll, a shallow Barkpark clone', seen(join(mac, 'seen')));
    } catch (e) { fails.push(`scripts/host.sh enroll refuses a build in a shallow Barkpark clone: ${String(e.stderr ?? '').trim().split('\n').at(-1).replaceAll(CODE, '<code>')}`); }
  } catch (e) { fails.push(`host.sh enroll, shallow clone: could not set up the scratch clone: ${e.message.split('\n')[0]}`); }

  // An empty code (a bare Enter): host.sh enroll stops with its no-code line, before the host program runs.
  {
    const mac = join(tmp, 'mac-empty'), name = 'scripts/host.sh enroll, an empty code';
    mkdirSync(join(mac, 'scripts'), { recursive: true }); mkdirSync(join(mac, '.cache', 'bin'), { recursive: true }); mkdirSync(join(mac, 'home'));
    copyFileSync(path('scripts', 'host.sh'), join(mac, 'scripts', 'host.sh'));
    host(join(mac, '.cache', 'bin', 'barkpark-chat-host'), join(mac, 'seen'));
    const r = spawnSync('sh', [join(mac, 'scripts', 'host.sh'), 'enroll'], { input: '\n', encoding: 'utf8', env: { ...process.env, HOME: join(mac, 'home'), BARKPARK_SRC: join(mac, 'no-barkpark') } });
    if (r.status !== 1) fails.push(`${name}: exit ${r.status}, not 1`);
    if (!/no enrollment code given/.test(r.stderr)) fails.push(`${name}: no no-code line on stderr`);
    if (existsSync(join(mac, 'seen.argv')) || existsSync(join(mac, 'seen.stdin'))) fails.push(`${name}: barkpark-chat-host was run`);
    if (!/One-time enrollment token/.test(r.stdout)) fails.push(`${name}: it stopped before the code prompt, so the empty code was never read`);
  }

  // Already enrolled: host.sh enroll stops before the prompt, so the code stays unread and good; --again goes on.
  {
    const mac = join(tmp, 'mac-enrolled'), name = 'scripts/host.sh enroll, already enrolled';
    mkdirSync(join(mac, 'scripts'), { recursive: true }); mkdirSync(join(mac, '.cache', 'bin'), { recursive: true }); mkdirSync(join(mac, 'home', '.config', 'barkbot'), { recursive: true });
    copyFileSync(path('scripts', 'host.sh'), join(mac, 'scripts', 'host.sh'));
    host(join(mac, '.cache', 'bin', 'barkpark-chat-host'), join(mac, 'seen'));
    writeFileSync(join(mac, 'home', '.config', 'barkbot', 'chat-host.json'), '{"enrolled":true}\n');
    const env = { ...process.env, HOME: join(mac, 'home'), BARKPARK_SRC: join(mac, 'no-barkpark') };
    const r = spawnSync('sh', [join(mac, 'scripts', 'host.sh'), 'enroll'], { input: `${CODE}\n`, encoding: 'utf8', env });
    if (r.status !== 1) fails.push(`${name}: exit ${r.status}, not 1`);
    if (!/already enrolled/.test(r.stderr) || !/--again/.test(r.stderr)) fails.push(`${name}: no already-enrolled line naming --again`);
    if (/One-time enrollment token/.test(r.stdout)) fails.push(`${name}: the code was asked for`);
    if (existsSync(join(mac, 'seen.argv'))) fails.push(`${name}: barkpark-chat-host was run`);
    execFileSync('sh', [join(mac, 'scripts', 'host.sh'), 'enroll', '--again'], { input: `${CODE}\n`, env, stdio: ['pipe', 'pipe', 'pipe'] });
    judge(`${name}, --again`, seen(join(mac, 'seen')));
    // A host running on this enrollment (npm run host in a terminal): --again stops before the prompt, naming its pid.
    const state = join(mac, 'home', '.config', 'barkbot', 'chat-host.json');
    mkdirSync(join(mac, 'running'));
    stub(join(mac, 'running', 'barkpark-chat-host'), 'sleep 30\nexit 0'); // not the last command, so no shell execs sleep in its place
    const run = spawn('sh', [join(mac, 'running', 'barkpark-chat-host'), 'run', '--state', state], { stdio: 'ignore' });
    try {
      await new Promise((ok) => setTimeout(ok, 300));
      rmSync(join(mac, 'seen.argv'), { force: true });
      const a = spawnSync('sh', [join(mac, 'scripts', 'host.sh'), 'enroll', '--again'], { input: `${CODE}\n`, encoding: 'utf8', env });
      if (a.status !== 1) fails.push(`${name}, --again with a host running: exit ${a.status}, not 1`);
      if (!a.stderr.includes(`pid ${run.pid}`)) fails.push(`${name}, --again with a host running: its pid ${run.pid} is not named`);
      if (/One-time enrollment token/.test(a.stdout)) fails.push(`${name}, --again with a host running: the code was asked for`);
      if (existsSync(join(mac, 'seen.argv'))) fails.push(`${name}, --again with a host running: barkpark-chat-host enroll was run`);
    } finally { run.kill(); }
  }

  // The VM: the owner's step, with barkpark-chat-host and claude on PATH as stand-ins.
  const vm = join(tmp, 'vm');
  mkdirSync(join(vm, 'bin'), { recursive: true }); mkdirSync(join(vm, 'home', 'BarkBot', 'home'), { recursive: true }); mkdirSync(join(vm, 'home', '.config', 'barkbot'), { recursive: true });
  host(join(vm, 'bin', 'barkpark-chat-host'), join(vm, 'seen'));
  stub(join(vm, 'bin', 'claude'), 'exit 0');
  execFileSync('bash', [path('scripts', 'vm', 'barkbot-owner-setup')], { input: `${CODE}\n`, env: { ...process.env, HOME: join(vm, 'home'), PATH: `${join(vm, 'bin')}:${process.env.PATH}` }, stdio: ['pipe', 'pipe', 'pipe'] });
  judge('scripts/vm/barkbot-owner-setup', seen(join(vm, 'seen')));
  // The VM already enrolled (a non-empty state file): no code is asked for or spent over a working
  // enrollment, barkpark-chat-host never runs and the state file stays as it was.
  {
    const done = join(tmp, 'vm-enrolled'), name = 'scripts/vm/barkbot-owner-setup, already enrolled';
    mkdirSync(join(done, 'bin'), { recursive: true }); mkdirSync(join(done, 'home', 'BarkBot', 'home'), { recursive: true }); mkdirSync(join(done, 'home', '.config', 'barkbot'), { recursive: true });
    host(join(done, 'bin', 'barkpark-chat-host'), join(done, 'seen'));
    stub(join(done, 'bin', 'claude'), `: > '${join(done, 'claude.ran')}'`);
    const state = join(done, 'home', '.config', 'barkbot', 'chat-host.json'), kept = '{"enrolled":true}\n';
    writeFileSync(state, kept);
    const e = spawnSync('bash', [path('scripts', 'vm', 'barkbot-owner-setup')], { input: `${CODE}\n`, encoding: 'utf8', env: { ...process.env, HOME: join(done, 'home'), PATH: `${join(done, 'bin')}:${process.env.PATH}` } });
    if (e.status !== 0) fails.push(`${name}: exit ${e.status}, not 0`);
    if (!/already enrolled/.test(e.stdout)) fails.push(`${name}: no already-enrolled line`);
    if (/One-time enrollment code/.test(e.stdout)) fails.push(`${name}: the code was asked for`);
    if (existsSync(join(done, 'seen.argv')) || existsSync(join(done, 'seen.stdin'))) fails.push(`${name}: barkpark-chat-host was run`);
    if (readFileSync(state, 'utf8') !== kept) fails.push(`${name}: the state file was changed`);
    if (!existsSync(join(done, 'claude.ran')) || !/Now sign Claude in/.test(e.stdout)) fails.push(`${name}: it did not go on to sign Claude in`);
  }
  // An empty (0-byte) state file, as an interrupted enroll leaves it, is not an enrollment: the code is asked for and reaches barkpark-chat-host on stdin.
  {
    const half = join(tmp, 'vm-half'), name = 'scripts/vm/barkbot-owner-setup, an empty state file';
    mkdirSync(join(half, 'bin'), { recursive: true }); mkdirSync(join(half, 'home', 'BarkBot', 'home'), { recursive: true }); mkdirSync(join(half, 'home', '.config', 'barkbot'), { recursive: true });
    host(join(half, 'bin', 'barkpark-chat-host'), join(half, 'seen'));
    stub(join(half, 'bin', 'claude'), 'exit 0');
    writeFileSync(join(half, 'home', '.config', 'barkbot', 'chat-host.json'), '');
    const h = spawnSync('bash', [path('scripts', 'vm', 'barkbot-owner-setup')], { input: `${CODE}\n`, encoding: 'utf8', env: { ...process.env, HOME: join(half, 'home'), PATH: `${join(half, 'bin')}:${process.env.PATH}` } });
    if (!/One-time enrollment code/.test(h.stdout)) fails.push(`${name}: the code was not asked for`);
    if (!existsSync(join(half, 'seen.argv'))) fails.push(`${name}: barkpark-chat-host was not run`);
    else judge(name, seen(join(half, 'seen')));
  }
  // The VM given an empty code (a bare Enter), or one of only spaces (a blank paste, which host.sh's read
  // already trims): it stops with its no-code line, before barkpark-chat-host runs.
  for (const [what, input] of [['an empty code', '\n'], ['a code of only spaces', '   \n']]) {
    const vme = join(tmp, `vm-empty-${input.length}`), name = `scripts/vm/barkbot-owner-setup, ${what}`;
    mkdirSync(join(vme, 'bin'), { recursive: true }); mkdirSync(join(vme, 'home', 'BarkBot', 'home'), { recursive: true }); mkdirSync(join(vme, 'home', '.config', 'barkbot'), { recursive: true });
    host(join(vme, 'bin', 'barkpark-chat-host'), join(vme, 'seen'));
    stub(join(vme, 'bin', 'claude'), 'exit 0');
    const e = spawnSync('bash', [path('scripts', 'vm', 'barkbot-owner-setup')], { input, encoding: 'utf8', env: { ...process.env, HOME: join(vme, 'home'), PATH: `${join(vme, 'bin')}:${process.env.PATH}` } });
    if (e.status !== 1) fails.push(`${name}: exit ${e.status}, not 1`);
    if (!/No enrollment code given/.test(e.stdout)) fails.push(`${name}: no no-code line on stdout`);
    if (existsSync(join(vme, 'seen.argv')) || existsSync(join(vme, 'seen.stdin'))) fails.push(`${name}: barkpark-chat-host was run`);
    if (!/One-time enrollment code/.test(e.stdout)) fails.push(`${name}: it stopped before the code prompt, so the empty code was never read`);
    if (/Now sign Claude in/.test(e.stdout)) fails.push(`${name}: it went on to sign Claude in`);
  }
  // The VM with no barkpark-chat-host on PATH: it stops before asking, so the code stays unread and good.
  const bare = join(tmp, 'vm-bare');
  mkdirSync(join(bare, 'bin'), { recursive: true }); mkdirSync(join(bare, 'home', 'BarkBot', 'home'), { recursive: true }); mkdirSync(join(bare, 'home', '.config', 'barkbot'), { recursive: true });
  stub(join(bare, 'bin', 'claude'), 'exit 0');
  const r = spawnSync('bash', [path('scripts', 'vm', 'barkbot-owner-setup')], { input: `${CODE}\n`, encoding: 'utf8', env: { ...process.env, HOME: join(bare, 'home'), PATH: `${join(bare, 'bin')}:/usr/bin:/bin` } });
  const name = 'scripts/vm/barkbot-owner-setup, no barkpark-chat-host';
  if (r.status !== 1) fails.push(`${name}: exit ${r.status}, not 1`);
  if (!/barkpark-chat-host is not installed/.test(r.stdout)) fails.push(`${name}: no not-installed line`);
  if (/One-time enrollment code/.test(r.stdout)) fails.push(`${name}: the code was asked for, and read`);
  if (existsSync(join(bare, 'home', '.config', 'barkbot', 'chat-host.json'))) fails.push(`${name}: a state file was written`);
  if (/Now sign Claude in/.test(r.stdout)) fails.push(`${name}: it went on to sign Claude in`);
} catch (e) {
  // The script's own last words: host.sh says why on stderr, barkbot-owner-setup on stdout. Never the
  // code, even made up: a script that printed its input would otherwise carry it into the CI log.
  const said = (x) => String(x ?? '').trim().split('\n').at(-1).replaceAll(CODE, '<code>');
  const why = said(e.stderr) || said(e.stdout);
  fails.push(`could not run the enrollment scripts: ${e.message.split('\n')[0]}${why ? ` (${why})` : ''}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (fails.length) { console.error(fails.map((f) => `✗ ${f}`).join('\n')); process.exit(1); }
console.log('host enroll: ok · the code reaches barkpark-chat-host on stdin, not argv · host.sh (a line, no newline, a shallow Barkpark clone, an empty code, already enrolled and --again), barkbot-owner-setup (already enrolled, an empty state file, an empty code, a code of only spaces, and its stop with no barkpark-chat-host)');
