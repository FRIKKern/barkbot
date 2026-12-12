// Only BarkBot's own conversations open (task-26a1a137b955ef3b). The owner's token can open any
// session id, so every door that takes one asks app/src/server/own-session.ts first: a registered-host
// session on one of the caller's own computers, that a bot record names or this server made. Anything
// else is a stranger's: the routes answer 404 with none of its bytes, and the server functions send,
// store and answer nothing. On a failed ownership read, the routes answer 502 with no session bytes.
// Run inside the stand-in's open conversation (behaviour.mjs, after openFiles): `session` is in the
// Main Bot's record, and `noteId` is stored for it.

import { createHash } from 'node:crypto';
import { fleetSnapshotRows } from './fleet-frames.mjs';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function ownSessionDoors({ check, precondition, ev, base, stub, session, hostId, otherHost, note, noteId, rec }) {
  const MATE = '00000000-0000-4000-8000-000000000771'; // a workspace-mate's, on our computer, in no record
  const ELSEWHERE = '00000000-0000-4000-8000-000000000772'; // on a computer that is not ours
  const MANAGED = '00000000-0000-4000-8000-000000000773';
  const KEPT = '00000000-0000-4000-8000-000000000774'; // in a bot record, never opened by this server
  const KEPT_BOT = 'a1b2c3d4-0e1f-4c2b-8c3d-000000000775';
  const on = (id, h) => ({ id, execution_target: 'registered_host', execution_host_id: h, inserted_at: '2026-11-13T10:00:00Z', status: 'active' });
  const SECRET = 'words only its owner may read';
  const plant = (id) => { stub.pictures.set(`${id}/${noteId}`, { data: note.toString('base64'), media_type: 'text/plain' }); stub.rowsBy.set(id, [{ seq: 1, role: 'user', source_markdown: SECRET }]); };
  stub.sessions.push(on(MATE, hostId), on(ELSEWHERE, otherHost), { ...on(MANAGED, null), execution_target: 'managed' }, on(KEPT, hostId));
  [session, MATE, ELSEWHERE, MANAGED, KEPT].forEach(plant);

  // A route as a tab or EventSource reads it: the status and what came back (a stream's first chunk).
  const hit = async (u) => {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 5000);
    try {
      const r = await fetch(`${base}${u}`, { signal: ac.signal, headers: { accept: '*/*' } });
      let text = '';
      if ((r.headers.get('content-type') ?? '').includes('event-stream')) {
        const rd = r.body.getReader();
        for (let i = 0; i < 4 && !text.includes(SECRET); i++) { const { value, done } = await rd.read(); if (done) break; text += Buffer.from(value).toString(); }
        ac.abort();
      } else text = await r.text();
      return { status: r.status, text: text.slice(0, 200) };
    } catch (e) { return { status: 0, text: String(e).slice(0, 200) }; } finally { clearTimeout(t); }
  };
  const file = (id) => hit(`/api/chat/${id}/attachments/${noteId}?name=note.txt`);
  const stream = (id) => hit(`/api/chat/${id}/events`);
  const leaks = (x) => x.text.includes(note.toString()) || x.text.includes(SECRET);
  const refused = (x) => x.status === 404 && !leaks(x);
  const unreadable = (x) => x.status === 502 && !leaks(x);
  // The four server functions, called as the page calls them, with this id.
  const doors = (id) => ev(async (sid) => {
    const m = await import('/src/chat/api.ts'); const out = {};
    const calls = { send: () => m.sendMessage({ data: { id: sid, content: 'to a stranger' } }), upload: () => m.uploadAttachment({ data: { id: sid, data: 'aGk=' } }), approve: () => m.answerApproval({ data: { id: sid, requestId: 'r1', decision: 'allow' } }), choose: () => m.answerQuestion({ data: { id: sid, requestId: 'r1', answers: { q: 'a' } } }) };
    for (const [k, f] of Object.entries(calls)) { try { out[k] = await f(); } catch (e) { out[k] = { threw: String(e?.message ?? e) } } }
    return out;
  }, id);
  const reached = () => ({ to: stub.to.length, sent: stub.sent.length, uploads: stub.uploads.length, answers: stub.answers.length, choices: stub.choices.length });
  // Each refuses by throwing the guard's NOT_OWN (server/own-session.ts requireOwnSessionFn).
  const noneOf = (out) => ['send', 'upload', 'approve', 'choose'].every((k) => /could not be checked/.test(out[k]?.threw ?? ''));

  const own = { file: await file(session), stream: await stream(session) };
  precondition('the open conversation, one of our own: its file and its stream come back (the routes work here)', own.file.status === 200 && own.file.text === note.toString() && own.stream.status === 200 && own.stream.text.includes(SECRET), own);

  // The doors share one read of our computers for up to 5 s: a conversation showing 6 stored
  // pictures asks for all 6 and its stream at once, and Barkpark's computers list is read at most
  // twice, not once per door. Past 5 s the list is read again (below: a revoked computer stops).
  const PICS = Array.from({ length: 6 }, (_, i) => createHash('sha256').update(`picture ${i}`).digest('hex'));
  for (const id of PICS) stub.pictures.set(`${session}/${id}`, { data: note.toString('base64'), media_type: 'text/plain' });
  await pause(5500);
  const h0 = stub.hostReads;
  const pics = await Promise.all([...PICS.map((id) => hit(`/api/chat/${session}/attachments/${id}?name=p.txt`)), stream(session)]);
  const hostReads = stub.hostReads - h0;
  for (const id of PICS) stub.pictures.delete(`${session}/${id}`);
  check('opening a conversation with 6 stored pictures makes at most 2 chat-hosts reads at the stand-in (each picture and the stream come back)', pics.every((x) => x.status === 200) && hostReads >= 1 && hostReads <= 2, { hostReads, statuses: pics.map((x) => x.status) });

  // The first failing test: Barkpark lists every computer of the workspace, and a workspace-mate can
  // make a conversation on ours. It is on our computer, but no bot record names it and this server
  // did not make it.
  const r0 = reached(), o0 = stub.opened.length;
  const mate = { file: await file(MATE), stream: await stream(MATE), doors: await doors(MATE) };
  mate.reached = reached(); mate.opened = stub.opened.slice(o0);
  check("a workspace-mate's conversation on our computer, named by no bot record and not made here: its file and its stream answer 404 with none of its bytes, and the four server functions send, store and answer nothing", refused(mate.file) && refused(mate.stream) && !mate.opened.includes(MATE) && noneOf(mate.doors) && JSON.stringify(mate.reached) === JSON.stringify(r0), { mate, r0 });

  const away = { file: await file(ELSEWHERE), stream: await stream(ELSEWHERE) };
  check('a conversation on a computer that is not ours: its file and its stream answer 404 with none of its bytes', refused(away.file) && refused(away.stream) && !stub.opened.includes(ELSEWHERE), away);
  const managed = { file: await file(MANAGED), stream: await stream(MANAGED) };
  check('a managed conversation (not on a computer): its file and its stream answer 404 with none of its bytes', refused(managed.file) && refused(managed.stream) && !stub.opened.includes(MANAGED), managed);

  // Fail closed: when Barkpark cannot list our computers, even our own conversation is not opened.
  stub.failHosts = true;
  await pause(5500); // past the doors' 5 s read of our computers
  const r1 = reached();
  const blind = { file: await file(session), stream: await stream(session), doors: await doors(session) };
  blind.reached = reached();
  stub.failHosts = false;
  const back = await file(session);
  check('when the computers cannot be read, our own conversation answers 502 with none of its bytes and the four server functions do nothing; once they can, its file comes back (control)', unreadable(blind.file) && unreadable(blind.stream) && noneOf(blind.doors) && JSON.stringify(blind.reached) === JSON.stringify(r1) && back.status === 200 && back.text === note.toString(), { blind, r1, back });

  // A conversation a bot record names, which this server never opened: when its own read fails it is
  // not opened; when it works, it is (the record is what makes it ours).
  const ids = stub.prefs.get('barkbot.bots')?.ids ?? [];
  stub.prefs.set(`barkbot.bot.${KEPT_BOT}`, rec('Kept', hostId, KEPT)); stub.prefs.set('barkbot.bots', { ids: [...ids, KEPT_BOT] });
  stub.failShow.set(KEPT, 500);
  const unread = await file(KEPT);
  stub.failShow.delete(KEPT);
  const read = { file: await file(KEPT), stream: await stream(KEPT) };
  stub.prefs.delete(`barkbot.bot.${KEPT_BOT}`); stub.prefs.set('barkbot.bots', { ids });
  check("a conversation a bot record names: when Barkpark's read of it fails it answers 502 with none of its bytes; when the read works, its file and its stream come back", unreadable(unread) && read.file.status === 200 && read.file.text === note.toString() && read.stream.status === 200 && read.stream.text.includes(SECRET), { unread, read });

  // The control: a conversation this server made whose bot record was not saved (startChat's
  // kept: false, here a bot with no record) still opens: the page keeps it and streams it.
  const made = await ev(async ([h, b]) => { const m = await import('/src/chat/api.ts'); try { return await m.startChat({ data: { hostId: h, botId: b } }); } catch (e) { return { threw: String(e?.message ?? e) }; } }, [hostId, 'a1b2c3d4-0e1f-4c2b-8c3d-000000000776']);
  if (made?.sessionId) plant(made.sessionId);
  const fresh = made?.sessionId ? { file: await file(made.sessionId), stream: await stream(made.sessionId) } : null;
  check('control: a conversation this server made whose bot record was not saved (kept: false) still opens: its file and its stream come back', made?.kept === false && fresh?.file.status === 200 && fresh.file.text === note.toString() && fresh.stream.status === 200 && fresh.stream.text.includes(SECRET), { made, fresh });

  for (const id of [MATE, ELSEWHERE, MANAGED, KEPT, made?.sessionId]) if (id) { stub.pictures.delete(`${id}/${noteId}`); stub.rowsBy.delete(id); }
  stub.rowsBy.delete(session);
  stub.sessions = stub.sessions.filter((x) => ![MATE, ELSEWHERE, MANAGED, KEPT, made?.sessionId].includes(x.id));
}

// The same refusal through the real composer (review round 2 on #320): the page's send is the server
// function, and its NOT_OWN must reach the page as a no. Our computer is revoked between the page's
// load and Enter (its 5 s online poll does not stop a send), and, apart, the computers read answers
// 500 (each once the doors' 5 s read of our computers has gone by). Each time the words stay in the box, no bubble is added, nothing is posted, and the one line
// says why. Then, with the computer back, Enter sends those words (control).
export async function ownSessionComposer({ check, precondition, ev, open, base, until, key, page, wait, stub, hostId }) {
  const WORDS = 'to a computer that is not checked';
  const box = () => ev(() => ({ words: document.querySelector('.prompt')?.innerText.trim() ?? '', bubbles: document.querySelectorAll('.bubble-user').length, line: document.querySelector('.composer-refused, .chat-error')?.textContent ?? null }));
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('.prompt'))), 30000, 'the composer').catch(() => {});
  await wait(500);
  const hosts = stub.hosts;
  precondition('the composer is open on our own conversation, on our computer, with nothing in it', hosts.some((h) => h.id === hostId && !h.revoked) && (await box()).words === '', { hosts, box: await box() });
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: WORDS });
  const tries = [
    ['our computer is revoked', () => { stub.hosts = hosts.map((h) => (h.id === hostId ? { ...h, revoked: true } : h)); }],
    ['the computers read answers 500', () => { stub.failHosts = true; }],
  ];
  for (const [what, set] of tries) {
    const b0 = await box(); const sent0 = stub.sent.length, to0 = stub.to.length, up0 = stub.uploads.length;
    set(); await wait(5500); // past the doors' 5 s read of our computers
    await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
    await until(async () => (await box()).line !== null, 8000, 'the not-sent line').catch(() => {});
    await wait(500);
    const b = await box();
    stub.hosts = hosts; stub.failHosts = false;
    check(`through the composer, when ${what}: Enter keeps the words in the box, adds no bubble, posts nothing, and the one line says it could not be checked`, b.words === WORDS && b.bubbles === b0.bubbles && stub.sent.length === sent0 && stub.to.length === to0 && stub.uploads.length === up0 && /could not be checked/.test(b.line ?? ''), { b0, b, sent: stub.sent.slice(sent0), to: stub.to.slice(to0) });
  }
  const b0 = await box(); const sent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt').focus()); await key('Enter');
  await until(() => stub.sent.length > sent0, 8000, 'the kept words to go').catch(() => {});
  await wait(300);
  const b = await box();
  check('control: with our computer back, Enter sends the kept words and the box empties', stub.sent.length === sent0 + 1 && stub.sent.at(-1).content === WORDS && b.words === '' && b.bubbles === b0.bubbles + 1, { b0, b, sent: stub.sent.slice(sent0) });
}

// The fleet stream takes no id, but Barkpark's carries every session the token can see, each with
// its title (written from the conversation), and title and heartbeat frames too. Ours passes on only
// `snapshot` and `state`, each entry only {session_id, agent_state}, and only for our own sessions.
export async function ownFleet({ check, precondition, base, stub, session, hostId }) {
  const MATE = '00000000-0000-4000-8000-000000000781';
  const TITLE = "a workspace-mate's plan for the merger";
  const OURS = 'the title of our own conversation';
  const mine = stub.sessions.find((x) => x.id === session);
  precondition('our own conversation is in the stand-in fleet', !!mine, { session });
  const t0 = mine.title, f0 = stub.fleet;
  mine.title = OURS; stub.fleet = 'idle';
  stub.sessions.push({ id: MATE, execution_target: 'registered_host', execution_host_id: hostId, inserted_at: '2026-11-13T10:00:00Z', status: 'active', title: TITLE });
  const ODD = 'words that are not a state';
  const hosts0 = stub.hosts; let odd = '', revoked = '', failedOnce = '', stale = '';
  const ac = new AbortController(); let text = '';
  try {
    const r = await fetch(`${base}/api/chat/events`, { signal: ac.signal });
    const rd = r.body.getReader();
    const readUntil = async (done, ms) => {
      const end = Date.now() + ms;
      while (!done() && Date.now() < end) {
        const x = await Promise.race([rd.read(), new Promise((ok) => setTimeout(() => ok({ late: true }), end - Date.now()))]);
        if (x.late || x.done) break;
        text += Buffer.from(x.value).toString();
      }
    };
    await readUntil(() => fleetSnapshotRows(text) !== null, 8000);
    const send = (s) => stub.fleets.forEach((res) => res.write(s));
    send(`id: 9:1\nevent: state\ndata: ${JSON.stringify({ session_id: MATE, agent_state: 'working', ts: null, title: null })}\n\n`);
    send(`event: title\ndata: ${JSON.stringify({ session_id: MATE, title: TITLE })}\n\n`);
    send(`event: heartbeat\ndata: ${JSON.stringify({ session_id: MATE, ts: '2026-11-13T10:00:00Z' })}\n\n`);
    send(`event: title\ndata: ${JSON.stringify({ session_id: session, title: OURS })}\n\n`);
    send(`id: 9:2\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'working', ts: '2026-11-13T10:00:00Z', title: null })}\n\n`);
    await readUntil(() => text.includes('9:2'), 8000);
    // A state that is not one of Barkpark's four words (an object carrying text, an unknown word)
    // never goes out; idle after them does (control).
    const at2 = text.length;
    send(`id: 9:3\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: { text: ODD }, ts: null, title: null })}\n\n`);
    send(`id: 9:4\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: ODD, ts: null, title: null })}\n\n`);
    send(`id: 9:5\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'idle', ts: null, title: null })}\n\n`);
    await readUntil(() => text.includes('9:5'), 8000);
    odd = text.slice(at2);
    // The computers read fails once during a turn (after the 10 s refresh is due): the last good read
    // is kept, so working goes out, and the next frame reads again, so the idle flip goes out too.
    stub.failHosts = true;
    await new Promise((ok) => setTimeout(ok, 10500));
    const atFail = text.length, h0 = stub.hostReads;
    send(`id: 9:7\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'working', ts: null, title: null })}\n\n`);
    for (let i = 0; i < 80 && stub.hostReads === h0; i++) await new Promise((ok) => setTimeout(ok, 100));
    stub.failHosts = false;
    send(`id: 9:8\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'idle', ts: null, title: null })}\n\n`);
    await readUntil(() => /^id: 9:8\n(?:.+\n)*\n/m.test(text.slice(atFail)), 8000);
    failedOnce = text.slice(atFail);
    // Our computer is revoked just after a good read (9:8), and from then on every read fails: the
    // kept read is not used past its bound, so 20 s on, our conversation no longer goes out.
    stub.hosts = hosts0.map((h) => (h.id === hostId ? { ...h, revoked: true } : h));
    stub.failHosts = true;
    await new Promise((ok) => setTimeout(ok, 20500));
    const atStale = text.length;
    send(`id: 9:9\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'working', ts: null, title: null })}\n\n`);
    send(': ping\n\n');
    await readUntil(() => text.slice(atStale).includes(': keepalive'), 8000);
    stale = text.slice(atStale);
    stub.failHosts = false;
    // Our computer is revoked while the stream is open: within 10 s it stops naming our session.
    // A keepalive after the flip shows the flip was read.
    stub.hosts = hosts0.map((h) => (h.id === hostId ? { ...h, revoked: true } : h));
    await new Promise((ok) => setTimeout(ok, 10500));
    const at3 = text.length;
    send(`id: 9:6\nevent: state\ndata: ${JSON.stringify({ session_id: session, agent_state: 'working', ts: null, title: null })}\n\n`);
    send(': ping\n\n');
    await readUntil(() => text.slice(at3).includes(': keepalive'), 8000);
    revoked = text.slice(at3);
  } catch (e) { text += `\n[read failed: ${e}]`; } finally { ac.abort(); stub.hosts = hosts0; stub.failHosts = false; }
  stub.sessions = stub.sessions.filter((x) => x.id !== MATE); mine.title = t0; stub.fleet = f0;
  check("the fleet stream: a state that is not one of Barkpark's four words (an object carrying text, an unknown word) never goes out; idle after them does (control)", !/9:3\nevent/.test(odd) && !/9:4\nevent/.test(odd) && !odd.includes(ODD) && /id: 9:5\nevent: state\ndata: \{"session_id":"[^"]+","agent_state":"idle"\}\n\n/.test(odd), { odd: odd.slice(0, 400) });
  const transitions = [...failedOnce.matchAll(/^event: state\ndata: (.*)\n\n/gm)].map(([, data]) => JSON.parse(data));
  const failedCursor = [...failedOnce.matchAll(/^id: (.*)$/gm)].at(-1)?.[1];
  check('the fleet stream: with the chat-hosts read failing once during a turn, Working then idle reach the page', transitions.length === 2 && transitions.every((row, i) => row.session_id === session && row.agent_state === ['working', 'idle'][i]), { transitions });
  check('the fleet stream: after the failed chat-hosts read, the cursor catches up to the idle flip', failedCursor === '9:8', { failedCursor, failedOnce: failedOnce.slice(0, 400) });
  check('the fleet stream: with every read failing after our computer is revoked, an open stream stops naming our conversation within 20 s (a keepalive after its flip shows the flip was read)', stale.includes(': keepalive') && !/9:9\nevent/.test(stale) && !stale.includes(session), { stale: stale.slice(0, 300) });
  check('the fleet stream: once our computer is revoked, an open stream stops naming our conversation within 10 s (a keepalive after its flip shows the flip was read)', revoked.includes(': keepalive') && !/9:6\nevent/.test(revoked) && !revoked.includes(session), { revoked: revoked.slice(0, 300) });
  const entries = fleetSnapshotRows(text);
  check("the fleet stream: a workspace-mate's conversation on our computer never goes out (no id, no state, no title), and no title or heartbeat frame does", !text.includes(MATE) && !text.includes(TITLE) && !/event: (title|heartbeat)/.test(text), { text: text.slice(0, 600) });
  check('the fleet stream, our own conversation (control): the snapshot has it as only {session_id, agent_state}, and its state flip goes out with its id; its title does not', Array.isArray(entries) && entries.some((x) => x.session_id === session && JSON.stringify(Object.keys(x)) === '["session_id","agent_state"]') && /id: 9:2\nevent: state\ndata: \{"session_id":"[^"]+","agent_state":"working"\}\n\n/.test(text) && !text.includes(OURS), { entries, text: text.slice(0, 600) });
}
