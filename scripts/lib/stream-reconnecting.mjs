// A conversation stream that dropped and has not opened again within 2 s: the conversation's line says
// it is reconnecting, and the line goes on the next open. Before, a dropped stream showed nothing for up
// to half a minute of retries, and the person learned it only when a send failed.
// A drop that heals within 2 s says nothing. A run failure's line shown before the drop is back after the
// open (before, Reconnecting covered it and the open left the line empty).
// Uses stub.refuseStreams (404s, counted in streamRefusals), stub.opened and stub.streams.
import { askHere } from './send-again.mjs';

export async function streamReconnecting(options) {
  // The following picture rule starts with no sends. Keep these sends and
  // their counts together for the whole rule, including across reconnects.
  const { stub } = options;
  const was = { rows: stub.rows, fleet: stub.fleet, refuseStreams: stub.refuseStreams, sent: stub.sent, to: stub.to, keyed: stub.keyed, idem: stub.idem };
  try {
    Object.assign(stub, { sent: [], to: [], keyed: [], idem: new Map() });
    await reconnect(options);
  } finally { Object.assign(stub, was); }
}

async function reconnect(options) {
  const { check, stub, ev, open, base, wait, until } = options;
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const reconnecting = async () => /^Reconnecting to the conversation/.test((await line()) ?? '');
  // Polled every 20 ms: the bounds are seconds.
  const poll = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return Date.now(); await wait(20); } return null; };
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
  // Refused twice: refused at once, again after 1 s, opened after 2 s more (about 3 s in).
  stub.refuseStreams = 2; const r0 = stub.streamRefusals, o0 = stub.opened.length;
  await open(`${base}/`);
  const t0 = await poll(() => stub.streamRefusals > r0, 10000);
  const shownAt = t0 && (await poll(reconnecting, 4000));
  const openedAt = await poll(() => stub.opened.length > o0, 10000);
  const goneAt = openedAt && (await poll(async () => !(await reconnecting()), 2000));
  const twice = { refused: stub.streamRefusals - r0, shownMs: shownAt && t0 ? shownAt - t0 : null, shownBeforeOpen: !!(shownAt && openedAt && shownAt < openedAt), goneMs: goneAt && openedAt ? goneAt - openedAt : null, line: await line() };
  stub.refuseStreams = 0;
  check('with the stand-in refusing the conversation\'s stream twice, the line reads Reconnecting within 4 s and is gone within 2 s of the third open (control: exactly two connects refused, the line shown before the open)', twice.refused === 2 && twice.shownMs !== null && twice.shownMs < 4000 && twice.shownBeforeOpen && twice.goneMs !== null && twice.goneMs < 2000 && twice.line === null, twice);
  // Control: one refusal, healed by the retry 1 s later, never shows the line.
  stub.refuseStreams = 1; const r1 = stub.streamRefusals, o1 = stub.opened.length;
  await open(`${base}/`);
  let seen = false;
  const t1 = await poll(() => stub.streamRefusals > r1, 10000);
  const openedAt1 = await poll(async () => ((seen ||= await reconnecting()), stub.opened.length > o1), 10000);
  await poll(async () => ((seen ||= await reconnecting()), false), 2500);
  const once = { refused: stub.streamRefusals - r1, healedMs: t1 && openedAt1 ? openedAt1 - t1 : null, seen, line: await line() };
  stub.refuseStreams = 0;
  check('a conversation stream refused once and opened again under 2 s never shows the Reconnecting line (control: exactly one connect refused, the open came under 2 s after it)', once.refused === 1 && once.healedMs !== null && once.healedMs < 2000 && !once.seen && once.line === null, once);
  const retry = () => ev(() => !!document.querySelector('.chat-error .chat-retry'));
  const messages = () => ev(() => [...document.querySelectorAll('.bubble .bubble-text')].map((x) => x.textContent));
  const fail = (stream, error) => {
    for (const event of [{ kind: 'turn_started' }, { kind: 'turn_failed', error }]) {
      stream.write(`event: runtime\ndata: ${JSON.stringify(event)}\n\n`);
    }
  };
  const a = 'are you there';
  await until(async () => (await messages()).join() === a, 10000, 'the question from history');
  fail(stub.streams.at(-1), 'The phone turn failed');
  await until(async () => /phone turn failed/.test(await line()), 10000, 'the phone failure');
  const phone = { line: await line(), retry: await retry(), posts: stub.keyed.length };
  check('a question from history alone cannot identify the failed phone turn', !phone.retry && /phone turn failed/.test(phone.line) && phone.posts === 0, phone);

  // A fresh page hearing the middle of an answer has the one unanswered question.
  const question = 'What did you find?', opening = stub.opened.length;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: question, metadata: {} }];
  stub.fleet = 'working';
  await open(`${base}/`);
  await until(async () => stub.opened.length > opening && (await messages()).join() === question, 10000, 'the unanswered question on the new page');
  const answering = stub.streams.at(-1);
  for (const event of [{ kind: 'text_delta', native: { delta: 'The end' } }, { kind: 'turn_failed', error: 'Failed after returning' }]) {
    answering.write(`event: runtime\ndata: ${JSON.stringify(event)}\n\n`);
  }
  await until(async () => /Failed after returning.*Send again/.test(await line()), 10000, 'Send again on the failure after returning');
  const returned = { line: await line(), retry: await retry(), posts: stub.keyed.length };
  check('returning mid-answer with one unanswered question restores Send again without a post',
    returned.retry && /Failed after returning.*Send again/.test(returned.line) && returned.posts === 0, returned);

  // A run failure on screen, then the stream drops and is refused twice: Reconnecting covers the failure,
  // and the open puts the failure back. The first case above is the control: no line before, none after.
  stub.fleet = 'idle';
  const localFailure = async () => {
    const start = stub.opened.length;
    stub.rows = [];
    await open(`${base}/`);
    await until(() => stub.opened.length > start && stub.streams.length > 0, 10000, 'the fresh stream');
    await askHere(options, a);
    stub.rows = [{ seq: 1, role: 'user', source_markdown: a }];
    const stream = stub.streams.at(-1);
    if ((await messages()).join() !== a || !stream) throw new Error('The first message must be visible on its own stream before the failure');
    fail(stream, 'The model gave up on purpose');
    return stream;
  };
  const sent = stub.keyed.length + 1;
  await localFailure();
  const failed = await poll(async () => /gave up on purpose/.test((await line()) ?? ''), 3000);
  const before = await line();
  const offered = await retry();
  stub.refuseStreams = 2; const r2 = stub.streamRefusals, o2 = stub.opened.length;
  stub.streams.forEach((r) => r.destroy());
  const coveredAt = failed && (await poll(reconnecting, 6000));
  const openedAt2 = await poll(() => stub.opened.length > o2, 10000);
  const backAt = openedAt2 && (await poll(async () => (await line()) === before && await retry(), 2000));
  const kept = { before, offered, retry: await retry(), requests: stub.keyed.length - sent, refused: stub.streamRefusals - r2, covered: !!coveredAt, coveredBeforeOpen: !!(coveredAt && openedAt2 && coveredAt < openedAt2), backMs: backAt && openedAt2 ? backAt - openedAt2 : null, line: await line() };
  stub.refuseStreams = 0;
  check('a run failure line shown before the conversation stream drops and is refused twice reads the same within 2 s of the open (Reconnecting covered it before the open; control: the first case, with no line before, ends with none)', !!failed && /gave up on purpose/.test(kept.before ?? '') && kept.refused === 2 && kept.coveredBeforeOpen && kept.backMs !== null && kept.line === kept.before, kept);
  check('unchanged history restores Send again and makes no request', kept.offered && kept.retry && kept.requests === 0, kept);

  // No live turn_started after the drop. Only the replay tells us that a different
  // user message took the place of the failed one. An assistant row alone cannot.
  for (const next of [null, 'from another device', a]) {
    const reply = next ? 'the newer answer' : 'part of the first answer';
    const requests = stub.keyed.length + 1;
    const stream = await localFailure();
    const had = await poll(async () => /gave up on purpose/.test(await line()) && await retry(), 3000);
    const count = stub.opened.length;
    stub.slow.add(stream.sid);
    let covered;
    try {
      stream.destroy();
      covered = await poll(reconnecting, 6000);
      if (next) stub.rows.push({ seq: 2, role: 'user', source_markdown: next });
      stub.rows.push({ seq: next ? 3 : 2, role: 'assistant', source_markdown: reply });
    } finally { stub.slow.delete(stream.sid); }
    const expected = next ? [a, next, reply] : [a, reply];
    const complete = await poll(async () => stub.opened.length > count && JSON.stringify(await messages()) === JSON.stringify(expected), 10000);
    const correct = async () => next ? !(await line()) && !await retry() : /gave up on purpose/.test(await line()) && await retry();
    const settled = await poll(correct, 3000);
    const after = { had, covered, complete, messages: await messages(), line: await line(), retry: await retry(), requests: stub.keyed.length - requests };
    console.log('  Same history and replay with more rows', { unchanged: kept, after });
    check(next ? `a later user row (${next === a ? 'same words' : 'new words'}) retires the failure and Send again without a request` : 'a partial answer with no later user message keeps the failure and Send again',
      !!had && !!covered && !!complete && !!settled && after.requests === 0, { unchanged: kept, after });
  }
}
