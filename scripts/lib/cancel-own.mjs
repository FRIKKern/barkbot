// cancel-live.mjs against a stand-in Barkpark and a stand-in ssh: a turn starts after its send and
// no text comes before TEXT_MS. It may interrupt that turn only when the conversation's newest user
// row is its own message, the only one added; another client's message in the gap is not its to stop.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { path } from './data.mjs';

// One run: `other` adds a second user row (not the check's) with the turn. Resolves {code, interrupts}.
async function run(other) {
  const rows = [{ role: 'user', content: 'an earlier message' }];
  let interrupts = 0, events = null;
  const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const server = createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/w/default/v1/chat-hosts') return json(res, 200, { hosts: [{ id: 'h1', name: 'BarkBot Mac', enrolled: true, revoked: false, online: true }] });
    if (url === '/v1/chat/sessions/s1') return json(res, 200, { id: 's1', execution_host_id: 'h1', agent_state: 'idle', messages: rows });
    if (url === '/v1/chat/sessions/s1/events') { events = res; res.writeHead(200, { 'content-type': 'text/event-stream' }); res.flushHeaders(); return; }
    if (url === '/v1/chat/sessions/s1/interrupt' && req.method === 'POST') { interrupts++; return json(res, 200, {}); }
    if (url === '/v1/chat/sessions/s1/messages' && req.method === 'POST') {
      let body = ''; req.on('data', (c) => { body += c; });
      req.on('end', () => {
        rows.push({ role: 'user', content: JSON.parse(body).content });
        if (other) rows.push({ role: 'user', content: 'another client\'s message' });
        events?.write(`event: runtime\ndata: ${JSON.stringify({ kind: 'turn_started' })}\n\n`);
        json(res, 202, { accepted: true });
      });
      return;
    }
    json(res, 404, { error: { code: 'not_found' } });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const bin = mkdtempSync(join(tmpdir(), 'cancel-own-'));
  writeFileSync(join(bin, 'ssh'), '#!/bin/sh\necho 1\n', { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, BARKPARK_URL: `http://127.0.0.1:${server.address().port}`, BARKPARK_TOKEN: 'stand-in', BARKPARK_WORKSPACE: 'default', BARKBOT_CANCEL_TEXT_MS: '1500' };
  delete env.BARKBOT_HOST_NAME; delete env.BARKBOT_LIVE_DIR;
  const kid = spawn(process.execPath, [path('scripts', 'cancel-live.mjs'), '--session', 's1', '--ssh', 'stand-in@127.0.0.1'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; kid.stderr.on('data', (c) => { err += c; });
  const code = await new Promise((ok) => { const t = setTimeout(() => { kid.kill(); ok('killed'); }, 20000); kid.on('exit', (c) => { clearTimeout(t); ok(c); }); });
  server.closeAllConnections(); server.close();
  return { code, interrupts, err: err.trim().slice(0, 300) };
}

export async function cancelOwn({ check }) {
  const mine = await run(false);
  check('cancel-live: on no text in time, it interrupts the turn its own message started (control)', mine.code === 1 && mine.interrupts === 1 && /its turn interrupted/.test(mine.err), mine);
  const theirs = await run(true);
  check('cancel-live: on no text in time, it never interrupts a turn when another user message landed after its own', theirs.code === 1 && theirs.interrupts === 0 && /may not be ours/.test(theirs.err), theirs);
}
