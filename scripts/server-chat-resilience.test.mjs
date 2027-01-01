import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setImmediate as settle} from 'node:timers/promises';
import test from 'node:test';
import {replayRoute} from './lib/chat-server-fixture.mjs';

const {bp, bpStream, gone, READ_MS, STALL_MS, StreamOpenTimeout} = await import('../app/src/server/barkpark.ts');
const {HOLD_MS, NO_MESSAGES, WAIT_MS, WRITE_MS, listIds, mainBotId, oneAtATime, sessionOf, setBotField, write} = await import('../app/src/server/bots.ts');
const {cut, ourFleet} = await import('../app/src/server/fleet.ts');
const {madeHere, ownHosts, ourSessions, requireOwnSessionFn, requireOwnSessionRoute} = await import('../app/src/server/own-session.ts');
const {loadTrace, replaySend, replayStream} = await import('../app/src/server/replay.ts');
const {Route: {server: {handlers: fleetHandlers}}} = await import('../app/src/routes/api/chat.events.ts');
const {Route: {server: {handlers: sessionHandlers}}} = await import('../app/src/routes/api/chat.$id.events.ts');
const {Route: {server: {handlers: attachmentHandlers}}} = await import('../app/src/routes/api/chat.$id.attachments.$aid.ts');
const {Route: {server: {handlers: replayHandlers}}} = await import(replayRoute);
const {answerApproval, answerQuestion, createBot, loadChat, sendMessage, startChat, uploadAttachment} = await import('../app/src/chat/api.ts');
const {refusalReason, uploadFailure} = await import('../app/src/chat/composer-refusal.ts');
const {CREATE_UNSURE} = await import('../app/src/chat/create-unsure.ts');
const {applySnapshot, applyState, endedFleetTurns, fleetStatus, fleetTurns, readSnapshot, readState, replaySnapshot} = await import('../app/src/chat/fleet-state.ts');
const {NOT_OWN} = await import('../app/src/chat/notOwn.ts');
const {lastMessage} = await import('../app/src/chat/previews.ts');
const {filler, previewFiller, replayScript} = await import('../app/src/chat/turn.ts');

const BOT = '00000000-0000-4000-8000-000000000001';
const SESSION = '00000000-0000-4000-8000-000000000002';
const ARCHIVED = '00000000-0000-4000-8000-000000000003';
const ELSEWHERE = '00000000-0000-4000-8000-000000000004';
const HOST = {id: 'test-host', name: 'Test Host', enrolled: true, revoked: false, online: true};
const START_FAILED = 'This message was not sent: Barkpark did not make its conversation (Bad Gateway). Send it again.';
const UPLOAD_FAILED = 'note.txt could not be stored, so nothing was sent: Bad Gateway';
const recordedAt = '2026-11-15T10:00:00Z';
const session = (id = SESSION, host = HOST.id) => ({id, execution_host_id: host, execution_target: 'registered_host', inserted_at: recordedAt});
const bot = (id = SESSION) => ({id: BOT, name: 'Test Bot', host_id: HOST.id, session_id: id, created_at: recordedAt});
const pref = (key, value) => Response.json({key, dataset: 'production', value});
const refuse = (status, code) => Response.json({error: {code, message: code}}, {status});

function upstream(t, respond) {
  return t.mock.method(globalThis, 'fetch', async (url, init) => {
    const {origin, pathname, searchParams} = new URL(url);
    assert.equal(origin, 'https://barkpark.invalid');
    return respond(pathname, init, searchParams);
  });
}

function deaf(signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) reject(signal.reason);
    else signal?.addEventListener('abort', () => reject(signal.reason), {once: true});
  });
}

function knownSession() {
  return madeHere({...session(), created_by: 'api_token:fixture'});
}

function chatUpstream(t, respond) {
  return upstream(t, (path, init, query) => {
    if (path.endsWith('/chat-hosts')) return Response.json({hosts: [HOST]});
    if (path === '/v1/auth/token') return Response.json({id: 'fixture'});
    return respond(path, init, query);
  });
}

function chatMutationUpstream(t, respond) {
  return chatUpstream(t, (path, init, query) => {
    if (path === `/v1/chat/sessions/${SESSION}` && query.get('since') === NO_MESSAGES) return Response.json(session());
    // Every message first chooses its model (server/model.ts); Barkpark answers with the whole session.
    if (path === `/v1/chat/sessions/${SESSION}` && init.method === 'PATCH') return Response.json({...session(), model_choice: JSON.parse(init.body).model_choice});
    return respond(path, init, query);
  });
}

test('bounded reads honor caller cancellation and keep the read deadline', async (t) => {
  const deadline = new AbortController();
  const caller = new AbortController();
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    assert.equal(ms, READ_MS);
    return deadline.signal;
  });
  let used;
  const fetch = upstream(t, (_, {signal}) => {
    used = signal;
    return deaf(signal);
  });
  const read = bp('/read', {method: 'get', signal: caller.signal});
  const reason = new DOMException('caller canceled', 'TimeoutError');
  caller.abort(reason);
  assert.equal(used.aborted, true);
  await assert.rejects(read, (e) => e === reason);
  await assert.rejects(bp('/read', {signal: caller.signal}), (e) => e === reason);
  assert.equal(fetch.mock.callCount(), 1);

  const second = bp('/read', {signal: new AbortController().signal});
  deadline.abort(new DOMException('deadline', 'TimeoutError'));
  await assert.rejects(second, /did not answer a read within 8 s/);
});

test('fleet stream deadline covers opening headers and leaves an open stream tied to the caller', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  let open = false;
  let upstreamSignal;
  upstream(t, (_, {signal}) => {
    upstreamSignal = signal;
    return open ? new Response('opened') : deaf(signal);
  });
  const caller = new AbortController();
  const pending = bpStream('/events', caller.signal);
  t.mock.timers.tick(READ_MS);
  await assert.rejects(pending, StreamOpenTimeout);
  open = true;
  assert.equal(await (await bpStream('/events', caller.signal)).text(), 'opened');
  t.mock.timers.tick(READ_MS);
  assert.equal(upstreamSignal.aborted, false);
  caller.abort();
  assert.equal(upstreamSignal.aborted, true);
});

test('only a well-formed Barkpark 404 makes a session gone', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let answer = () => Response.json({error: {code: 12, message: ['missing']}}, {status: 404});
  upstream(t, () => answer());
  await assert.rejects(bp('/missing'), (err) => err.code === 'http_404' && !gone(err));
  assert.deepEqual(await sessionOf(bot()), {is: 'unsure'});
  answer = () => refuse(404, 'not_found');
  assert.deepEqual(await sessionOf(bot()), {is: 'none'});
  answer = () => Response.json({id: SESSION, execution_target: 'registered_host'});
  assert.deepEqual(await sessionOf(bot()), {is: 'unsure'});
  answer = () => Response.json(session(SESSION, 'another-host'));
  assert.deepEqual(await sessionOf(bot()), {is: 'foreign'});
  answer = () => Response.json(session());
  assert.equal((await sessionOf(bot())).is, 'open');
});

test('a bodyless HTTP 204 acknowledges a Barkpark write', async (t) => {
  upstream(t, (_, {method}) => {
    assert.equal(method, 'DELETE');
    return new Response(null, {status: 204});
  });
  assert.equal(await bp('/record', {method: 'DELETE'}), null);
});

test('a synchronous queued failure revokes its write and releases the next change', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  let staleWrite;
  let signal;
  const first = oneAtATime(BOT, (write) => {
    staleWrite = write;
    void write((s) => { signal = s; return deaf(s); }).catch(() => {});
    throw new Error('synchronous change failure');
  });
  const next = oneAtATime(BOT, () => Promise.resolve('next'));
  await assert.rejects(first, /synchronous change failure/);
  assert.equal(await next, 'next');
  assert.equal(signal?.aborted ?? true, true);
  await assert.rejects(staleWrite(() => assert.fail('an ended change wrote')), /already ended/);

  let failedWriteSignal;
  await assert.rejects(write((s) => {
    failedWriteSignal = s;
    throw new Error('synchronous save failure');
  }), /synchronous save failure/);
  t.mock.timers.tick(HOLD_MS + WRITE_MS);
  assert.equal(failedWriteSignal.aborted, false);
});

test('a timed-out waiter never runs and cannot let another waiter overtake the holder', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const first = oneAtATime(BOT, () => new Promise(() => {}));
  const waited = oneAtATime(BOT, () => assert.fail('expired waiter ran'));
  await settle();
  t.mock.timers.tick(WAIT_MS);
  await assert.rejects(waited, /still being saved/);

  let ran = false;
  t.mock.timers.tick(HOLD_MS - WAIT_MS - 100);
  const next = oneAtATime(BOT, async () => { ran = true; });
  await settle();
  assert.equal(ran, false);
  assert.equal(await oneAtATime(SESSION, () => Promise.resolve('independent')), 'independent');
  t.mock.timers.tick(100);
  await assert.rejects(first, /took over 40 s/);
  await next;
  assert.equal(ran, true);
});

test('malformed preference acknowledgments cannot remove a bot record', async (t) => {
  const key = `barkbot.bot.${BOT}`;
  let value = null;
  let wrongKey = false;
  const methods = [];
  upstream(t, (path, {method}) => {
    methods.push(method);
    if (method === 'DELETE') return new Response(null, {status: 204});
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {unexpected: []});
    return pref(wrongKey ? 'other-key' : key, value);
  });
  await assert.rejects(listIds(), /was not its preference/);
  await assert.rejects(setBotField(BOT, 'name', 'New name'), /was not its preference/);
  wrongKey = true;
  value = {name: 'New name'};
  await assert.rejects(setBotField(BOT, 'name', 'New name'), /was not its preference/);
  assert.deepEqual(methods, ['GET', 'PATCH', 'PATCH']);
  wrongKey = false;
  assert.equal(await setBotField(BOT, 'name', 'New name'), null);
  assert.deepEqual(methods.slice(-2), ['PATCH', 'DELETE']);
});

test('host and session guards deny malformed enrollments and archived conversations', async (t) => {
  t.mock.method(Date, 'now', () => 10_000);
  upstream(t, (path) => {
    if (path.endsWith('/chat-hosts')) return Response.json({hosts: [null, {...HOST, id: 'unverified', enrolled: 'false'}, HOST]});
    if (path.endsWith(ARCHIVED)) return Response.json({...session(ARCHIVED), archived_at: recordedAt});
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    return pref(`barkbot.bot.${BOT}`, bot(ARCHIVED));
  });
  assert.deepEqual((await ownHosts()).map((host) => host.id), [HOST.id]);
  await assert.rejects(requireOwnSessionFn(ARCHIVED), {message: NOT_OWN});
  await assert.rejects(requireOwnSessionRoute(ARCHIVED), (err) => err instanceof Response && err.status === 404);
});

const ATTACHMENT = 'a'.repeat(64);
const SESSION_DETAIL = `/v1/chat/sessions/${SESSION}`;
const ATTACHMENT_PATH = `${SESSION_DETAIL}/attachments/${ATTACHMENT}`;
const readAttachment = (id = SESSION) => attachmentHandlers.GET({
  request: new Request(`https://barkbot.invalid/api/chat/${id}/attachments/${ATTACHMENT}?name=note.txt`),
  params: {id, aid: ATTACHMENT},
});

test('attachment route distinguishes Barkpark access refusals from a missing file or a temporary failure', async (t) => {
  let refusal;
  chatMutationUpstream(t, (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (path.endsWith(`/barkbot.bot.${BOT}`)) return pref(`barkbot.bot.${BOT}`, bot());
    assert.equal(path, ATTACHMENT_PATH);
    return refusal();
  });
  for (const [status, code] of [[401, 'unauthorized'], [403, 'forbidden']]) {
    refusal = () => refuse(status, code);
    const response = await readAttachment();
    assert.equal(response.status, status);
    assert.equal(await response.text(), 'You don’t have access to this file');
  }
  for (const [status, code, expected] of [[404, 'not_found', 404], [503, 'unavailable', 502]]) {
    refusal = () => refuse(status, code);
    assert.equal((await readAttachment()).status, expected);
  }
  refusal = () => { throw new TypeError('fetch failed'); };
  assert.equal((await readAttachment()).status, 502);
});

// A file whose headers and bytes come when the test says. As the browser's own fetch, an abort ends the body too.
async function slowFile(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const asked = Promise.withResolvers();
  let parts, aborted = false;
  const headers = Promise.withResolvers();
  chatMutationUpstream(t, (path, {signal}) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (path.endsWith(`/barkbot.bot.${BOT}`)) return pref(`barkbot.bot.${BOT}`, bot());
    assert.equal(path, ATTACHMENT_PATH);
    signal?.addEventListener('abort', () => { aborted = true; headers.reject(signal.reason); parts.error(signal.reason); }, {once: true});
    const body = new ReadableStream({start: (c) => { parts = c; }});
    asked.resolve(() => headers.resolve(new Response(body, {headers: {'content-type': 'application/json'}})));
    return headers.promise;
  });
  let ended;
  const answer = readAttachment().then((r) => (ended = r));
  const opened = await asked.promise;
  const rest = async (ms = 0) => { await settle(); await settle(); t.mock.timers.tick(ms); await settle(); await settle(); };
  await rest();
  return {
    rest, answer, opened,
    send: async (text) => { parts.enqueue(new TextEncoder().encode(text)); await rest(); },
    end: async () => { parts.close(); await rest(); },
    get status() { return ended?.status ?? null; },
    get aborted() { return aborted; },
  };
}

test('a file Barkpark never answers for ends as a failure that may pass, after as long as any other read', async (t) => {
  const file = await slowFile(t);
  await file.rest(READ_MS - 1);
  assert.deepEqual([file.status, file.aborted], [null, false], 'control: it is waited for till then');
  await file.rest(1);
  assert.deepEqual([file.status, file.aborted], [502, true]);
});

test('a slow file that still comes is never cut off, and one that has gone silent is given up', async (t) => {
  const bytes = Buffer.from('slow, but every word of it: æøå');
  const whole = JSON.stringify({attachment: {media_type: 'text/plain', data: bytes.toString('base64')}});
  for (const comes of [true, false]) await t.test(comes ? 'comes' : 'goes silent', async (t) => {
    const file = await slowFile(t);
    await file.rest(READ_MS - 1); // late headers, and then a part each time it has been quiet for almost too long
    file.opened();
    await file.rest();
    const parts = whole.match(/[^]{1,12}/g);
    assert.ok(parts.length > 5);
    for (const part of parts.slice(0, -1)) {
      await file.rest(STALL_MS - 1);
      assert.deepEqual([file.status, file.aborted], [null, false]);
      await file.send(part);
    }
    await file.rest(STALL_MS - 1);
    assert.deepEqual([file.status, file.aborted], [null, false]);
    if (!comes) {
      await file.rest(1);
      assert.deepEqual([file.status, file.aborted], [502, true]);
      return;
    }
    await file.send(parts.at(-1));
    await file.end();
    assert.equal(file.status, 200);
    assert.deepEqual(Buffer.from(await (await file.answer).arrayBuffer()), bytes);
    await file.rest(STALL_MS * 2);
    assert.equal(file.aborted, false, 'over, it is not aborted after');
  });
});

test('a PDF with no bytes is a temporary failure and the same card can download it on retry', async (t) => {
  let data = '';
  chatMutationUpstream(t, (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (path.endsWith(`/barkbot.bot.${BOT}`)) return pref(`barkbot.bot.${BOT}`, bot());
    assert.equal(path, ATTACHMENT_PATH);
    return Response.json({attachment: {media_type: 'application/pdf', data}});
  });
  const open = () => attachmentHandlers.GET({
    request: new Request(`https://barkbot.invalid/api/chat/${SESSION}/attachments/${ATTACHMENT}?name=report.pdf`),
    params: {id: SESSION, aid: ATTACHMENT},
  });
  const empty = await open();
  assert.equal(empty.status, 502);
  assert.equal(empty.headers.get('cache-control'), 'no-store');
  assert.equal(empty.headers.get('content-disposition'), null);
  assert.equal(await empty.text(), 'Barkpark could not give this file just now');

  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
  data = pdf.toString('base64');
  const retry = await open();
  assert.equal(retry.status, 200);
  assert.equal(retry.headers.get('content-disposition'), 'attachment; filename="report.pdf"');
  assert.deepEqual(Buffer.from(await retry.arrayBuffer()), pdf);
});

test('attachment route lets the browser keep a file but never a refusal or a failure', async (t) => {
  let answer;
  t.mock.method(console, 'warn', () => {});
  chatMutationUpstream(t, (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (path.endsWith(`/barkbot.bot.${BOT}`)) return pref(`barkbot.bot.${BOT}`, bot());
    if (path.endsWith(ELSEWHERE)) return Response.json(session(ELSEWHERE));
    assert.equal(path, ATTACHMENT_PATH);
    return answer();
  });
  const file = (media_type) => () => Response.json({attachment: {media_type, data: Buffer.from('note').toString('base64')}});
  for (const type of ['text/plain', 'image/png', 'application/pdf']) {
    answer = file(type);
    const kept = await readAttachment();
    assert.equal(kept.status, 200);
    assert.equal(kept.headers.get('cache-control'), 'private, max-age=31536000, immutable');
  }
  const failures = [
    ['401', () => refuse(401, 'unauthorized'), 401],
    ['403', () => refuse(403, 'forbidden'), 403],
    ['404', () => refuse(404, 'not_found'), 404],
    ['503', () => refuse(503, 'unavailable'), 502],
    ['a network failure', () => { throw new TypeError('fetch failed'); }, 502],
    ['a type it will not send', file('text/html'), 415],
  ];
  for (const [what, fail, status] of failures) {
    answer = fail;
    const refused = await readAttachment();
    assert.equal(refused.status, status, what);
    assert.equal(refused.headers.get('cache-control'), 'no-store', what);
  }
  const badId = await attachmentHandlers.GET({
    request: new Request(`https://barkbot.invalid/api/chat/${SESSION}/attachments/nope`),
    params: {id: SESSION, aid: 'nope'},
  });
  assert.equal(badId.status, 400);
  assert.equal(badId.headers.get('cache-control'), 'no-store');
  answer = () => assert.fail('a conversation that is not ours never reads the file');
  await assert.rejects(readAttachment(ELSEWHERE), (err) => err instanceof Response && err.status === 404 && err.headers.get('cache-control') === 'no-store');
});

test('attachment route fails closed on a temporary session read failure and lets the next request recover', async (t) => {
  let readSession;
  let attachmentReads = 0;
  t.mock.method(console, 'warn', () => {});
  chatUpstream(t, (path, _init, query) => {
    if (path === SESSION_DETAIL) {
      assert.equal(query.get('since'), NO_MESSAGES);
      return readSession();
    }
    assert.equal(path, ATTACHMENT_PATH);
    attachmentReads++;
    return Response.json({attachment: {media_type: 'text/plain', data: Buffer.from('note').toString('base64')}});
  });
  await knownSession();

  readSession = () => { throw new TypeError('fetch failed'); };
  await assert.rejects(readAttachment(), (err) => err instanceof Response && err.status === 502);
  readSession = () => refuse(503, 'unavailable');
  await assert.rejects(readAttachment(), (err) => err instanceof Response && err.status === 502);
  readSession = () => refuse(404, 'not_found');
  await assert.rejects(readAttachment(), (err) => err instanceof Response && err.status === 404);
  assert.equal(attachmentReads, 0);

  await knownSession();
  readSession = () => Response.json(session());
  const restored = await readAttachment();
  assert.equal(restored.status, 200);
  assert.equal(await restored.text(), 'note');
  assert.equal(attachmentReads, 1);
});

test('attachment route distinguishes an unread bot record from one that does not name the session', async (t) => {
  const key = `barkbot.bot.${BOT}`;
  let readRecord;
  t.mock.method(console, 'warn', () => {});
  const fetch = chatUpstream(t, (path) => {
    if (path.endsWith(ELSEWHERE)) return Response.json(session(ELSEWHERE));
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    assert.ok(path.endsWith(key));
    return readRecord();
  });
  readRecord = () => { throw new TypeError('fetch failed'); };
  await assert.rejects(readAttachment(ELSEWHERE), (err) => err instanceof Response && err.status === 502);
  readRecord = () => pref(key, bot());
  await assert.rejects(readAttachment(ELSEWHERE), (err) => err instanceof Response && err.status === 404);
  assert.ok(fetch.mock.calls.every(({arguments: [url]}) => !url.includes('/attachments/')));
});

test('fleet checks a record’s session host and honors a revocation during a failed preference refresh', async (t) => {
  let now = 20_000;
  let revoked = false;
  let missing = false;
  const otherBot = '00000000-0000-4000-8000-000000000005';
  t.mock.method(Date, 'now', () => now);
  t.mock.method(console, 'warn', () => {});
  upstream(t, (path) => {
    if (path.endsWith('/chat-hosts')) return Response.json({hosts: [{...HOST, revoked}]});
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT, otherBot]});
    if (path.endsWith(BOT)) return missing ? refuse(503, 'unavailable') : pref(`barkbot.bot.${BOT}`, bot());
    if (path.endsWith(otherBot)) return pref(`barkbot.bot.${otherBot}`, bot(ELSEWHERE));
    return Response.json(path.endsWith(ELSEWHERE) ? session(ELSEWHERE, 'another-host') : session());
  });
  const ours = ourSessions();
  const beforeRevocation = ourSessions();
  assert.equal(await ours(SESSION), true);
  assert.equal(await ours(ELSEWHERE), false);
  assert.equal(await beforeRevocation(SESSION), true);
  now += 10_000;
  missing = true;
  assert.equal(await ours(SESSION), true);
  revoked = true;
  assert.equal(await beforeRevocation(SESSION), false);
});

test('fleet needs fresh hosts for proven sessions and fresh preferences for record claims', async (t) => {
  const created = '00000000-0000-4000-8000-000000000006';
  const claimed = '00000000-0000-4000-8000-000000000007';
  const unreadBot = '00000000-0000-4000-8000-000000000008';
  let now = 40_000;
  let readHosts = true;
  let readPreference = false;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(console, 'warn', () => {});
  upstream(t, (path) => {
    if (path === '/v1/auth/token') return Response.json({id: 'fixture'});
    if (path.endsWith('/chat-hosts')) return readHosts ? Response.json({hosts: [HOST]}) : refuse(503, 'unavailable');
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT, unreadBot]});
    if (path.endsWith(unreadBot)) return readPreference ? pref(`barkbot.bot.${unreadBot}`, null) : refuse(503, 'unavailable');
    if (path.endsWith(BOT)) return pref(`barkbot.bot.${BOT}`, bot(claimed));
    if (path.endsWith(created)) return Response.json(session(created));
    assert.ok(path.endsWith(claimed));
    return Response.json(session(claimed));
  });
  assert.equal(await madeHere({...session(created), created_by: 'api_token:fixture'}), true);
  const ours = ourSessions();
  const update = (id) => `id: 1\nevent: state\ndata: ${JSON.stringify({session_id: id, agent_state: 'working'})}`;
  const sent = (id) => cut(update(id), ours);

  assert.equal(await sent(created), `${update(created)}\n\n`, 'first refresh with an unread preference');
  assert.equal(await sent(claimed), 'id: 1\n\n', 'an unproven claim has no good read yet');
  readPreference = true;
  assert.equal(await sent(claimed), `${update(claimed)}\n\n`, 'successful preference refresh');

  readPreference = false;
  now += 15_000;
  assert.equal(await sent(created), `${update(created)}\n\n`, 'expired preferences with refreshed hosts');
  assert.equal(await sent(claimed), 'id: 1\n\n', 'expired preferences cannot back a claim');

  readHosts = false;
  readPreference = true;
  now += 15_000;
  assert.equal(await sent(created), 'id: 1\n\n', 'expired hosts cannot back a proven session');
  assert.equal(await sent(claimed), 'id: 1\n\n', 'fresh preferences cannot replace expired hosts');
});

const fleetRow = (session_id, agent_state) => ({session_id, agent_state});
const fleetEvent = (kind, data, id) => `${id === undefined ? '' : `id: ${id}\n`}event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`;
const fleetSnapshot = (sessions, id) => fleetEvent('snapshot', {sessions}, id);
const partialSnapshot = (sessions) => fleetEvent('snapshot', {sessions, phase: 'partial'});
const completeSnapshot = (id) => fleetEvent('snapshot', {sessions: [], phase: 'complete'}, id);

function replayableFleet(t, frames, respond, snapshot, ringSize = Infinity) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const cursors = [];
  let source;
  const send = (...blocks) => source.enqueue(encoder.encode(blocks.join('')));
  chatUpstream(t, (path, init, query) => {
    if (path !== '/v1/chat/events') return respond(path, init, query);
    const cursor = init.headers['last-event-id'];
    cursors.push(cursor);
    const body = new ReadableStream({start(controller) {
      source = controller;
      if (cursor && frames.length - Number(cursor) <= ringSize) send(...frames.slice(Number(cursor)));
      else if (snapshot) send(snapshot());
    }});
    return new Response(body, {headers: {'content-type': 'text/event-stream'}});
  });

  let lastEventId;
  let reader;
  const connect = async () => {
    const request = new Request('https://barkbot.invalid/api/chat/events', {headers: lastEventId ? {'last-event-id': lastEventId} : {}});
    const response = await fleetHandlers.GET({request});
    assert.equal(response.status, 200);
    reader = response.body.getReader();
    assert.equal(await read(), 'retry: 1000\n\n');
  };
  const read = async () => {
    const {done, value} = await reader.read();
    if (done) return null;
    const chunk = decoder.decode(value);
    for (const line of chunk.split('\n')) if (line.startsWith('id: ')) lastEventId = line.slice(4);
    return chunk;
  };
  const readThrough = async (id) => {
    let text = '';
    while (lastEventId !== String(id)) {
      const chunk = await read();
      assert.notEqual(chunk, null, `stream ended before cursor ${id}`);
      text += chunk;
    }
    return text;
  };
  return {
    connect, read, readThrough, send, cursors,
    get cursor() { return lastEventId; },
    disconnect: () => reader?.cancel(),
    close: () => source.close(),
  };
}

test('archived conversations lose cached ownership in routes, server functions and the fleet', {timeout: 5000}, async (t) => {
  const opened = '00000000-0000-4000-8000-00000000000d';
  const created = '00000000-0000-4000-8000-00000000000e';
  const onFleet = '00000000-0000-4000-8000-00000000000f';
  const ids = [opened, created, onFleet];
  const archived = new Set();
  let streamOpens = 0;
  let recordReads = 0;
  t.mock.method(Date, 'now', () => 50_000);
  const fleet = replayableFleet(t, [], (path, _init, query) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (path.endsWith(BOT)) {
      recordReads++;
      return pref(`barkbot.bot.${BOT}`, bot(opened));
    }
    if (path === `/v1/chat/sessions/${opened}/events`) {
      streamOpens++;
      return new Response('', {headers: {'content-type': 'text/event-stream'}});
    }
    const id = path.split('/').at(-1);
    assert.ok(ids.includes(id));
    assert.equal(query.get('since'), NO_MESSAGES, 'authorization reads session metadata only');
    return Response.json({...session(id), archived_at: archived.has(id) ? recordedAt : null});
  });
  const open = () => sessionHandlers.GET({
    request: new Request(`https://barkbot.invalid/api/chat/${opened}/events`), params: {id: opened},
  });
  const make = (id) => madeHere({...session(id), created_by: 'api_token:fixture'});
  const active = await open();
  assert.equal(active.status, 200);
  await active.body.cancel();
  assert.equal(await make(created), true);
  assert.equal(await make(onFleet), true);
  await requireOwnSessionFn(created);

  try {
    await fleet.connect();
    const snapshot = fleetSnapshot(ids.map((id) => fleetRow(id, 'idle')), 1);
    fleet.send(snapshot);
    const initial = await fleet.readThrough(1);
    assert.ok(initial.startsWith(partialSnapshot([])));
    for (const id of ids) assert.ok(initial.includes(fleetEvent('state', fleetRow(id, 'idle'))));
    assert.ok(initial.endsWith(completeSnapshot(1)));

    for (const id of ids) archived.add(id);
    await assert.rejects(open(), (err) => err instanceof Response && err.status === 404);
    assert.equal(streamOpens, 1);
    await assert.rejects(lastMessage({data: {id: created}}), {message: NOT_OWN});
    // The fleet has to detect this archive on its own, before a door can evict it.
    fleet.send(fleetEvent('state', fleetRow(onFleet, 'working'), 2));
    assert.equal(await fleet.read(), 'id: 2\n\n');
    fleet.send(fleetSnapshot([fleetRow(onFleet, 'working')], 3));
    assert.equal(await fleet.read(), fleetSnapshot([], 3));

    archived.clear();
    const before = recordReads;
    await requireOwnSessionFn(opened);
    assert.ok(recordReads > before, 'an active session can be proved again from its bot record');
    await assert.rejects(requireOwnSessionFn(created), {message: NOT_OWN});
    await assert.rejects(requireOwnSessionFn(onFleet), {message: NOT_OWN});
  } finally {
    await fleet.disconnect();
  }
});

test('fleet keeps unrelated updates flowing during a stalled proven session detail read', {timeout: 5000}, async (t) => {
  const a = '00000000-0000-4000-8000-000000000014';
  const b = '00000000-0000-4000-8000-000000000015';
  const active = Promise.withResolvers();
  const archived = Promise.withResolvers();
  const started = [Promise.withResolvers(), Promise.withResolvers()];
  let held = null;
  let heldIndex = 0;
  let aReads = 0;
  t.mock.method(Date, 'now', () => 55_000);
  const fleet = replayableFleet(t, [], (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: []});
    if (path.endsWith(b)) return Response.json(session(b));
    assert.ok(path.endsWith(a));
    aReads++;
    if (held) {
      const read = held;
      held = null;
      started[heldIndex++].resolve();
      return read.promise;
    }
    return Response.json(session(a));
  });
  for (const id of [a, b]) assert.ok(await madeHere({...session(id), created_by: 'api_token:fixture'}));
  const ping = ': keepalive\n\n';
  const update = (id, state, cursor) => fleetEvent('state', fleetRow(id, state), cursor);
  const beforeRelease = async (bState, cursor) => {
    const frames = [];
    const ready = (async () => {
      for (let i = 0; i < 2; i++) frames.push(await fleet.read());
      return frames;
    })();
    assert.deepEqual(await Promise.race([ready, settle('blocked by session A')]), [ping, update(b, bState)]);
    assert.equal(fleet.cursor, String(cursor), 'the reconnect cursor stays before the unresolved frame');
  };

  try {
    await fleet.connect();
    fleet.send(fleetSnapshot([], 1));
    assert.equal(await fleet.read(), fleetSnapshot([], 1));

    held = active;
    fleet.send(update(a, 'working', 2));
    await started[0].promise;
    fleet.send(update(a, 'blocked', 3), ping, update(b, 'working', 4));
    await beforeRelease('working', 1);
    active.resolve(Response.json(session(a)));
    assert.equal(await fleet.readThrough(4), update(a, 'working') + update(a, 'blocked', 4), 'session A lands in upstream order');

    held = archived;
    fleet.send(update(a, 'idle', 5));
    await started[1].promise;
    fleet.send(update(a, 'working', 6), ping, update(b, 'idle', 7));
    await beforeRelease('idle', 4);
    archived.resolve(Response.json({...session(a), archived_at: recordedAt}));
    assert.equal(await fleet.readThrough(7), 'id: 7\n\n', 'both archived rows are filtered and the cursor catches up');
    assert.equal(aReads, 3, 'the archive evicts the proof before the next queued check runs');
    await assert.rejects(requireOwnSessionFn(a), {message: NOT_OWN});
  } finally {
    active.resolve(Response.json(session(a)));
    archived.resolve(Response.json({...session(a), archived_at: recordedAt}));
    await fleet.disconnect();
  }
});

test('fleet delivers proven snapshot and state updates and holds the reconnect cursor during a stalled preference refresh', {timeout: 5000}, async (t) => {
  const claimed = '00000000-0000-4000-8000-000000000009';
  const otherBot = '00000000-0000-4000-8000-00000000000a';
  const otherClaim = '00000000-0000-4000-8000-00000000000b';
  const refresh = Promise.withResolvers();
  const details = Promise.withResolvers();
  const frames = [
    fleetSnapshot([fleetRow(SESSION, 'idle')], 1),
    fleetSnapshot([fleetRow(claimed, 'working'), fleetRow(SESSION, 'working')], 2),
    fleetEvent('state', fleetRow(claimed, 'idle'), 3),
    'id: 4\nevent: title\ndata: {}\n\n',
    fleetEvent('state', fleetRow(SESSION, 'blocked'), 5),
    fleetEvent('state', fleetRow(otherClaim, 'working'), 6),
    fleetEvent('state', fleetRow(SESSION, 'idle'), 7),
  ];
  let now = 60_000;
  let stalledReads = 0;
  t.mock.method(Date, 'now', () => now);
  const fleet = replayableFleet(t, frames, (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: now === 60_000 ? [] : [BOT, otherBot]});
    if (path.endsWith(SESSION)) return Response.json(session());
    if (path.endsWith(BOT)) {
      stalledReads++;
      return refresh.promise.then(() => pref(`barkbot.bot.${BOT}`, bot(claimed)));
    }
    if (path.endsWith(otherBot)) return pref(`barkbot.bot.${otherBot}`, {...bot(otherClaim), id: otherBot});
    if (path.endsWith(otherClaim)) return details.promise.then(() => Response.json(session(otherClaim)));
    assert.ok(path.endsWith(claimed));
    return Response.json(session(claimed));
  });
  assert.equal(await knownSession(), true);
  const {read} = fleet;
  const readProven = async () => {
    const frames = [];
    const states = (async () => {
      for (let i = 0; i < proven.length; i++) frames.push(await read());
      return frames;
    })();
    return Promise.race([states, settle(frames)]);
  };
  const proven = [partialSnapshot([]), ...['working', 'blocked', 'idle'].map((state) => fleetEvent('state', fleetRow(SESSION, state)))];

  try {
    await fleet.connect();
    fleet.send(frames[0]);
    assert.equal(await fleet.readThrough(1), partialSnapshot([]) + fleetEvent('state', fleetRow(SESSION, 'idle')) + completeSnapshot(1));
    await settle();

    now += 15_000;
    fleet.send(...frames.slice(1));
    assert.deepEqual(await readProven(), proven);
    assert.equal(fleet.cursor, '1');
    assert.equal(stalledReads, 1);

    await fleet.disconnect();
    await fleet.connect();
    assert.deepEqual(fleet.cursors, [undefined, '1']);
    assert.deepEqual(await readProven(), proven);
    assert.equal(fleet.cursor, '1');
    assert.equal(stalledReads, 1);

    fleet.close();
    refresh.resolve();
    assert.equal(await Promise.race([read(), settle('deferred state missing')]), fleetEvent('state', fleetRow(claimed, 'idle')) + completeSnapshot(5));
    assert.equal(fleet.cursor, '5');

    details.resolve();
    const caughtUp = (async () => [await read(), await read()])();
    assert.deepEqual(await Promise.race([caughtUp, settle('deferred state missing')]), [fleetEvent('state', fleetRow(otherClaim, 'working'), 7), null]);
    assert.equal(fleet.cursor, '7');
  } finally {
    refresh.resolve();
    details.resolve();
    await fleet.disconnect();
  }
});

test('fleet reconnects before a replacement state while its own preference refresh is pending', {timeout: 5000}, async (t) => {
  const claimed = '00000000-0000-4000-8000-00000000000c';
  const details = Promise.withResolvers();
  const refresh = Promise.withResolvers();
  const latest = fleetRow(claimed, 'blocked');
  const proven = fleetEvent('state', fleetRow(SESSION, 'working'));
  const frames = [
    fleetSnapshot([fleetRow(SESSION, 'idle')], 1),
    fleetEvent('state', fleetRow(claimed, 'working'), 2),
    fleetEvent('state', latest, 3),
    fleetEvent('state', fleetRow(SESSION, 'working'), 4),
  ];
  let now = 120_000;
  let preferenceReads = 0;
  let detailReads = 0;
  t.mock.method(Date, 'now', () => now);
  const fleet = replayableFleet(t, frames, (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (path.endsWith(SESSION)) return Response.json(session());
    if (path.endsWith(BOT)) {
      preferenceReads++;
      const record = () => pref(`barkbot.bot.${BOT}`, bot(claimed));
      return preferenceReads === 1 ? record() : refresh.promise.then(record);
    }
    assert.ok(path.endsWith(claimed));
    detailReads++;
    return details.promise.then(() => Response.json(session(claimed)));
  });
  assert.equal(await knownSession(), true);

  try {
    await fleet.connect();
    fleet.send(frames[0]);
    assert.equal(await fleet.readThrough(1), partialSnapshot([]) + fleetEvent('state', fleetRow(SESSION, 'idle')) + completeSnapshot(1));
    await settle();

    now += 9_999;
    fleet.send(frames[1]);
    await settle();
    assert.equal(detailReads, 1);
    assert.equal(preferenceReads, 1);

    now++;
    fleet.send(...frames.slice(2));
    assert.equal(await Promise.race([fleet.read(), settle('proven state missing')]), proven);
    assert.equal(preferenceReads, 2);
    assert.equal(fleet.cursor, '1');

    const pending = fleet.read();
    details.resolve();
    assert.equal(await Promise.race([pending, settle('refresh pending')]), 'refresh pending');
    assert.equal(fleet.cursor, '1');

    await fleet.disconnect();
    await fleet.connect();
    assert.deepEqual(fleet.cursors, [undefined, '1']);
    assert.equal(await Promise.race([fleet.read(), settle('replayed state missing')]), proven);
    assert.equal(fleet.cursor, '1');
    assert.equal(preferenceReads, 2);

    fleet.close();
    refresh.resolve();
    assert.equal(await Promise.race([fleet.read(), settle('replacement state missing')]), fleetEvent('state', latest, 4));
    assert.equal(fleet.cursor, '4');
    assert.equal(await fleet.read(), null);
  } finally {
    details.resolve();
    refresh.resolve();
    await fleet.disconnect();
  }
});

test('fleet partial snapshot preserves working and blocked states while ownership is pending', {timeout: 5000}, async (t) => {
  const claims = new Map([
    ['working', '00000000-0000-4000-8000-000000000010'],
    ['blocked', '00000000-0000-4000-8000-000000000011'],
    ['denied', '00000000-0000-4000-8000-000000000012'],
    ['removed', '00000000-0000-4000-8000-000000000013'],
  ]);
  const records = new Map([...claims.values()].map((id, i) => [`00000000-0000-4000-8000-00000000002${i}`, id]));
  const ids = [...records.keys()];
  const sessions = Object.fromEntries(claims);
  const refresh = Promise.withResolvers();
  const details = Promise.withResolvers();
  let now = 150_000;
  t.mock.method(Date, 'now', () => now);
  const fleet = replayableFleet(t, [], (path) => {
    if (path.endsWith('/barkbot.bots')) {
      const index = (owned) => pref('barkbot.bots', {ids: owned});
      return now === 150_000 ? index(ids) : refresh.promise.then(() => index(ids.slice(0, 2)));
    }
    if (path.endsWith(SESSION)) return Response.json(session());
    const id = path.split(/[/.]/).at(-1);
    if (records.has(id)) return pref(`barkbot.bot.${id}`, {...bot(records.get(id)), id});
    assert.ok([...claims.values()].includes(id));
    return details.promise.then(() => Response.json(session(id)));
  });
  assert.equal(await knownSession(), true);

  let states = null;
  let working = new Map();
  const status = (id, absent) => fleetStatus(states, id, absent);
  const previews = [];
  const consume = (chunk) => {
    for (const [, kind, data] of chunk.matchAll(/event: (snapshot|state)\ndata: (.*)/g)) {
      states = kind === 'snapshot' ? applySnapshot(states, readSnapshot(data)) : applyState(states, readState(data));
      const turns = fleetTurns(working, sessions, status);
      previews.push(...turns.ended);
      working = turns.working;
    }
  };

  try {
    await fleet.connect();
    const initial = [...claims].map(([name, id]) => fleetRow(id, name === 'blocked' ? 'blocked' : 'working'));
    fleet.send(fleetSnapshot(initial, 1));
    const awaitingDetails = await fleet.read();
    assert.equal(awaitingDetails, partialSnapshot([]));
    consume(awaitingDetails);
    assert.equal(status(sessions.working), null, 'unproven on first load');
    details.resolve();
    while (fleet.cursor !== '1') consume(await fleet.read());
    assert.equal(status(sessions.working), 'working');
    assert.equal(status(sessions.blocked), 'blocked');

    now += 10_000;
    fleet.send(fleetSnapshot([
      fleetRow(sessions.working, 'idle'), fleetRow(sessions.blocked, 'working'),
      fleetRow(sessions.denied, 'idle'), fleetRow(SESSION, 'idle'),
    ], 2));
    const partial = await Promise.race([fleet.read(), settle('partial snapshot missing')]);
    assert.equal(partial, partialSnapshot([]));
    consume(partial);
    const proven = await Promise.race([fleet.read(), settle('verified state missing')]);
    assert.equal(proven, fleetEvent('state', fleetRow(SESSION, 'idle')));
    consume(proven);
    assert.equal(status(sessions.working), 'working');
    assert.equal(status(sessions.blocked), 'blocked');
    assert.equal(status(sessions.denied), 'working');
    assert.equal(status(sessions.removed), 'working');
    assert.deepEqual(previews, []);
    const newTab = applySnapshot(null, replaySnapshot(states));
    assert.equal(fleetStatus(newTab, sessions.working), null);
    assert.equal(fleetStatus(newTab, SESSION), 'idle');
    assert.equal(fleet.cursor, '1');

    fleet.close();
    refresh.resolve();
    let resolved = '';
    for (let chunk; (chunk = await fleet.read()) !== null;) {
      resolved += chunk;
      consume(chunk);
    }
    assert.ok(resolved.endsWith(completeSnapshot(2)));
    assert.ok(!resolved.includes(sessions.denied));
    assert.ok(!resolved.includes(sessions.removed));
    assert.equal(status(sessions.working), 'idle');
    assert.equal(status(sessions.blocked), 'working');
    assert.equal(status(sessions.denied, null), null);
    assert.equal(status(sessions.removed, null), null);
    assert.deepEqual(previews, [['working', sessions.working]]);
  } finally {
    details.resolve();
    refresh.resolve();
    await fleet.disconnect();
  }
});

test('fleet keeps detail slots free while eight unproven rows await a preference refresh', {timeout: 5000}, async (t) => {
  const refresh = Promise.withResolvers();
  const ping = ': keepalive\n\n';
  const strangers = Array.from({length: 8}, (_, i) => `00000000-0000-4000-8000-00000000004${i}`);
  const idle = fleetRow(SESSION, 'idle');
  let now = 180_000;
  let preferenceReads = 0;
  t.mock.method(Date, 'now', () => now);
  const fleet = replayableFleet(t, [], (path) => {
    if (path.endsWith(SESSION)) return Response.json(session());
    assert.ok(path.endsWith('/barkbot.bots'), 'unproven rows make no detail reads');
    preferenceReads++;
    const empty = () => pref('barkbot.bots', {ids: []});
    return preferenceReads === 1 ? empty() : refresh.promise.then(empty);
  });
  assert.equal(await knownSession(), true);

  try {
    await fleet.connect();
    fleet.send(fleetEvent('state', fleetRow(SESSION, 'working'), 1));
    assert.equal(await fleet.readThrough(1), fleetEvent('state', fleetRow(SESSION, 'working'), 1));
    now += 15_000;
    fleet.send(...strangers.map((id, i) => fleetEvent('state', fleetRow(id, 'working'), i + 2)), ping);
    assert.equal(await fleet.read(), ping, 'all eight unproven frames reached the scheduler');
    assert.equal(preferenceReads, 2, 'all eight share one stalled refresh');

    fleet.send(fleetEvent('state', idle, 10));
    assert.equal(await Promise.race([fleet.read(), settle('proven idle was blocked')]), fleetEvent('state', idle));
    assert.equal(fleet.cursor, '1', 'the unproven frames still pin the cursor');
    refresh.resolve();
    assert.match(await fleet.readThrough(10), /^(?:id: \d+\n\n)+$/, 'unproven rows are filtered and the cursor catches up');
  } finally {
    refresh.resolve();
    await fleet.disconnect();
  }
});

test('fleet queue overflow delivers a blocked bot outside the reconnect snapshot', {timeout: 5000}, async (t) => {
  const busy = '00000000-0000-4000-8000-000000000050';
  const details = Promise.withResolvers();
  const started = Promise.withResolvers();
  const update = (id, state, cursor) => fleetEvent('state', fleetRow(id, state), cursor);
  const busyFrames = Array.from({length: 1000}, (_, i) => update(busy, i % 2 ? 'blocked' : 'working', i + 2));
  const blocked = update(SESSION, 'blocked', 1002);
  const initial = fleetSnapshot([fleetRow(SESSION, 'working')], 1);
  // Its state flip did not change activity rank. A fresh snapshot has 50 newer sessions,
  // and the pinned cursor at 1 is older than Barkpark's 256-flip replay ring.
  const recent = [fleetRow(busy, 'blocked'), ...Array.from({length: 49}, (_, i) =>
    fleetRow(`00000000-0000-4000-8000-${String(i + 100).padStart(12, '0')}`, 'idle'))];
  const reconnect = fleetSnapshot(recent, 1002);
  let hold = false;
  t.mock.method(Date, 'now', () => 200_000);
  const fleet = replayableFleet(t, [initial, ...busyFrames, blocked], (path) => {
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: []});
    if (path.endsWith(SESSION)) return Response.json(session());
    assert.ok(path.endsWith(busy));
    if (!hold) return Response.json(session(busy));
    started.resolve();
    return details.promise.then(() => Response.json(session(busy)));
  }, () => hold ? reconnect : initial, 256);
  assert.equal(await knownSession(), true);
  assert.equal(await madeHere({...session(busy), created_by: 'api_token:fixture'}), true);

  let states = null;
  const seenBusy = [];
  const consume = (text) => {
    for (const [, kind, data] of text.matchAll(/event: (snapshot|state)\ndata: (.*)/g)) {
      if (kind === 'snapshot') states = applySnapshot(states, readSnapshot(data));
      else {
        const row = readState(data);
        if (row.session_id === busy) seenBusy.push(row.agent_state);
        states = applyState(states, row);
      }
    }
  };

  try {
    await fleet.connect();
    consume(await fleet.readThrough(1));
    assert.equal(fleetStatus(states, SESSION, null), 'working');

    hold = true;
    fleet.send(busyFrames[0]);
    await started.promise;
    const ping = ': keepalive\n\n';
    fleet.send(...busyFrames.slice(1), ping);
    assert.equal(await fleet.read(), ping, 'the stream stays open at exactly 1,000 queued transitions');
    assert.equal(fleet.cursor, '1');
    fleet.send(blocked);
    await settle();
    details.resolve();

    while (fleet.cursor !== '1002') {
      const chunk = await fleet.read();
      if (chunk === null) {
        await fleet.connect();
        consume(await fleet.readThrough(1002));
        break;
      }
      consume(chunk);
    }
    assert.equal(fleetStatus(states, SESSION, null), 'blocked', 'the older bot is reported blocked without another state flip');
    assert.deepEqual(fleet.cursors, [undefined], 'overflow does not force a reconnect');
    assert.deepEqual(seenBusy, busyFrames.map((_, i) => i % 2 ? 'blocked' : 'working'), 'queued transitions still arrive in order');
  } finally {
    details.resolve();
    await fleet.disconnect();
  }
});

test('fleet turns remember work through explicit unknown only for the same bot and session', () => {
  const sessions = {bea: SESSION};
  const reply = [['bea', SESSION]];
  let states = null, previous = new Map();
  const observe = (frame, bots = sessions) => {
    states = typeof frame === 'string' ? applyState(states, fleetRow(SESSION, frame)) : applySnapshot(states, frame);
    const turns = fleetTurns(previous, bots, (id, absent) => fleetStatus(states, id, absent));
    previous = turns.working;
    return [...turns.ended];
  };
  const quiet = (frame, bots) => assert.deepEqual(observe(frame, bots), []);
  quiet('unknown');
  quiet('idle');
  quiet('working');
  quiet('unknown');
  quiet('unknown');
  assert.deepEqual(observe('idle'), reply);
  quiet('idle');
  quiet('working');
  quiet('unknown');
  quiet({sessions: [], phase: 'partial'});
  assert.deepEqual(observe('idle'), reply);
  quiet({sessions: [], phase: 'complete'});
  quiet('working');
  quiet('unknown');
  quiet('working');
  assert.deepEqual(observe('idle'), reply);
  for (const reset of [
    () => quiet('blocked'),
    () => quiet('unknown', {}),
    () => quiet('unknown', {bea: ELSEWHERE}),
    () => quiet('unknown', {ada: SESSION}),
    () => quiet({sessions: []}),
    () => { quiet({sessions: [], phase: 'partial'}); quiet({sessions: [], phase: 'complete'}); },
  ]) {
    quiet('working');
    quiet('unknown');
    reset();
    quiet('idle');
  }
});

test('fleet partial snapshot is superseded by an authoritative snapshot', () => {
  const sessions = {testBot: SESSION};
  const working = new Map(Object.entries(sessions));
  let states = applySnapshot(null, {sessions: [fleetRow(SESSION, 'working')]});
  const status = (id, absent) => fleetStatus(states, id, absent);
  states = applySnapshot(states, {sessions: [], phase: 'partial'});
  assert.equal(status(SESSION), 'working');
  states = applySnapshot(states, {sessions: []});
  assert.equal(status(SESSION), 'idle');
  assert.equal(status(SESSION, null), null);
  assert.deepEqual(endedFleetTurns(working, sessions, status), []);
  assert.deepEqual(replaySnapshot(states), {sessions: [], phase: undefined});
});

test('fleet preserves frame boundaries across mixed line endings and drops broken snapshots', async () => {
  const chunks = ['id: 1\r', '\nevent: snapshot\rdata: {}\r', '\rid: 2\r', '\n: ping\r\n', '\r', '\nid: invalid\0\nid: 3\nevent: unknown\n\n'];
  const encoder = new TextEncoder();
  const stream = new ReadableStream({start(controller) {
    for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
    controller.close();
  }});
  assert.equal(await new Response(ourFleet(stream)).text(), 'id: 1\n\n: keepalive\n\nid: 3\n\n');
  assert.equal(await cut('id: valid\nid: bad\0\nevent: snapshot\ndata: {"sessions":[]}', async () => false),
    'id: valid\nevent: snapshot\ndata: {"sessions":[]}\n\n');
});

test('Create reports the HTTP error reason or Bad Gateway for malformed host-list replies', async (t) => {
  let reply;
  upstream(t, (path, {method}) => {
    assert.equal(method, 'GET');
    assert.ok(path.endsWith('/chat-hosts'));
    return reply();
  });
  const create = () => createBot({data: {name: 'New Bot'}});
  reply = () => Response.json({hosts: {}});
  await assert.rejects(create(), {message: 'Bad Gateway'});
  for (const body of [{}, {error: {code: 502, message: []}}]) {
    reply = () => Response.json(body, {status: 502});
    assert.equal(reply().statusText, '');
    await assert.rejects(create(), {status: 502, code: 'http_502', message: 'Bad Gateway'});
  }
  for (const [body, contentType, statusText, message] of [
    ['<html>proxy error</html>', 'text/html', '', 'Bad Gateway'],
    ['proxy error', 'text/plain', '  Upstream Unavailable  ', 'Upstream Unavailable'],
    ['proxy error', 'text/plain', '   ', 'Bad Gateway'],
    ['', 'text/plain', '', 'Bad Gateway'],
    ['', 'text/plain', '   ', 'Bad Gateway'],
    ['', 'text/plain', '  Upstream Unavailable  ', 'Upstream Unavailable'],
    [' \t\n', 'text/plain', '   ', 'Bad Gateway'],
  ]) {
    const headers = {'content-type': contentType};
    const label = JSON.stringify({body, statusText});
    reply = () => new Response(body, {status: 200, statusText: 'OK', headers});
    await assert.rejects(create(), {message: 'Bad Gateway'}, label);
    reply = () => new Response(body, {status: 502, statusText, headers});
    await assert.rejects(create(), {status: 502, code: 'http_502', message}, label);
  }
  reply = () => Response.json({}, {status: 503, statusText: 'Service Unavailable'});
  await assert.rejects(create(), {status: 503, code: 'http_503', message: 'Service Unavailable'});
});

test('hover previews reject empty and whitespace-only HTTP 200 replies', async (t) => {
  let reply = () => Response.json({messages: []});
  chatUpstream(t, (path, _init, query) => {
    assert.equal(path, `/v1/chat/sessions/${SESSION}`);
    return query.get('since') === NO_MESSAGES ? Response.json(session()) : reply();
  });
  assert.equal(await knownSession(), true);
  const read = () => lastMessage({data: {id: SESSION}});
  assert.deepEqual(await read(), {line: '', at: null});
  for (const body of ['', ' \t\n']) {
    reply = () => new Response(body, {status: 200});
    await assert.rejects(read(), {message: 'Bad Gateway'}, JSON.stringify(body));
  }
});

test('Create keeps a record when a malformed list acknowledgment leaves the result unknown', async (t) => {
  let savedId;
  chatUpstream(t, (path, {method, body}) => {
    const key = path.split('/').at(-1);
    if (method === 'GET') return pref('barkbot.bots', {ids: []});
    if (method === 'PUT') {
      savedId = key;
      return pref(key, JSON.parse(body).value);
    }
    assert.equal(method, 'PATCH');
    assert.equal(key, 'barkbot.bots');
    return Response.json({});
  });
  await assert.rejects(createBot({data: {name: 'New Bot'}}), {message: CREATE_UNSURE});
  assert.match(savedId, /^barkbot\.bot\./);
});

test('Create retries that already landed return the saved id without further writes', async (t) => {
  chatUpstream(t, (path, {method}) => {
    assert.equal(method, 'GET');
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    assert.ok(path.endsWith(BOT));
    return pref(`barkbot.bot.${BOT}`, bot(null));
  });
  assert.deepEqual(await createBot({data: {name: 'Test Bot', retry: BOT}}), {id: BOT});
});

test('Create times out on the record write and returns the same id for retry', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  let minted;
  let writing;
  chatUpstream(t, (path, {method, signal}) => {
    if (method === 'GET') return pref('barkbot.bots', null);
    assert.equal(method, 'PUT');
    minted = path.split('.').at(-1);
    writing = signal;
    return deaf(signal);
  });
  const creating = createBot({data: {name: 'New Bot'}});
  await settle();
  assert.ok(writing);
  t.mock.timers.tick(WRITE_MS);
  assert.deepEqual(await creating, {retry: minted});
  assert.equal(writing.aborted, true);
});

test('startChat cannot save a mismatched create response', async (t) => {
  chatUpstream(t, (path, {method}) => {
    assert.equal(path, '/v1/chat/sessions');
    assert.equal(method, 'POST');
    return Response.json(session(SESSION, 'another-host'), {status: 201});
  });
  assert.equal(await startChat({data: {botId: BOT, hostId: HOST.id}}).catch(refusalReason), START_FAILED);
});

test('the page\'s own call is lost as a conversation is made, or a file is stored: the line says that nothing was sent, and none of the browser\'s words', async () => {
  const real = await fetch('http://127.0.0.1:1/').then(() => null, (e) => e); // a real call that never gets through
  assert.ok(real instanceof TypeError);
  for (const e of [real, new TypeError('Failed to fetch'), new TypeError('Load failed'), new TypeError('NetworkError when attempting to fetch resource.')]) {
    assert.equal(refusalReason(e), 'This message was not sent: the connection was lost before its conversation was ready. Send it again.', e.message);
    assert.equal(uploadFailure('note.txt', e), 'note.txt could not be stored, so nothing was sent: the connection was lost', e.message);
  }
  // Any other reason is said as it is.
  assert.equal(refusalReason(new Error('Bad Gateway')), 'Bad Gateway');
  assert.equal(uploadFailure('note.txt', new Error('there was no answer')), 'note.txt could not be stored, so nothing was sent: there was no answer');
});

test('the composer keeps its start refusal when the host preflight fails or the create reply is malformed', async (t) => {
  let hosts = {};
  const posts = [];
  upstream(t, (path, {method}) => {
    if (path.endsWith('/chat-hosts') && method === 'GET') return Response.json(hosts);
    assert.equal(method, 'POST');
    assert.equal(path, '/v1/chat/sessions');
    posts.push(path);
    return Response.json({}, {status: 201});
  });
  const composerLine = () => startChat({data: {botId: BOT, hostId: HOST.id}}).catch(refusalReason);
  assert.equal(await composerLine(), START_FAILED);
  hosts = {hosts: [{...HOST, name: undefined}]};
  assert.equal(await composerLine(), START_FAILED);
  hosts = {hosts: [{...HOST, id: 'another-host'}]};
  assert.equal(await composerLine(), START_FAILED);
  assert.deepEqual(posts, []);

  hosts = {hosts: [HOST]};
  assert.equal(await composerLine(), START_FAILED);
  assert.deepEqual(posts, ['/v1/chat/sessions']);
});

test('Main Bot move-in only tries the older session after a conclusive read', async (t) => {
  const key = `barkbot.bot.${mainBotId(HOST.id)}`;
  const detail = (s, fields = {}) => ({...s, created_by: 'api_token:fixture', bot_folder: null, archived_at: null, ...fields});
  for (const [i, [label, reply, picked]] of [
    ['null detail', () => Response.json(null), null],
    ['wrong session id', (s) => Response.json(detail(s, {id: ELSEWHERE})), null],
    ['wrong host', (s) => Response.json(detail(s, {execution_host_id: 'another-host'})), null],
    ['malformed folder', (s) => Response.json(detail(s, {bot_folder: {}})), null],
    ['missing folder', (s) => Response.json(detail(s, {bot_folder: undefined})), null],
    ['missing creator', (s) => Response.json(detail(s, {created_by: undefined})), null],
    ['missing archive field', (s) => Response.json(detail(s, {archived_at: undefined})), null],
    ['unparseable archive timestamp', (s) => Response.json(detail(s, {archived_at: 'never'})), null],
    ['date-only archive field', (s) => Response.json(detail(s, {archived_at: '2026-11-15'})), null],
    ['impossible archive date', (s) => Response.json(detail(s, {archived_at: '2026-02-30T10:00:00Z'})), null],
    ['explicitly active', (s) => Response.json(detail(s)), 'latest'],
    ['archived', (s) => Response.json(detail(s, {archived_at: '2026-11-15T10:00:00.123456Z'})), 'older'],
    ['has a bot folder', (s) => Response.json(detail(s, {bot_folder: 'bot-other'})), 'older'],
    ['legacy session with no creator', (s) => Response.json(detail(s, {created_by: null})), 'older'],
    ['gone', () => refuse(404, 'not_found'), 'older'],
  ].entries()) {
    await t.test(label, async (t) => {
      const suffix = i.toString(16);
      const latest = {...session(`00000000-0000-4000-8000-0000000001a${suffix}`), inserted_at: '2026-11-15T11:00:00Z'};
      const older = session(`00000000-0000-4000-8000-0000000001b${suffix}`);
      const asked = [];
      let saved;
      chatUpstream(t, (path, {method, body}) => {
        if (path === '/v1/chat/sessions') return Response.json({sessions: [older, latest]});
        if (path.startsWith('/v1/chat/sessions/')) {
          const id = path.split('/').at(-1);
          asked.push(id);
          if (id === latest.id) return reply(latest);
          assert.equal(id, older.id);
          return Response.json(detail(older));
        }
        const prefKey = path.split('/').at(-1);
        if (method === 'GET') return pref(prefKey, null);
        if (method === 'PUT') {
          assert.equal(prefKey, key);
          saved = JSON.parse(body).value;
          return pref(key, saved);
        }
        assert.equal(method, 'PATCH');
        assert.equal(prefKey, 'barkbot.bots');
        return pref(prefKey, {ids: [JSON.parse(body).item]});
      });
      const chat = await loadChat({data: null});
      const expected = picked ? {latest, older}[picked].id : null;
      assert.equal(chat.sessionId, expected);
      assert.equal(saved?.session_id, expected);
      assert.deepEqual(asked, picked === 'older' ? [latest.id, older.id] : [latest.id]);
    });
  }
});

test('startChat saves and returns a session only when its creator is this server', async (t) => {
  const key = `barkbot.bot.${BOT}`;
  let record = bot(null);
  let creator = 'api_token:other';
  let writes = 0;
  chatUpstream(t, (path, {method, body}) => {
    if (path === '/v1/chat/sessions') {
      assert.equal(method, 'POST');
      return Response.json({...session(), created_by: creator}, {status: 201});
    }
    assert.ok(path.endsWith('/' + key));
    if (method === 'GET') return pref(key, record);
    assert.equal(method, 'PATCH');
    assert.deepEqual(JSON.parse(body), {op: 'set', field: 'session_id', item: SESSION});
    writes++;
    record = bot();
    return pref(key, record);
  });
  const start = () => startChat({data: {botId: BOT, hostId: HOST.id}});
  await assert.rejects(start(), {message: START_FAILED});
  creator = null;
  await assert.rejects(start(), {message: START_FAILED});
  assert.equal(writes, 0);
  assert.equal(record.session_id, null);

  creator = 'api_token:fixture';
  assert.deepEqual(await start(), {sessionId: SESSION, startedAt: recordedAt, kept: true});
  assert.equal(writes, 1);
  assert.equal(record.session_id, SESSION);
});

test('the Main Bot names a conversation on another computer: a first message can still go to a new, unsaved conversation', async (t) => {
  const id = mainBotId(HOST.id), record = {...bot(ELSEWHERE), id}, other = session(ELSEWHERE, 'another-host');
  const changes = [], checks = [], sent = [];
  chatMutationUpstream(t, (path, {method, body}, query) => {
    if (method !== 'GET') changes.push([method, path]);
    if (path === '/v1/chat/sessions') {
      if (method === 'GET') return Response.json({sessions: [other]});
      return Response.json({...session(), created_by: 'api_token:fixture'}, {status: 201});
    }
    if (path === `/v1/chat/sessions/${ELSEWHERE}`) {
      checks.push(query.get('since'));
      return Response.json(other);
    }
    if (path.endsWith('/messages')) {
      sent.push(JSON.parse(body).content);
      return Response.json({accepted: true}, {status: 202});
    }
    const key = path.split('/').at(-1);
    return pref(key, key === 'barkbot.account' ? {mark: BOT} : key === 'barkbot.bots' ? {ids: [id]} : key === `barkbot.bot.${id}` ? record : null);
  });
  const chat = await loadChat({data: id});
  assert.deepEqual([chat.botId, chat.bots[0].main, chat.sessionId, chat.sessions, changes], [id, true, null, {}, []]);
  const before = checks.length;
  const made = await startChat({data: {botId: chat.botId, hostId: chat.host.id, key: 'main-first'}});
  assert.deepEqual(checks.slice(before), [NO_MESSAGES, NO_MESSAGES]);
  assert.deepEqual(made, {sessionId: SESSION, startedAt: recordedAt, kept: false}, 'show the unsaved warning');
  assert.equal((await sendMessage({data: {id: made.sessionId, content: 'hello'}})).accepted, true);
  assert.deepEqual(changes, [['POST', '/v1/chat/sessions'], ['POST', `/v1/chat/sessions/${SESSION}/messages`]]);
  assert.deepEqual(sent, ['hello']);
});

test('a page asks again for its first conversation by the same name: it gets the one that was made, which the bot\'s record names, and no other', async (t) => {
  const made = [], OTHER = '00000000-0000-4000-8000-000000000009', ids = [SESSION, ELSEWHERE, OTHER];
  let record = bot(null), writes = 0, down = false;
  chatUpstream(t, (path, {method, body}) => {
    if (path === '/v1/chat/sessions') {
      if (down) return refuse(500, 'internal_error');
      made.push(ids[made.length]);
      return Response.json({...session(made.at(-1)), created_by: 'api_token:fixture'}, {status: 201});
    }
    if (path.startsWith('/v1/chat/sessions/')) return Response.json({...session(path.split('/').at(-1)), archived_at: null});
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    if (!path.endsWith(`/barkbot.bot.${BOT}`)) return pref(path.split('/').at(-1), null);
    if (method === 'PATCH') { writes++; record = {...record, session_id: JSON.parse(body).item}; }
    return pref(`barkbot.bot.${BOT}`, record);
  });
  const start = (more) => startChat({data: {botId: BOT, hostId: HOST.id, ...more}});
  const first = {sessionId: SESSION, startedAt: recordedAt, kept: true};
  // One that failed is no answer: the same name tries again.
  down = true;
  await assert.rejects(start({key: 'page-a'}), /did not make its conversation/);
  down = false;
  // Asked for twice at once, and once more when the answers were lost.
  assert.deepEqual(await Promise.all([start({key: 'page-a'}), start({key: 'page-a'})]), [first, first]);
  assert.deepEqual(await start({key: 'page-a'}), first);
  assert.deepEqual([made, writes, record.session_id], [[SESSION], 1, SESSION]);
  // Another page sees the first for review. An explicit new chat still makes a separate one.
  assert.deepEqual(await start({key: 'page-b'}), {...first, existing: true});
  assert.deepEqual([made, writes, record.session_id], [[SESSION], 1, SESSION]);
  assert.deepEqual(await start(), {sessionId: ELSEWHERE, startedAt: recordedAt, kept: false});
  // Nor is one bot's conversation ever given to another, whatever name it asks by.
  assert.deepEqual(await start({key: 'page-a', botId: OTHER}), {sessionId: OTHER, startedAt: recordedAt, kept: false});
  assert.throws(() => start({key: 7}), /not in the shape BarkBot sends/);
  assert.deepEqual([made, writes, record.session_id], [[SESSION, ELSEWHERE, OTHER], 1, SESSION]);
});

test('two first messages at once on one server make one conversation, and only one page can send straight away', async (t) => {
  const key = `barkbot.bot.${BOT}`, calls = [];
  let record = bot(null);
  chatUpstream(t, (path, {method, body}) => {
    if (path === '/v1/chat/sessions') {
      const id = calls.includes('create') ? ELSEWHERE : SESSION;
      calls.push('create');
      return Response.json({...session(id), created_by: 'api_token:fixture'}, {status: 201});
    }
    if (path === `/v1/chat/sessions/${SESSION}`) return Response.json(session());
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: [BOT]});
    assert.ok(path.endsWith('/' + key));
    calls.push([method, record.session_id]);
    if (method === 'PATCH') record = bot(JSON.parse(body).item);
    return pref(key, record);
  });
  const first = {sessionId: SESSION, startedAt: recordedAt, kept: true};
  const answers = await Promise.all(['left', 'right'].map((key) => startChat({data: {botId: BOT, hostId: HOST.id, key}})));
  assert.deepEqual(calls, [['GET', null], 'create', ['GET', null], ['PATCH', null], ['GET', SESSION]]);
  assert.deepEqual(answers, [first, {...first, existing: true}]);
  assert.equal(record.session_id, SESSION);
});

test('another server saves during creation: show its conversation, and check again if the answer was lost', async (t) => {
  const key = `barkbot.bot.${BOT}`, made = [], saved = [];
  let record = bot(null), reads = 0, listed = true;
  chatUpstream(t, (path, {method, body}) => {
    if (path === '/v1/chat/sessions') {
      if (!made.length) record = bot(ELSEWHERE);
      made.push(made.length ? ARCHIVED : SESSION);
      return Response.json({...session(made.at(-1)), created_by: 'api_token:fixture'}, {status: 201});
    }
    if (path === `/v1/chat/sessions/${ELSEWHERE}`) return Response.json(session(ELSEWHERE));
    if (path.endsWith('/barkbot.bots')) return pref('barkbot.bots', {ids: listed ? [BOT] : []});
    assert.ok(path.endsWith('/' + key));
    if (method === 'GET') reads++;
    if (method === 'PATCH') { saved.push(JSON.parse(body).item); record = bot(saved.at(-1)); }
    return pref(key, record);
  });
  const start = (key) => startChat({data: {botId: BOT, hostId: HOST.id, key}});
  const found = {existing: true, sessionId: ELSEWHERE, startedAt: recordedAt, kept: true};
  assert.deepEqual(await start('racing'), found);
  assert.deepEqual(await start('racing'), found);
  assert.deepEqual(await start('stale'), found);
  assert.deepEqual([made, saved, reads, record.session_id], [[SESSION], [], 4, ELSEWHERE]);
  listed = false;
  await assert.rejects(start('stale'), /could not check/);
  assert.deepEqual([made, saved, reads], [[SESSION], [], 5]);
  listed = true;
  record = bot(null);
  assert.deepEqual(await start('stale'), {sessionId: ARCHIVED, startedAt: recordedAt, kept: true});
  assert.deepEqual([made, saved], [[SESSION, ARCHIVED], [ARCHIVED]]);
});

test('a first conversation that was made but not saved in its bot is saved when the page asks again by the same name', async (t) => {
  let record = bot(null), made = 0, tries = 0, down = true;
  chatUpstream(t, (path, {method, body}) => {
    if (path === '/v1/chat/sessions') { made++; return Response.json({...session(SESSION), created_by: 'api_token:fixture'}, {status: 201}); }
    if (path.startsWith('/v1/chat/sessions/')) return Response.json({...session(path.split('/').at(-1)), archived_at: null});
    if (!path.endsWith(`/barkbot.bot.${BOT}`)) return pref(path.split('/').at(-1), null);
    if (method === 'PATCH') {
      tries++;
      if (down) return refuse(503, 'unavailable');
      record = {...record, session_id: JSON.parse(body).item};
    }
    return pref(`barkbot.bot.${BOT}`, record);
  });
  const start = () => startChat({data: {botId: BOT, hostId: HOST.id, key: 'page-unsaved'}});
  const first = {sessionId: SESSION, startedAt: recordedAt};
  assert.deepEqual(await start(), {...first, kept: false});
  assert.equal(record.session_id, null);
  const refused = tries;
  assert.ok(refused > 0);
  // Barkpark is back: the same conversation, now in the record, and no other is made.
  down = false;
  assert.deepEqual(await start(), {...first, kept: true});
  assert.deepEqual([made, tries, record.session_id], [1, refused + 1, SESSION]);
  // Once more: it is in the record, and nothing is written.
  assert.deepEqual(await start(), {...first, kept: true});
  assert.deepEqual([made, tries], [1, refused + 1]);
});

test('chat mutation handlers distinguish malformed acknowledgments, proxy refusals, and valid replies', async (t) => {
  let response;
  chatMutationUpstream(t, (_, {method}) => {
    assert.equal(method, 'POST');
    return response();
  });
  await knownSession();
  const message = {data: {id: SESSION, content: 'Test message', key: 'test-key'}};
  const approval = {data: {id: SESSION, requestId: 'r1', decision: 'allow'}};
  const upload = {data: {id: SESSION, data: 'aGk='}};
  response = () => Response.json({accepted: false}, {status: 202});
  assert.deepEqual(await sendMessage(message), {unsure: 'Bad Gateway', again: 'safe', key: 'test-key'});
  response = () => new Response('Gateway page', {status: 404});
  assert.equal((await sendMessage(message)).again, 'safe');
  assert.ok('unsure' in await answerApproval(approval));
  response = () => refuse(422, 'rejected');
  assert.deepEqual(await sendMessage(message), {failed: 'This message was not sent (rejected).', kept: true});
  await assert.rejects(answerApproval(approval), {message: 'rejected'});
  response = () => Response.json({accepted: true}, {status: 202, headers: {'idempotency-replay': 'true'}});
  assert.deepEqual(await sendMessage(message), {accepted: true, key: 'test-key', replay: true});
  assert.ok('unsure' in await answerApproval(approval));
  response = () => new Response(null, {status: 204});
  assert.deepEqual(await answerApproval(approval), {answered: true});
  response = () => Response.json({attachment: {id: 'file', media_type: 'text/plain', byte_size: 3}});
  assert.equal(await uploadAttachment(upload).catch((err) => uploadFailure('note.txt', err)), UPLOAD_FAILED);
  response = () => Response.json({attachment: {id: 'file', media_type: 'text/plain', byte_size: 2}});
  assert.equal((await uploadAttachment(upload)).id, 'file');
});

test('a send refused with 503 runtime_unavailable says it was not sent and to send it again; other 503s keep their meaning', async (t) => {
  let response;
  let posts = 0;
  chatMutationUpstream(t, (path, {method}) => {
    assert.equal(path, `/v1/chat/sessions/${SESSION}/messages`);
    assert.equal(method, 'POST');
    posts++;
    return response();
  });
  await knownSession();
  const message = {data: {id: SESSION, content: 'keep these words', key: 'test-key'}};
  response = () => Response.json({error: {code: 'runtime_unavailable', message: 'the computer is offline'}}, {status: 503});
  assert.deepEqual(await sendMessage(message), {failed: 'This message was not sent (the computer is offline). Send it again when the computer is reachable.'});
  assert.equal(posts, 1, 'a sure refusal is not sent again on its own');
  // Control: runtime_capacity is a sure no too, but says nothing about the computer coming back.
  response = () => refuse(503, 'runtime_capacity');
  assert.deepEqual(await sendMessage(message), {failed: 'This message was not sent (runtime_capacity).'});
  // Control: storage_unavailable may come after the turn went, so it stays unsure, never a sure no.
  response = () => refuse(503, 'storage_unavailable');
  assert.deepEqual(await sendMessage(message), {unsure: 'storage_unavailable', again: 'look', key: 'test-key'});
  assert.equal(posts, 3);
});

for (const [what, status, code, message, line, more] of [
  ['too many requests', 429, 'rate_limited', 'Too many requests', 'This message was not sent (Too many requests). Wait a minute, then send it again.', {kept: true}],
  ["a computer that cannot run it", 422, 'chat_unsupported', "chat is not supported for this session's provider or operation", "This message was not sent: the bot's computer cannot run this conversation. Check that its chat host is set up and up to date, then send it again.", {}],
  ['a refusal nobody here knows: its own reason stays, after ours', 418, 'something_new', 'The reason as Barkpark gives it.', 'This message was not sent (The reason as Barkpark gives it).', {kept: true}],
]) test(`a send surely refused says that the message was not sent, why, and what to do: ${what}`, async (t) => {
  let answer = () => Response.json({error: {code, message}}, {status}), posts = 0;
  chatMutationUpstream(t, () => (posts++, answer()));
  await knownSession();
  const send = () => sendMessage({data: {id: SESSION, content: 'keep these words', key: 'test-key'}});
  assert.deepEqual(await send(), {failed: line, ...more});
  assert.equal(posts, 1, 'and it is not sent again on its own');
  // Control: the same status from a gateway is no word of Barkpark's, and then nothing says that it was not sent.
  answer = () => new Response('Gateway page', {status});
  const got = await send();
  assert.deepEqual([got.failed, typeof got.unsure], [undefined, 'string']);
});

// Which refusals say that Barkpark had looked at the message's key. Where each is given: Barkpark at 63c74711, api/lib/barkpark_web.
// That it is so there is read, not run here: this is what BarkBot makes of each.
const REFUSALS = [
  // After the key: controllers/chat_controller.ex:77 asks for it, and create_message (:366) runs after that.
  ['the message itself is refused (chat_controller.ex:391)', 400, 'invalid_request', true],
  ['the host is an admin\'s alone (host_execution_gate.ex:97, by chat_controller.ex:390)', 403, 'host_admin_required', true],
  ['the runtime does not take it (chat_send_failure.ex:73)', 422, 'chat_unsupported', true],
  ['the runtime is full (chat_send_failure.ex:67)', 503, 'runtime_capacity', true],
  ['the runtime is away (chat_send_failure.ex:69)', 503, 'runtime_unavailable', true],
  // Before it, or from there as well.
  ['too many requests (router.ex:45, plugs/rate_limit.ex)', 429, 'rate_limited', false],
  ['the token is not taken (plugs/require_token.ex)', 401, 'unauthorized', false],
  ['the token may not chat (plugs/require_chat_access.ex)', 403, 'forbidden', false],
  ['the instance is its operator\'s (plugs/require_chat_access.ex, and host_execution_gate.ex)', 403, 'host_execution_not_permitted', false],
  ['not found (a route that is off, or chat_controller.ex:389)', 404, 'not_found', false],
  ['a code nobody here knows', 418, 'something_new', false],
];
for (const [what, status, code, checked] of REFUSALS) test(`a send refused: ${what}: ${checked ? 'its key was looked at, and the next try has another' : 'not known to be of its key, which it keeps'}`, async (t) => {
  let headers = {};
  chatMutationUpstream(t, () => Response.json({error: {code, message: 'why'}}, {status, headers}));
  await knownSession();
  const send = () => sendMessage({data: {id: SESSION, content: 'keep these words', key: 'test-key'}});
  const first = await send();
  assert.equal(typeof first.failed, 'string');
  assert.equal(first.kept, checked ? undefined : true);
  // Barkpark says it itself, or gives its first answer to that key again: then it is known, whatever the code.
  for (const name of ['idempotency-checked', 'idempotency-replay']) {
    headers = {[name]: 'true'};
    assert.deepEqual(await send(), {failed: first.failed}, name);
    headers = {[name]: 'false'};
    assert.deepEqual(await send(), first, name);
  }
});
test('a key used for other words before: the message goes once more under a new key, and a refusal then names that one, whatever it is; so the next try goes under it', async (t) => {
  const used = [];
  let answer;
  chatMutationUpstream(t, (_path, {headers}) => {
    const key = new Headers(headers).get('idempotency-key');
    used.push(key);
    return key === 'test-key' ? refuse(422, 'idempotency_key_reused') : answer();
  });
  await knownSession();
  const send = (key) => sendMessage({data: {id: SESSION, content: 'keep these words', key}});
  for (const [status, code, more] of [[429, 'rate_limited', {kept: true}], [503, 'runtime_capacity', {}], [503, 'runtime_unavailable', {}], [422, 'host_cannot_receive_attachments', {}], [422, 'idempotency_key_reused', {}]]) {
    used.length = 0;
    answer = () => refuse(status, code);
    const got = await send('test-key');
    assert.equal(used.length, 2, code);
    assert.notEqual(used[1], 'test-key');
    const {failed, refused, ...rest} = got;
    assert.ok(failed ?? refused, code);
    assert.deepEqual(rest, {...more, key: used[1]}, code);
    if (code === 'idempotency_key_reused') continue; // no key is good for this one: the page takes the next
    answer = () => Response.json({accepted: true}, {status: 202});
    assert.deepEqual(await send(got.key), {accepted: true, key: got.key});
    assert.equal(used.length, 3, `${code}: it does not meet the used key again`);
  }
});
test('the same for a bot in its own folder, whose computer cannot run it', async (t) => {
  const used = [];
  chatUpstream(t, (_path, {method, body, headers}) => {
    if (method === 'PATCH') return Response.json({...session(), model_choice: JSON.parse(body).model_choice});
    if (method !== 'POST') return Response.json({...session(), bot_folder: 'bot-own'});
    used.push(new Headers(headers).get('idempotency-key'));
    return used.length === 1 ? refuse(422, 'idempotency_key_reused') : refuse(422, 'chat_unsupported');
  });
  await knownSession();
  assert.deepEqual(await sendMessage({data: {id: SESSION, content: 'keep these words', key: 'test-key'}}), {refused: 'chat_unsupported', key: used[1]});
  assert.notEqual(used[1], 'test-key');
});
test('no answer of Barkpark\'s own to a send is never a refusal: a dropped connection, a gateway\'s page, with whatever header', async (t) => {
  let response;
  chatMutationUpstream(t, () => response());
  await knownSession();
  const headers = {'idempotency-checked': 'true'};
  for (const [answer, again] of [[() => { throw new TypeError('fetch failed'); }, 'safe'], [() => new Response('Gateway page', {status: 429, headers}), 'safe'], [() => new Response('Gateway page', {status: 502, headers}), 'safe'], [() => refuse(500, 'internal_error'), 'look']]) {
    response = answer;
    const got = await sendMessage({data: {id: SESSION, content: 'keep these words', key: 'test-key'}});
    assert.deepEqual([typeof got.unsure, got.again, got.failed], ['string', again, undefined]);
  }
});

test('a conversation is made for Claude Opus, and every message goes only once Barkpark confirms that choice', async (t) => {
  let choice, posts = [];
  chatUpstream(t, (path, {method, body}, query) => {
    if (path === '/v1/chat/sessions') { posts.push(JSON.parse(body)); return Response.json({...session(), created_by: 'api_token:fixture'}, {status: 201}); }
    if (path === `/v1/chat/sessions/${SESSION}` && query.get('since') === NO_MESSAGES) return Response.json(session());
    if (path === `/v1/chat/sessions/${SESSION}` && method === 'PATCH') { assert.deepEqual(JSON.parse(body), {model_choice: 'opus'}); return choice(); }
    if (path.endsWith('/messages')) { posts.push('message'); return Response.json({accepted: true}, {status: 202}); }
    return pref(`barkbot.bot.${BOT}`, method === 'GET' ? bot(null) : bot());
  });
  await startChat({data: {botId: BOT, hostId: HOST.id}});
  assert.equal(posts[0].model, 'opus');
  posts = [];
  const send = () => sendMessage({data: {id: SESSION, content: 'keep these words', key: 'test-key'}});
  const unsent = (why) => ({failed: `This message was not sent: Barkpark did not confirm that Claude Opus answers here (${why}). Send it again.`, kept: true});
  for (const other of ['fable', 'sonnet', null, undefined]) {
    choice = () => Response.json({...session(), model_choice: other});
    assert.deepEqual(await send(), unsent('it answered with another choice'));
  }
  choice = () => Response.json({...session(ELSEWHERE), model_choice: 'opus'});
  assert.deepEqual(await send(), unsent('it answered with another choice'));
  choice = () => refuse(403, 'forbidden');
  assert.deepEqual(await send(), unsent('forbidden'));
  assert.deepEqual(posts, [], 'nothing was sent without the confirmed choice');
  choice = () => Response.json({...session(), model_choice: 'opus'});
  assert.equal((await send()).accepted, true);
  assert.deepEqual(posts, ['message']);
});

test('an upload deadline uses the existing composer refusal for the file', async (t) => {
  const deadline = new AbortController();
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', (ms) => ms === 60_000 ? deadline.signal : timeout(ms));
  let posting = false;
  chatMutationUpstream(t, (path, {method, signal}) => {
    assert.equal(path, `/v1/chat/sessions/${SESSION}/attachments`);
    assert.equal(method, 'POST');
    posting = true;
    return deaf(signal);
  });
  await knownSession();
  const line = uploadAttachment({data: {id: SESSION, data: 'aGk='}}).catch((err) => uploadFailure('note.txt', err));
  await settle();
  assert.equal(posting, true);
  deadline.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
  assert.equal(await line, UPLOAD_FAILED);
});

test('a message with no acknowledgment by the deadline stays uncertain', async (t) => {
  const deadline = new AbortController();
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', (ms) => ms === 60_000 ? deadline.signal : timeout(ms));
  let posting = false;
  chatMutationUpstream(t, (path, {signal}) => {
    assert.match(path, /\/messages$/);
    posting = true;
    return deaf(signal);
  });
  await knownSession();
  const sending = sendMessage({data: {id: SESSION, content: 'Test message', key: 'test-key'}});
  await settle();
  assert.equal(posting, true);
  const reason = new DOMException('deadline', 'TimeoutError');
  deadline.abort(reason);
  assert.deepEqual(await sending, {unsure: reason.message, again: 'look', key: 'test-key'});
});

for (const pick of ['choice', 'allow', 'deny']) {
  const ask = {id: SESSION, requestId: 'r1'};
  const answer = () => pick === 'choice' ? answerQuestion({data: {...ask, answers: {q: 'a'}}}) : answerApproval({data: {...ask, decision: pick}});
  const message = 'the answer did not reach the agent';
  for (const [status, code, expected] of [
    [503, null, {unsure: 'Service Unavailable'}],
    [503, 'runtime_capacity', {unsure: message}],
    [502, 'runtime_unavailable', {unsure: message}],
    [503, 'runtime_unavailable', {notDelivered: true}],
  ]) test(`${pick}: answer delivery on ${status} ${code ?? 'without a code'}`, async (t) => {
    const posts = [];
    chatMutationUpstream(t, (path, {method, body}) => {
      posts.push([method, path, body]);
      return code ? Response.json({error: {code, message}}, {status}) : new Response(null, {status, statusText: 'Service Unavailable'});
    });
    assert.equal(await knownSession(), true);
    assert.deepEqual(posts, []);
    const result = await answer();
    const payload = pick === 'choice' ? {answers: {q: 'a'}} : {decision: pick};
    assert.equal(posts.length, 1);
    const [method, path, body] = posts[0];
    assert.deepEqual([method, path], ['POST', `/v1/chat/sessions/${SESSION}/${pick === 'choice' ? 'answer' : 'approval'}`]);
    assert.deepEqual(JSON.parse(body), {request_id: 'r1', ...payload});
    assert.deepEqual(result, expected);
  });
}

test('unconfirmed approvals and choices reuse the existing unsure copy', async (t) => {
  chatMutationUpstream(t, (path, {method}) => {
    assert.match(path, /\/(approval|answer)$/);
    assert.equal(method, 'POST');
    return Response.json({accepted: true}, {status: 202});
  });
  await knownSession();
  const ask = {id: SESSION, requestId: 'r1'};
  const existing = {unsure: 'Barkpark did not answer within 15 s'};
  assert.deepEqual(await answerApproval({data: {...ask, decision: 'allow'}}), existing);
  assert.deepEqual(await answerQuestion({data: {...ask, answers: {q: 'a'}}}), existing);
});

test('turn timing emits initial typing at the first turn tick in both replay shapes', () => {
  const moments = [{kind: 'user', t: 2, len: 4}, {kind: 'label:status', t: 4, text: 'Thinking'},
    {kind: 'working', t: 10}, {kind: 'label:typing', t: 10}, {kind: 'assistant', t: 120, len: 13}];
  for (const shape of ['items', 'legacy']) {
    const {accept, steps} = replayScript(moments, shape);
    assert.equal(accept, 2);
    assert.deepEqual(steps.slice(0, 2).map(({t, data}) => [t, data.kind]), [[10, 'turn_started'], [10, 'status']]);
    assert.equal(steps.find(({data}) => data.kind === 'text_delta').t, 10);
    assert.equal(steps.at(-1).data.kind, 'turn_completed');
  }
  assert.equal(filler(NaN), '');
});

test('a chat preview\'s placeholder line keeps its length and fits the card\'s 240 on one line', () => {
  // SF Pro advances at 13 px, weight 425 (opsz 17), and the line's 0.195 tracking; letters
  // previewFiller uses only. Measured from the font's hmtx; kerning makes real lines a little narrower.
  const advance = {' ': 3.63, a: 7.21, b: 8.02, d: 8.02, e: 7.46, i: 3.26, l: 3.33, o: 7.71, q: 7.97, r: 5.01, s: 6.85, t: 4.77, u: 7.63, x: 6.88};
  const width = (s) => [...s].reduce((w, c) => w + advance[c] + 0.195, 0);
  for (let n = 1; n <= 200; n++) {
    const line = previewFiller(n);
    assert.equal(line.length, n, `previewFiller(${n}) has ${n} characters`);
    assert.equal(line, line.trim(), `previewFiller(${n}) has no space at either end`);
    assert.ok([...line].every((c) => c in advance), `previewFiller(${n}) uses only measured letters`);
  }
  // oracle-hover-bot-tile-2 (GrokBot 1.3.0): a 39-character line on one line, card 60 tall.
  assert.ok(width(previewFiller(39)) <= 230, `previewFiller(39) is ${width(previewFiller(39)).toFixed(1)} pt`);
  assert.ok(width(previewFiller(40)) <= 240, 'a line one longer still fits');
  assert.equal(previewFiller(0), '');
  assert.equal(filler(39), 'lorem ipsum dolor sit amet consecteturx', 'filler itself is unchanged');
});

function replayFixture(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const root = mkdtempSync(join(tmpdir(), 'barkbot-replay-'));
  t.after(() => rmSync(root, {force: true, recursive: true}));
  mkdirSync(join(root, 'traces'));
  t.mock.method(process, 'cwd', () => join(root, 'app'));
  const trace = {id: 'test-trace', events: [
    {t: 0, type: 'remove', kind: 'main', tag: 'br'},
    {t: 10, type: 'add', kind: 'bubble:user', role: 'article', textLength: 20},
    {t: 20, type: 'add', kind: 'main', tag: 'div', data: 'rowKey'},
    {t: 500, type: 'add', kind: 'bubble:assistant', role: 'article', textLength: 25},
  ]};
  writeFileSync(join(root, 'traces', 'test-trace.json'), JSON.stringify(trace));
  writeFileSync(join(root, 'traces', 'broken.json'), '{}');
  return trace;
}

test('a replay POST under another trace leaves the turn available to its own trace', async (t) => {
  const trace = replayFixture(t);
  const run = 'trace-binding-run';
  const wrongTrace = 'wrong-trace';
  const call = (method, id, suffix = '') => replayHandlers[method]({
    request: new Request(`http://replay.invalid/api/gate-b/${id}?run=${run}${suffix}`, {method}),
    params: {trace: id},
  });
  const stream = call('GET', trace.id);
  assert.equal(stream.status, 200);
  t.after(() => stream.body.cancel());
  const wrong = call('POST', wrongTrace);
  t.mock.timers.tick(10);
  assert.equal((await wrong).status, 404);
  assert.equal((await replaySend(wrongTrace, run)).status, 404);
  assert.deepEqual(await call('GET', trace.id, '&status').json(), {connects: 1, rows: 0, sent: false});

  const same = call('POST', trace.id);
  t.mock.timers.tick(10);
  assert.deepEqual(await (await same).json(), {accepted: true});
  assert.equal((await call('POST', trace.id)).status, 409);
});

test('replay reconnects see only committed rows with stable ids and timestamps', async (t) => {
  const trace = replayFixture(t);
  assert.equal(loadTrace('broken'), null);
  const run = 'test-run-1';
  const url = `http://replay.invalid/?run=${run}`;
  const request = (suffix = '', signal) => new Request(url + suffix, {signal});
  const decode = new TextDecoder();
  const next = async (reader) => decode.decode((await reader.read()).value);
  const open = (cursor = '0', signal) => replayStream(trace.id, request('', signal), cursor).body.getReader();
  const fleet = replayStream(trace.id, request('&fleet'), null).body.getReader();
  assert.equal((await replaySend(trace.id, run)).status, 409);
  const first = open();
  assert.match(await next(first), /^retry:/);
  const sending = replaySend(trace.id, run);
  t.mock.timers.tick(10);
  assert.equal((await sending).status, 200);

  const second = open();
  await next(second);
  const user = await next(second);
  assert.match(user, /^id: 1\nevent: message\n/);
  assert.doesNotMatch(user, /"role":"assistant"/);
  t.mock.timers.tick(10);
  assert.match(await next(second), /turn_started/);
  assert.match(await next(first), /turn_started/);
  await first.cancel();
  t.mock.timers.tick(880);
  assert.match(await next(second), /turn_completed/);
  assert.equal((await second.read()).done, true);

  const last = open();
  await next(last);
  const rows = await next(last);
  assert.ok(rows.startsWith(user));
  assert.match(rows, /id: 2\nevent: message\n.*"role":"assistant"/);
  const resumed = open('1');
  await next(resumed);
  assert.equal(await next(resumed), rows.slice(user.length));
  assert.equal(replayStream('wrong-trace', request('&status'), null).status, 404);
  assert.equal(replayStream(trace.id, request('&shape=legacy'), null).status, 404);
  const stopped = new AbortController();
  stopped.abort();
  assert.equal((await open('0', stopped.signal).read()).done, true);
  await Promise.all([last.cancel(), resumed.cancel(), fleet.cancel()]);
});
