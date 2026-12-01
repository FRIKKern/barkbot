// A conversation stream that drops and is not open again within 2 s: the conversation's line says
// it is reconnecting, and the line goes when the stream opens again. A drop healed sooner says nothing.
// stub.opened grows only when a connect is answered with a stream.
// stub.refuseStreams: that many connects answer 404; the page retries after 1 s, then 2 s, so two refusals
// keep the stream down about 3 s and one keeps it down about 1 s.
export async function streamReconnecting({ check, stub, ev, open, base, until, wait }) {
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const said = (t) => /Reconnecting to the conversation/.test(t ?? '');
  // Watches the line every 50 ms until `ms` after the stream has opened again.
  const watch = async (refusals, ms) => {
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
    stub.refuseStreams = refusals; const r0 = stub.streamRefusals, n0 = stub.opened.length;
    await open(`${base}/`);
    await until(() => stub.streamRefusals > r0, 10000, 'the first refused connect').catch(() => {});
    const t0 = Date.now(); let shownAt = null, openAt = null, goneAt = null;
    while (Date.now() - t0 < 12000) {
      const l = await line(), t = Date.now() - t0;
      if (said(l) && shownAt === null) shownAt = t;
      if (openAt === null && stub.opened.length > n0) openAt = t;
      if (openAt !== null && shownAt !== null && goneAt === null && !said(l)) goneAt = t;
      if (openAt !== null && t - openAt > ms) break;
      await wait(50);
    }
    stub.refuseStreams = 0;
    return { refused: stub.streamRefusals - r0, shownAt, openAt, goneAt, last: await line() };
  };
  const twice = await watch(2, 2500);
  check('with the stand-in refusing the conversation\'s stream twice, the line reads Reconnecting within 4 s and is gone within 2 s of the third open (control: exactly two connects refused, then one opened)', twice.refused === 2 && twice.shownAt !== null && twice.shownAt < 4000 && twice.openAt !== null && twice.goneAt !== null && twice.goneAt - twice.openAt < 2000 && !said(twice.last), twice);
  const once = await watch(1, 2500);
  check('a conversation stream refused once and open again within 2 s never says Reconnecting (control: exactly one connect refused, then one opened)', once.refused === 1 && once.openAt !== null && once.openAt < 2000 && once.shownAt === null && !said(once.last), once);
}
