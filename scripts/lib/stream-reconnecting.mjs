// A conversation stream that drops and has not opened again within 2 s says so on the conversation's
// line ('Reconnecting to the conversation…'), and the line goes on the next open. Before, a dropped
// stream showed nothing for up to half a minute of retries while replies went unheard.
// A drop that heals within 2 s says nothing. stub.refuseStreams: that many connects answer 404.
export async function streamReconnecting({ check, stub, ev, open, base, wait }) {
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const said = /^Reconnecting to the conversation… replies will show once it is back/;
  // Samples the line every 50 ms for ms: when Reconnecting first and last showed, and when the stream opened.
  const watch = async (refuse, ms) => {
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
    stub.refuseStreams = refuse; const r0 = stub.streamRefusals, n0 = stub.opened.length;
    const t0 = Date.now(); let first = null, last = null, openedAt = null;
    await open(`${base}/`);
    while (Date.now() - t0 < ms) {
      const l = await line(), t = Date.now() - t0;
      if (said.test(l ?? '')) { first ??= t; last = t; }
      if (openedAt === null && stub.opened.length > n0) openedAt = t;
      await wait(50);
    }
    stub.refuseStreams = 0;
    return { refused: stub.streamRefusals - r0, first, last, openedAt, end: await line() };
  };
  // Refused twice: tries at about 0, 1 and 3 s; the line shows at about 2 s and goes on the third open.
  const twice = await watch(2, 8000);
  check('with the stand-in refusing the conversation\'s stream twice, the line reads Reconnecting within 4 s and is gone within 2 s of the third open (control: two refusals, then one open)', twice.refused === 2 && twice.first !== null && twice.first < 4000 && twice.openedAt !== null && twice.first < twice.openedAt && twice.last - twice.openedAt < 2000 && !said.test(twice.end ?? ''), twice);
  // Refused once: the retry opens it at about 1 s, before the line's 2 s.
  const once = await watch(1, 5000);
  check('a conversation stream refused once and open again under 2 s never shows the Reconnecting line (control: one refusal, then one open)', once.refused === 1 && once.openedAt !== null && once.first === null && !said.test(once.end ?? ''), once);
}
