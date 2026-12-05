// A long conversation opens at once (app/src/chat/useConversation.ts land/flush). Every stored row
// replays as its own message event when the stream opens; landed one by one, each was its own render
// of the whole transcript, so 1,500 rows took seconds, drawn row by row. They now land together, once
// per frame. 1,500 alternating stored rows with times: the last row's words are on screen within
// 2,000 ms of the stream opening, with no long task over 200 ms after it opened. Control: 50 rows,
// the same bound. Timed in the page (an init script): the conversation stream's open, each frame's
// look for the last row's words in view, and the long tasks the browser reports.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
const WATCH = `(() => {
  const w = (window.__replay = { opened: null, seen: null, tasks: [], last: null });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch {}
  const E = window.EventSource;
  window.EventSource = class extends E { constructor(u, o) { super(u, o); if (/\\/api\\/chat\\/[^/]+\\/events/.test(String(u))) this.addEventListener('open', () => { if (w.opened === null) w.opened = performance.now(); }); } };
  const texts = document.getElementsByClassName('bubble-text');
  const look = () => {
    if (w.seen !== null) return;
    const el = texts[texts.length - 1], box = el?.closest('.transcript');
    if (el && w.last && el.textContent.trim() === w.last && box) {
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.height > 0 && r.bottom > b.top && r.top < b.bottom && r.top < innerHeight) w.seen = performance.now();
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

export async function replayLong({ check, precondition, ev, open, base, until, stub, page }) {
  const start = Date.parse('2026-11-15T10:00:00Z');
  // Alternating, 30 s apart, with a 2 min gap every 100 rows (a time row there).
  const rowsOf = (n) => Array.from({ length: n }, (_, k) => {
    const seq = k + 1;
    return { seq, role: seq % 2 ? 'user' : 'assistant', source_markdown: `${seq % 2 ? 'question' : 'answer'} number ${seq} of ${n}`,
      inserted_at: new Date(start + k * 30000 + Math.floor(k / 100) * 120000).toISOString() };
  });
  const timed = async (n) => {
    const rows = rowsOf(n), last = rows.at(-1).source_markdown;
    stub.rows = rows;
    await page.send('Page.enable');
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH.replace('last: null', `last: ${JSON.stringify(last)}`) });
    try {
      await open(`${base}/`);
      await until(() => ev(() => window.__replay?.seen != null), 30000, `the last of ${n} rows on screen`).catch(() => {});
      const got = await ev(() => { const w = window.__replay ?? {}; return { opened: w.opened ?? null, seen: w.seen ?? null, tasks: w.tasks ?? [], bubbles: document.querySelectorAll('.transcript .bubble').length }; });
      const after = got.opened === null ? [] : got.tasks.filter(([at]) => at >= got.opened);
      return { n, bubbles: got.bubbles, opened: got.opened, ms: got.opened !== null && got.seen !== null ? Math.round(got.seen - got.opened) : null, longest: after.reduce((m, [, d]) => Math.max(m, d), 0), longTasks: after };
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
  };

  const small = await timed(50);
  precondition('the live page shows the 50 stored rows and the watch saw its stream open', small.bubbles === 50 && small.opened !== null, small);
  check('control: 50 stored rows, the last row\'s words on screen within 2,000 ms of the stream opening, no long task over 200 ms',
    small.ms !== null && small.ms <= 2000 && small.longest <= 200, small);
  const big = await timed(1500);
  check('1,500 alternating stored rows with times: the last row\'s words on screen within 2,000 ms of the stream opening, no long task over 200 ms',
    big.bubbles === 1500 && big.ms !== null && big.ms <= 2000 && big.longest <= 200, big);
  stub.rows = [];
}
