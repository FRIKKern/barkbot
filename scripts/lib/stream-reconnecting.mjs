// A conversation stream that dropped and has not opened again within 2 s: the conversation's line says
// it is reconnecting, and the line goes on the next open. Before, a dropped stream showed nothing for up
// to half a minute of retries, and the person learned it only when a send failed.
// A drop that heals within 2 s says nothing. Uses stub.refuseStreams (404s, counted in streamRefusals) and stub.opened.
export async function streamReconnecting({ check, stub, ev, open, base, wait }) {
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
}
