// O3. A request R raised in session S can be decided and delivered only as (S, R),
// at most once. Another session can have its own request with the same spelling.
// A message's Idempotency-Key is separate: R comes back on the runtime stream.
//
// Scope: real BarkBot transport, validators, guards, stream route and HTTP serialization.
// BarkBot forwards replies. Only the Core/Go chathost stub consumes each request once.
// This cannot verify upstream delivery, locking under races, a real network, or the React UI.
import assert from 'node:assert/strict';
import test from 'node:test';
import './lib/chat-server-fixture.mjs';

const {askOf, barkpark} = await import('../app/src/chat/useConversation.ts');
const {Route: {server: {handlers}}} = await import('../app/src/routes/api/chat.$id.events.ts');
const {madeHere, requireOwnSessionFn} = await import('../app/src/server/own-session.ts');
const {bp} = await import('../app/src/server/barkpark.ts');
const {NOT_OWN} = await import('../app/src/chat/notOwn.ts');

const sessions = ['a', 'b'].map(c => c.repeat(8) + '-0000-4000-8000-000000000000');
const requests = ['1', '01'];
// A collision on R must still recover the right session's original input.
const prompts = [['Plant a tree', 'Pick a fruit'], ['Read a book', 'Write a letter']];
const host = {id: 'host', name: 'Computer', enrolled: true, revoked: false};
const detail = id => ({id, execution_host_id: host.id, execution_target: 'registered_host'});
const path = id => '/v1/chat/sessions/' + id;

async function setup(t) {
  let respond;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const {origin, pathname} = new URL(url);
    assert.equal(origin, 'https://barkpark.invalid');
    if (pathname === '/v1/auth/token') return Response.json({id: 'fixture'});
    if (pathname.endsWith('/chat-hosts')) return Response.json({hosts: [host]});
    return respond(pathname, init);
  });
  for (const id of sessions) assert.ok(await madeHere({...detail(id), created_by: 'api_token:fixture'}));
  return handler => { respond = handler; };
}

// Core settles by session and request. The host holds the original input per session,
// removes it before delivery and maps the answer back to the original request.
// An unknown/repeated approval still gets 204. Count deliveries, not acknowledgments.
function upstream(door, fault) {
  const pending = new Map(sessions.map(id => [id, new Map()]));
  const events = new Map();
  const wire = [], delivered = [];
  function respond(pathname, {method = 'GET', body}) {
    const [, id, action] = /^\/v1\/chat\/sessions\/([^/]+)(?:\/(.+))?$/.exec(pathname);
    const json = body && JSON.parse(body);
    wire.push([method, pathname, json]);
    if (!action) return Response.json({...detail(id), model_choice: json?.model_choice ?? null});
    const held = pending.get(id);
    if (action === 'messages') {
      const r = requests[prompts[sessions.indexOf(id)].indexOf(json.content)];
      const native = door === 'approval'
        ? {tool_name: 'Bash', input: {command: json.content}}
        : {tool_name: 'AskUserQuestion', input: {questions: [{question: json.content, options: ['Yes', 'No']}]}};
      const event = {kind: 'approval_requested', approval_id: r, native};
      held.set(r, event);
      events.set(id, event);
      return Response.json({accepted: true}, {status: 202});
    }
    if (action === 'events') {
      return new Response('event: runtime\ndata: ' + JSON.stringify(events.get(id)) + '\n\n',
        {headers: {'content-type': 'text/event-stream'}});
    }
    const ask = held.get(json.request_id);
    if (ask || fault === 'accept all') {
      if (fault !== 'twice') held.delete(json.request_id);
      const target = fault === 'misdirect' ? sessions.find(s => s !== id) : id;
      if (fault !== 'do nothing') {
        delivered.push([target, ask ? ask.approval_id : json.request_id, ask?.native.input, json.decision ?? json.answers]);
      }
    } else if (action === 'answer') {
      return Response.json({error: {code: 'not_found', message: 'No pending question'}}, {status: 404});
    }
    return new Response(null, {status: 204});
  }
  return {respond, wire, delivered};
}

// Broken approval doors, confined to the fixture. Both sessions are owned,
// so wrongGuard passes a guard-first scan and also a status check.
async function missingRequest({data}) {
  await requireOwnSessionFn(data.id);
  await bp(path(data.id) + '/approval', {method: 'POST', json: {decision: data.decision}});
  return {answered: true};
}

async function wrongGuard({data}) {
  await requireOwnSessionFn(data.other);
  await bp(path(data.id) + '/approval', {method: 'POST', json: {request_id: data.requestId, decision: data.decision}});
  return {answered: true};
}

async function answerOnly() {
  return {answered: true};
}

async function unguardedPost({data}) {
  await bp(path(data.id) + '/approval', {method: 'POST', json: {request_id: data.requestId, decision: data.decision}});
  return {answered: true};
}

const brokenDoors = new Map([
  ['missing R', missingRequest],
  ['wrong guard', wrongGuard],
  ['answered without guard or POST', answerOnly],
  ['POST without guard', unguardedPost],
]);

async function run(connect, door, trace, fault) {
  const {respond, wire, delivered} = upstream(door, fault);
  connect(respond);
  const cards = new Map();
  for (const [i, {send, s, r}] of trace.entries()) {
    const id = sessions[s], requestId = requests[r], content = prompts[s][r];
    const check = ['GET', path(id), undefined];
    wire.length = delivered.length = 0;
    if (send) {
      const key = 'message-' + i;
      const sent = await barkpark.send(id, content, undefined, key);
      assert.deepEqual(wire, [check, ['PATCH', path(id), {model_choice: 'opus'}], ['POST', path(id) + '/messages', {content}]], 'guard, model and message');
      assert.deepEqual(sent, {accepted: true, key});
      wire.length = 0;
      const request = new Request('https://app.invalid' + barkpark.events(id));
      assert.equal(new URL(request.url).pathname, '/api/chat/' + id + '/events', 'stream session');
      const stream = await handlers.GET({request, params: {id}});
      assert.deepEqual(wire, [check, ['GET', path(id) + '/events', undefined]], 'guard and stream');
      const event = JSON.parse(/^data: (.+)$/m.exec(await stream.text())[1]);
      assert.equal(event.kind, 'approval_requested');
      const card = askOf(event.approval_id, event.native.tool_name, event.native.input);
      assert.equal(card.id, requestId, 'request on the stream');
      cards.set(id + '/' + requestId, card);
      assert.deepEqual(delivered, [], 'sending alone cannot decide an ask');
      continue;
    }

    // The oracle reads only the attempted actions, never the stub's pending map.
    const history = trace.slice(0, i).filter(step => step.s === s && step.r === r);
    const pending = history.at(-1)?.send === true;
    const card = cards.get(id + '/' + requestId);
    // Only unsolicited and cross-session attempts may lack a local card.
    const replyTo = history.some(step => step.send) ? card.id : requestId;
    const decision = i % 2 ? 'allow' : 'deny';
    const answers = {[content]: i % 2 ? 'Yes' : 'No'};
    const approval = door === 'approval';
    const body = approval ? {request_id: requestId, decision} : {request_id: requestId, answers};
    let result;
    const brokenDoor = brokenDoors.get(fault);
    if (brokenDoor) {
      result = await brokenDoor({data: {id, other: sessions[1 - s], requestId: replyTo, decision}});
    } else if (approval) {
      result = await barkpark.answer(fault === 'constant session' ? sessions[0] : id, replyTo, decision);
    } else {
      const reply = barkpark.choose(id, replyTo, answers);
      if (pending) result = await reply;
      else await assert.rejects(reply, {status: 404, code: 'not_found'});
    }
    assert.ok(wire.length, 'no guard or POST on the wire');
    assert.deepEqual(wire[0], check, 'guarded session');
    assert.deepEqual(wire.slice(1), [['POST', path(id) + '/' + door, body]], 'answer on the wire');
    const input = approval ? {command: content} : {questions: [{question: content, options: ['Yes', 'No']}]};
    assert.deepEqual(delivered, pending ? [[id, requestId, input, approval ? decision : answers]] : [], 'host delivery');
    if (approval || pending) assert.deepEqual(result, {answered: true});
  }
}

const pairs = sessions.flatMap((_, s) => requests.map((_, r) => ({s, r})));
const sends = pairs.map(pair => ({...pair, send: true}));
const replies = pairs.map(pair => ({...pair, send: false}));

// Every length-three ordering. Issue each (S,R) at most once, but try answers
// before the ask, on another session, for another R and after consumption.
function* exhaustive(prefix = []) {
  if (prefix.length === 3) {
    yield prefix;
    return;
  }
  for (const step of [...sends, ...replies]) {
    if (!step.send || !prefix.includes(step)) yield* exhaustive([...prefix, step]);
  }
}

const seed = 0x20261220;
function* longer() {
  let state = seed;
  for (let n = 0; n < 32; n++) {
    const steps = [...sends, ...replies, ...replies];
    for (let i = steps.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((state / 2 ** 32) * (i + 1));
      [steps[i], steps[j]] = [steps[j], steps[i]];
    }
    yield steps;
  }
}

const show = trace => trace.map(({send, s, r}) => (send ? 'send' : 'reply') + '(' + 'AB'[s] + ',' + requests[r] + ')').join(' ');

// Rebuild the fixture on every replay. Keep deleting steps until no single
// deletion reproduces the same failed check.
async function verify(connect, door, trace, fault) {
  try {
    await run(connect, door, trace, fault);
  } catch (error) {
    for (let i = 0; i < trace.length; i++) {
      const shorter = trace.toSpliced(i, 1);
      try {
        await run(connect, door, shorter, fault);
      } catch (e) {
        if (e.name !== error.name || e.message.split('\n')[0] !== error.message.split('\n')[0]) continue;
        error = e;
        trace = shorter;
        i = -1;
      }
    }
    throw new Error(door + ' seed=0x' + seed.toString(16) + ' minimal trace: ' + show(trace) + '\n' + error.message, {cause: error});
  }
}

// Fixed regressions first. Each smallest witness must pass with the real doors and
// fail at the intended observation with only its fixture fault enabled.
const sendA = sends[0], replyA = replies[0], replyB = replies[2];
for (const [fault, check, trace] of [
  ['missing R', 'answer on the wire', [replyA]],
  ['misdirect', 'host delivery', [sendA, replyA]],
  ['twice', 'host delivery', [sendA, replyA, replyA]],
  ['wrong guard', 'guarded session', [replyA]],
  ['answered without guard or POST', 'no guard or POST on the wire', [replyA]],
  ['POST without guard', 'guarded session', [replyA]],
  ['do nothing', 'host delivery', [sendA, replyA]],
  ['accept all', 'host delivery', [replyA]],
  ['constant session', 'guarded session', [replyB]],
]) {
  test('rejects fixture: ' + fault + ' · ' + show(trace), async t => {
    const connect = await setup(t);
    await verify(connect, 'approval', trace);
    await assert.rejects(verify(connect, 'approval', trace, fault), error => {
      assert.equal(error.cause?.code, 'ERR_ASSERTION');
      assert.ok(error.message.includes('minimal trace: ' + show(trace) + '\n' + check), error.message);
      if (fault === 'POST without guard') {
        assert.deepEqual(error.cause.actual, ['POST', path(sessions[0]) + '/approval', {request_id: requests[0], decision: 'deny'}]);
      }
      t.diagnostic('RED ' + fault + ' · ' + check + ' · ' + show(trace));
      return true;
    });
  });
}

for (const door of ['approval', 'answer']) {
  test(door + ' keeps the guarded session and request through delivery', async t => {
    const connect = await setup(t);
    const short = [...exhaustive()], generated = [...longer()];
    assert.equal(short.length, 424);
    assert.equal(generated.length, 32);
    for (const trace of short) await verify(connect, door, trace);
    for (const [index, trace] of generated.entries()) {
      t.diagnostic(door + ' seed=0x' + seed.toString(16) + ' case=' + (index + 1));
      await verify(connect, door, trace);
    }
  });
}

test('a session no longer owned cannot send, open the stream or answer', async t => {
  const connect = await setup(t);
  const [id] = sessions;
  const calls = [];
  connect((pathname, {method}) => {
    calls.push([method, pathname]);
    return Response.json({...detail(id), archived_at: '2026-12-20T00:00:00Z'});
  });
  assert.deepEqual(await barkpark.send(id, 'message'), {failed: NOT_OWN, kept: true});
  await assert.rejects(handlers.GET({request: new Request('https://app.invalid'), params: {id}}), {status: 404});
  await assert.rejects(barkpark.answer(id, '1', 'allow'), {message: NOT_OWN});
  await assert.rejects(barkpark.choose(id, '1', {q: 'Yes'}), {message: NOT_OWN});
  assert.deepEqual(calls, Array(4).fill(['GET', path(id)]));
});
