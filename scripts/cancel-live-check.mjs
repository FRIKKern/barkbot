// cancel-live stops only its own turn, also when no words come (J05): runs scripts/cancel-live.mjs
// against a stand-in Barkpark and a stand-in ssh, where a turn starts after the send and no text
// follows. A second user row that is not the check's message means another client's turn: no
// interrupt may be posted. The control, the check's message alone, must post one. Part of npm run check.
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { path } from './lib/data.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'barkbot-cancel-'));
mkdirSync(join(tmp, 'bin'));
writeFileSync(join(tmp, 'bin', 'ssh'), '#!/bin/sh\necho 0\n'); chmodSync(join(tmp, 'bin', 'ssh'), 0o755);
const fails = [];

// One run: `after` gives the user rows that land with the send (the check's own content is `mine`).
const run = (name, after, wantInterrupts) => new Promise((done) => {
  const rows = [{ role: 'user', content: 'an earlier message' }];
  const streams = [];
  let interrupts = 0;
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (u.pathname === '/w/default/v1/chat-hosts') return json({ hosts: [{ id: 'h1', name: 'BarkBot Mac', enrolled: true, revoked: false, online: true }] });
      if (u.pathname === '/v1/chat/sessions/s1/events') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': open\n\n'); return streams.push(res); }
      if (u.pathname === '/v1/chat/sessions/s1/messages' && req.method === 'POST') {
        rows.push(...after(JSON.parse(body).content));
        json({});
        // A turn starts; no text_delta ever follows.
        return setTimeout(() => streams.forEach((s) => s.write('event: runtime\ndata: {"kind":"turn_started"}\n\n')), 50);
      }
      if (u.pathname === '/v1/chat/sessions/s1/interrupt' && req.method === 'POST') { interrupts++; return json({}); }
      if (u.pathname === '/v1/chat/sessions/s1') return json(u.searchParams.get('since') === '0' ? { messages: rows } : { execution_host_id: 'h1', agent_state: 'idle' });
      res.writeHead(404); res.end();
    });
  });
  server.listen(0, '127.0.0.1', () => {
    const env = { ...process.env, HOME: tmp, PATH: `${join(tmp, 'bin')}:${process.env.PATH}`, BARKPARK_URL: `http://127.0.0.1:${server.address().port}`, BARKPARK_TOKEN: 'stand-in', BARKPARK_WORKSPACE: 'default', BARKBOT_CANCEL_TEXT_MS: '1500' };
    delete env.BARKBOT_HOST_NAME; delete env.BARKBOT_LIVE_DIR;
    const kid = spawn(process.execPath, [path('scripts', 'cancel-live.mjs'), '--session', 's1', '--ssh', 'stand-in@host'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; kid.stderr.on('data', (c) => { err += c; });
    const kill = setTimeout(() => kid.kill(), 20000);
    kid.on('close', (code) => {
      clearTimeout(kill);
      const line = err.trim().split('\n').at(-1) ?? '';
      if (code !== 1) fails.push(`${name}: cancel-live exited ${code}, not 1 (${line})`);
      if (!/no text within/.test(line)) fails.push(`${name}: cancel-live did not stop on the wait for words (${line})`);
      if (interrupts !== wantInterrupts) fails.push(`${name}: ${interrupts} interrupt(s) posted, want ${wantInterrupts} (${line})`);
      server.closeAllConnections(); server.close(); done();
    });
  });
});

try {
  await run('another client\'s message before the check\'s', (mine) => [{ role: 'user', content: 'another client' }, { role: 'user', content: mine }], 0);
  await run('another client\'s message after the check\'s', (mine) => [{ role: 'user', content: mine }, { role: 'user', content: 'another client' }], 0);
  await run('the control: the check\'s message alone', (mine) => [{ role: 'user', content: mine }], 1);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (fails.length) { for (const f of fails) console.error(`cancel-live check: ${f}`); process.exit(1); }
console.log('cancel-live check: ok · no interrupt when another client\'s user row came with the turn, one when the row is the check\'s alone');
