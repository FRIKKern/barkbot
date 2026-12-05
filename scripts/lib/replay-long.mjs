// A long conversation opens at once (useConversation.ts). A stream opening replays every stored row,
// and each row was its own setBubbles: the whole transcript drawn again per row, so 1,500 rows took
// far longer than 2 s to show the newest. Now the rows are handed over once a frame.
// A stand-in script put in before the page loads notes when the conversation's stream opens, when the
// last row's words are first on screen (checked each frame), and every long task (PerformanceObserver).
// Control: 50 rows open within the same bound, so the bound holds on this machine at all.
const hook = (want) => `(() => {
  const r = window.__replay = { opened: null, shown: null, long: [] };
  const ES = window.EventSource;
  window.EventSource = class extends ES {
    constructor(u, o) {
      super(u, o);
      if (/\\/api\\/chat\\/[^/]+\\/events/.test(String(u))) this.addEventListener('open', () => { if (r.opened === null) r.opened = performance.now(); });
    }
  };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) r.long.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch { r.long = null; }
  const want = ${JSON.stringify(want)};
  const look = () => {
    if (r.opened !== null && r.shown === null) {
      const all = document.querySelectorAll('.bubble[data-role]'), b = all[all.length - 1];
      const q = b && b.textContent.includes(want) ? b.getBoundingClientRect() : null;
      if (q && q.height > 0 && q.bottom > 0 && q.top < innerHeight) r.shown = performance.now();
    }
    if (r.shown === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;
const BOUND = 2000, LONG = 200;

// n alternating rows, a minute apart; the last one (a reply) ends with `want`.
const rowsOf = (n, want) => Array.from({ length: n }, (_, i) => ({
  seq: i + 1,
  role: i % 2 ? 'assistant' : 'user',
  source_markdown: i === n - 1 ? `Reply ${(i + 1) / 2}, ${want}` : i % 2 ? `Reply ${(i + 1) / 2} of ${n / 2}, with a few words.` : `Ask ${i / 2 + 1}`,
  inserted_at: new Date(Date.UTC(2026, 10, 1) + i * 60000).toISOString(),
}));

export async function replayLong({ check, precondition, stub, ev, open, base, until, wait, page, bot: { name, id, sid } }) {
  const rows0 = stub.rowsBy.get(sid);
  await page.send('Page.enable');
  // Opens Ada's conversation with n stored rows and reads what the stand-in noted.
  const run = async (n) => {
    const want = `the newest of ${n} rows`;
    stub.rowsBy.set(sid, rowsOf(n, want));
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: hook(want) });
    try {
      await open(`${base}/?bot=${id}`);
      await until(async () => (await ev(() => window.__replay?.shown ?? null)) !== null, 15000, `the last of ${n} rows on screen`).catch(() => {});
      await wait(300);
      const r = await ev(() => window.__replay ?? null);
      const opened = r?.opened ?? null, shown = r?.shown ?? null;
      // Long tasks that ran between the stream opening and the last row showing.
      const long = r?.long ? r.long.filter((t) => t.at + t.ms > opened && (shown === null || t.at < shown)).map((t) => Math.round(t.ms)) : null;
      return { rows: n, opened: opened !== null, ms: opened !== null && shown !== null ? Math.round(shown - opened) : null, longest: long ? Math.max(0, ...long) : null, long };
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
  };
  try {
    const small = await run(50);
    precondition(`the stand-in saw ${name}'s conversation stream open and the browser reports long tasks`, small.opened && small.long !== null, small);
    const big = await run(1500);
    check(`1,500 alternating stored rows with times: the last row's words are visible within ${BOUND} ms of the stream opening with no long task over ${LONG} ms`, big.ms !== null && big.ms <= BOUND && big.longest <= LONG, big);
    check(`control: 50 rows open within the same bound (${BOUND} ms, no long task over ${LONG} ms)`, small.ms !== null && small.ms <= BOUND && small.longest <= LONG, small);
  } finally {
    if (rows0 === undefined) stub.rowsBy.delete(sid); else stub.rowsBy.set(sid, rows0);
  }
}
