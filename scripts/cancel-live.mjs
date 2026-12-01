// J05 on a registered computer, checked at the plumbing. C1 is open: the app has no Stop (the
// oracle has none), so this does what a Stop would: it asks one conversation for a long reply,
// interrupts it once text streams (POST /v1/chat/sessions/:id/interrupt), and checks that the turn
// ends within END_MS and that the computer's host program has no child left running.
// Owner-run, like turn-live: the owner's bp login and the computer online.
//
//   BARKBOT_HOST_NAME="BarkBot VM" BARKBOT_LIVE_DIR=vm node scripts/cancel-live.mjs \
//     --session <id> --ssh barkbot@<ip> [--ssh-key <file>]
//
// --ssh reads the host program's children on the computer (systemd unit barkbot-host).
// It records counts and times only, never a message's text (O2). Passing writes cancel.json in
// parity/live/ (or parity/live/<BARKBOT_LIVE_DIR>/). Exits 1 if any step fails; then nothing is written.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { path } from './lib/data.mjs';
import { barkparkLive } from './lib/barkpark-live.mjs';

const args = process.argv.slice(2);
const opt = (k) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : null);
// Only the flags in the header above, each with its value: '--session --ssh x' must not take '--ssh' as the id.
{
  const VALUED = ['session', 'ssh', 'ssh-key'];
  const USAGE = 'usage: node scripts/cancel-live.mjs --session <id> --ssh <user@ip> [--ssh-key <file>]';
  const usage = (why) => {
    console.error(`Live cancel: ${why}`);
    console.error(USAGE);
    process.exit(2);
  };
  const seenFlags = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    // -h or --help: the usage line on stdout, exit 0, before any Barkpark or ssh call.
    if (a === '-h' || a === '--help') { console.log(USAGE); process.exit(0); }
    const k = a.startsWith('--') ? a.slice(2) : null;
    if (k === null || !VALUED.includes(k)) usage(`unknown argument ${a}`);
    if (seenFlags.includes(k)) usage(`--${k} given twice`);
    seenFlags.push(k);
    const v = args[++i];
    if (v === undefined || v.startsWith('--')) usage(`--${k} needs a value`);
  }
}
const SESSION = opt('session'), SSH = opt('ssh'), KEY = opt('ssh-key');
const HOST = process.env.BARKBOT_HOST_NAME || 'BarkBot Mac';
const LIVE = process.env.BARKBOT_LIVE_DIR ? ['parity', 'live', process.env.BARKBOT_LIVE_DIR] : ['parity', 'live'];
const MESSAGE = 'Count from 1 to 400, one number per line, each followed by one word that rhymes with it. No tools.';
// BARKBOT_CANCEL_TEXT_MS shortens the wait for words, for the stand-in check (scripts/cancel-live-check.mjs).
const TEXT_MS = Number(process.env.BARKBOT_CANCEL_TEXT_MS) || 90000, END_MS = 2000, SETTLE_MS = 3000;
const stopWith = (why) => { console.error(`Live cancel: failed: ${why}`); process.exit(1); };
if (!SESSION || !SSH) stopWith('needs --session <id> and --ssh <user@ip>');

let bp;
try { bp = barkparkLive(); } catch (e) { stopWith(e.message); }
const call = (p, init) => bp.call(p, init).catch((e) => stopWith(e.message));
// The conversation's stored user rows (role user), oldest first.
const userRows = async () => ((await call(`/v1/chat/sessions/${encodeURIComponent(SESSION)}?since=0`)).messages ?? []).filter((m) => m.role === 'user');
// The host program's children on the computer: claude runs as one while a turn is open.
const children = () => {
  const remote = 'P=$(systemctl show -p MainPID --value barkbot-host); [ "$P" -gt 0 ] || exit 3; ps -o comm= --ppid "$P" | grep -c . || true';
  let out;
  try {
    out = execFileSync('ssh', [...(KEY ? ['-i', KEY] : []), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', SSH, remote], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (e.status === 3) stopWith(`barkbot-host is not running on ${SSH}`);
    const line = String(e.stderr ?? '').split('\n').map((l) => l.trim()).find(Boolean);
    stopWith(`could not read the host program's children over ssh: ${line ?? e.code ?? e.message}`);
  }
  // Anything but a whole number (a login banner, an empty reply) would read as NaN, and every
  // later comparison with NaN is false, so the checks on busy and left would pass unseen.
  const text = out.trim();
  if (!/^\d+$/.test(text)) stopWith(`the host program's child count over ssh was not a whole number: ${JSON.stringify(text.slice(0, 40))}`);
  return Number(text);
};

const hosts = await bp.hosts().catch((e) => stopWith(e.message));
const host = hosts.find((h) => h.name === HOST && h.enrolled && !h.revoked);
if (!host) stopWith(`no enrolled computer named ${HOST}${process.env.BARKBOT_HOST_NAME ? '' : ' (set BARKBOT_HOST_NAME)'}`);
if (!host.online) stopWith(`${HOST} is offline`);
const session = await call(`/v1/chat/sessions/${encodeURIComponent(SESSION)}?since=999999999`);
if (session.execution_host_id !== host.id) stopWith(`that conversation is not on ${HOST}`);
// The interrupt stops the conversation's running turn, whoever started it: refuse to start unless
// nothing is running, and below, unless the turn that runs is the one this check sent.
if (session.agent_state !== 'idle') stopWith(`that conversation is not idle (${session.agent_state ?? 'no agent_state'}): its running turn is not this check's to stop`);
const users0 = (await userRows()).length;
// Ours to stop only if the conversation's newest user row is this check's message, the only one
// added since it began: another client's message sent after the idle check runs a turn that is not ours.
const notOurs = async () => {
  const users = await userRows();
  const newest = users.at(-1);
  return users.length !== users0 + 1 || (newest?.content ?? newest?.source_markdown) !== MESSAGE
    ? `the running turn may not be ours: ${users.length - users0} user message(s) added since the check began, the newest ${newest ? 'not' : 'none'} this check's`
    : null;
};
const idle = children();

// The session's own stream, opened before the send and with no cursor, so only this turn's events arrive.
const ac = new AbortController();
const stream = await fetch(`${bp.url}/v1/chat/sessions/${encodeURIComponent(SESSION)}/events`, { headers: { authorization: `Bearer ${bp.token}`, accept: 'text/event-stream' }, signal: ac.signal })
  .catch((e) => stopWith(`could not open the event stream: ${e.cause?.code ?? e.message}`));
if (!stream.ok) stopWith(`the event stream answered ${stream.status}`);
const seen = []; // [ms, event type]
let textChars = 0, ended = null, onText, onEnd;
const textOnce = new Promise((ok) => { onText = ok; });
const endOnce = new Promise((ok) => { onEnd = ok; });
// When the stream ends or fails (Barkpark closed it), an open wait stops naming that, not the turn.
let closedAt = null, onClosed;
const closedOnce = new Promise((ok) => { onClosed = ok; }).then(() => 'closed');
const kinds = () => [...new Set(seen.map((s) => s[1]))].join(', ') || 'none';
const closedLine = () => `Barkpark closed the event stream after ${(closedAt / 1000).toFixed(1)} s (event kinds: ${kinds()})`;
let t0 = 0;
(async () => {
  const dec = new TextDecoder(); let buf = '';
  try {
    for await (const chunk of stream.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const frame = buf.slice(0, i); buf = buf.slice(i + 2);
        const name = frame.match(/^event: ?(.*)$/m)?.[1] ?? 'message';
        let data = null; try { data = JSON.parse(frame.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n')); } catch {}
        // A registered host's frames are `event: runtime` with {kind, native} (useConversation.ts reads the same).
        const type = name === 'runtime' ? String(data?.kind ?? 'runtime') : name;
        seen.push([Date.now() - t0, type]);
        const delta = data?.native?.params?.delta ?? data?.native?.delta;
        if (/text_delta/.test(type) && typeof delta === 'string') { textChars += delta.length; onText(); }
        if (/turn_completed|turn_failed|turn_interrupted|^error$/.test(type)) { const n = data?.native ?? {}; ended = { type, terminal_state: data?.terminal_state ?? n.terminal_state ?? n.params?.terminal_state ?? null }; onEnd(); }
      }
    }
  } catch {} finally { closedAt = Date.now() - t0; onClosed(); }
})();

t0 = Date.now();
await call(`/v1/chat/sessions/${encodeURIComponent(SESSION)}/messages`, { method: 'POST', body: JSON.stringify({ content: MESSAGE }) });
const timeout = (ms) => new Promise((ok) => setTimeout(() => ok('timeout'), ms));
const textWait = await Promise.race([textOnce, closedOnce, timeout(TEXT_MS)]);
if (textWait === 'closed') stopWith(closedLine());
if (textWait === 'timeout') {
  // A turn that started after the send and whose user rows say ours (notOurs) is this check's own:
  // stop it, or it keeps counting on the computer and the next run finds the conversation busy.
  let stopped = ended ? `the turn already ended (${ended.type}), nothing to interrupt` : 'no turn started, nothing to interrupt';
  if (seen.some((s) => s[1] === 'turn_started') && !ended) {
    const why = await notOurs();
    stopped = why ? `${why}, so not interrupted` : await bp.call(`/v1/chat/sessions/${encodeURIComponent(SESSION)}/interrupt`, { method: 'POST', body: '{}' })
      .then(() => 'its turn interrupted', (e) => `its turn could not be interrupted: ${e.message}`);
  }
  stopWith(`no text within ${TEXT_MS / 1000} s (event kinds: ${kinds()}); ${stopped}`);
}
await new Promise((ok) => setTimeout(ok, 1500)); // let the reply run a little
const busy = children();
// Ours to stop: a turn started since the send and none ended, and the user rows say ours (notOurs).
const starts = seen.filter((x) => x[1] === 'turn_started').length;
if (starts < 1 || ended) stopWith(`the running turn may not be ours: ${starts} turn_started since the send, ${ended ? 'and a turn already ended' : 'none ended'}`);
const notOursWhy = await notOurs();
if (notOursWhy) stopWith(notOursWhy);
const textBefore = textChars, sentAt = Date.now();
await call(`/v1/chat/sessions/${encodeURIComponent(SESSION)}/interrupt`, { method: 'POST', body: '{}' });
const endWait = await Promise.race([endOnce, closedOnce, timeout(END_MS)]);
if (endWait === 'closed') stopWith(closedLine());
if (endWait === 'timeout') stopWith(`the turn did not end within ${END_MS / 1000} s of the interrupt (events after: ${seen.filter((s) => s[0] >= sentAt - t0).map((s) => s[1]).join(', ')})`);
const endMs = Date.now() - sentAt;
await new Promise((ok) => setTimeout(ok, SETTLE_MS));
const textAfterEnd = textChars - textBefore;
const left = children();
ac.abort();
if (busy < 1) stopWith('no child of the host program while the reply ran: the check cannot see claude');
if (ended.terminal_state !== 'interrupted') stopWith(`the turn ended as ${ended.type} ${ended.terminal_state ?? '(no terminal_state)'}, not interrupted`);
if (left > idle) stopWith(`${left - idle} child process(es) of the host program left running after the interrupt`);

mkdirSync(path(...LIVE), { recursive: true });
const commit = (() => { try { return execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], { cwd: path(), encoding: 'utf8' }).trim(); } catch { return null; } })();
writeFileSync(path(...LIVE, 'cancel.json'), JSON.stringify({ ran: new Date().toISOString(), barkbot: commit, host: HOST, message_chars: MESSAGE.length, text_chars_before_interrupt: textBefore, interrupt_to_end_ms: endMs, end: ended, text_chars_after_interrupt: textAfterEnd, host_children: { idle, while_replying: busy, after: left } }, null, 1) + '\n');
console.log(`Live cancel: ok · ${textBefore} characters streamed, then the turn ended ${endMs} ms after the interrupt (${ended.type} ${ended.terminal_state}) · host children ${idle} idle, ${busy} replying, ${left} after`);
process.exit(0);
