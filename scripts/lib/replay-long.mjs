// A long conversation opens in one go (app/src/chat/useConversation.ts: replayed rows are drawn once a
// frame, not one render of the whole transcript per row). 1,500 stored rows, user and bot in turn,
// each with its time: the last row's words are on screen within 2,000 ms of the stream opening, and
// no task in that time runs over 200 ms. Control: 50 rows open within the same bound.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
const LAST = 'the very last reply, zebra';
// Before the page's own code: notes when the conversation's stream opens, every long task, and the
// first frame whose last bubble holds the last row's words inside the window.
const WATCH = `(() => {
  const r = (window.__replay = { opened: null, seen: null, long: [] });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) r.long.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  const E = window.EventSource;
  window.EventSource = class extends E {
    constructor(u, o) {
      super(u, o);
      if (/\\/api\\/chat\\/[^/]+\\/events/.test(String(u))) this.addEventListener('open', () => { if (r.opened === null) r.opened = performance.now(); });
    }
  };
  const look = () => {
    if (r.seen !== null) return;
    const all = document.querySelectorAll('.bubble');
    const b = all[all.length - 1];
    if (r.opened !== null && b && b.textContent.includes(${JSON.stringify(LAST)})) {
      const x = b.getBoundingClientRect();
      if (x.height > 0 && x.bottom > 0 && x.top < innerHeight) return void (r.seen = performance.now());
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

export async function replayLong({ check, precondition, ev, open, base, until, stub, page }) {
  const rows = (n) => Array.from({ length: n }, (_, i) => ({
    seq: i + 1, role: i % 2 ? 'assistant' : 'user',
    source_markdown: i === n - 1 ? `${LAST} ${n}` : i % 2 ? `Reply ${i + 1}: here is **what** you asked about, in a few words.` : `Question ${i + 1}: what about this one?`,
    inserted_at: new Date(Date.UTC(2026, 10, 15, 10) + i * 30000).toISOString(),
  }));
  const opened = async (n) => {
    stub.rows = rows(n);
    await open(`${base}/`);
    await until(async () => (await ev(() => window.__replay?.seen ?? null)) !== null, 30000, `the last of ${n} rows on screen`).catch(() => {});
    const r = await ev(() => window.__replay ?? null);
    const count = await ev(() => document.querySelectorAll('.bubble').length);
    const ms = r?.opened != null && r?.seen != null ? Math.round(r.seen - r.opened) : null;
    const long = (r?.long ?? []).filter((t) => r.opened != null && t.at + t.ms > r.opened && (r.seen == null || t.at < r.seen)).map((t) => Math.round(t.ms));
    return { n, ms, count, long, opened: r?.opened ?? null };
  };
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    const small = await opened(50);
    precondition('the watch saw the conversation stream open and 50 stored rows drawn', small.opened !== null && small.count >= 50, small);
    check('control: 50 stored rows, the last row\'s words on screen within 2,000 ms of the stream opening, no task over 200 ms',
      small.ms !== null && small.ms <= 2000 && small.long.every((t) => t <= 200), small);
    const big = await opened(1500);
    check('1,500 alternating stored rows with times: the last row\'s words on screen within 2,000 ms of the stream opening, no task over 200 ms',
      big.ms !== null && big.ms <= 2000 && big.count >= 1500 && big.long.every((t) => t <= 200), big);
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
