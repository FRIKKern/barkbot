// A conversation stream Barkpark drops (a deploy, a reset link) mid-way. EventSource opens it again by
// itself, after the stream's retry time, with the last event's id as Last-Event-ID. The route's first
// bytes say retry: 1000, so it opens again about 1 s later; before, the browser's default, about 3 s.
// stub.lastIds: the Last-Event-ID each conversation stream connect carried, beside stub.opened.
export async function streamRetry({ check, stub, ev, open, base, until, wait }) {
  const said = (t) => ev((x) => [...document.querySelectorAll('.bubble')].some((b) => b.textContent.includes(x)), t);
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }, { seq: 2, role: 'assistant', source_markdown: 'Right here.', metadata: {} }];
  await open(`${base}/`);
  await until(async () => stub.streams.length > 0 && (await said('Right here.')), 15000, 'the conversation with its rows').catch(() => {}); await wait(500);
  const n0 = stub.opened.length, l0 = (stub.lastIds ?? []).length, sid = stub.opened.at(-1), before = { streams: stub.streams.length, rows: await said('Right here.') };
  const t0 = Date.now();
  stub.streams.forEach((r) => r.destroy());
  // Polled every 10 ms, not with until's step: the bound is 1.6 s and the old wait was about 3 s.
  while (stub.opened.length === n0 && Date.now() - t0 < 6000) await wait(10);
  const ms = Date.now() - t0, again = stub.opened.slice(n0), ids = (stub.lastIds ?? []).slice(l0);
  await wait(300);
  const got = { before, ms, again, ids, sid };
  check('with the open conversation\'s upstream socket destroyed by the stand-in, the page opens the stream again within 1.6 s, with its last row\'s id as Last-Event-ID (control: one open stream with its rows before)', before.streams >= 1 && before.rows && again.length >= 1 && again[0] === sid && ids[0] === '2' && ms < 1600, got);
}
