// A long conversation opens at once (app/src/chat/useConversation.ts gathers the stored rows a stream
// replays and draws them once a frame): 1,500 alternating stored rows with times, and the last row's
// words are on screen within 2,000 ms of the conversation's stream opening, with no long task over
// 200 ms meanwhile. Control: 50 rows within the same bound. A probe put in the page before it loads
// times the stream's open, each frame's look at the last bubble, and the long tasks.
// Run inside the stand-in's open conversation (behaviour.mjs), as jump-latest.

const BOUND = 2000;
const LONG = 200;

const probe = (words) => `(() => {
  const p = window.__replay = { opened: null, seen: null, long: [] };
  const ES = window.EventSource;
  window.EventSource = class extends ES {
    constructor(url, o) {
      super(url, o);
      if (/\\/api\\/chat\\/[^/]+\\/events/.test(String(url))) this.addEventListener('open', () => { if (p.opened === null) p.opened = performance.now(); });
    }
  };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) p.long.push({ start: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  const look = () => {
    if (p.opened !== null && p.seen === null) {
      const all = document.querySelectorAll('.bubble'), last = all[all.length - 1], box = document.querySelector('.transcript');
      if (last && box && last.textContent.includes(${JSON.stringify(words)})) {
        const r = last.getBoundingClientRect(), b = box.getBoundingClientRect();
        if (r.bottom > b.top && r.top < b.bottom) p.seen = performance.now();
      }
    }
    if (p.seen === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})()`;

export async function replayLong({ check, precondition, ev, open, base, page, until, wait, stub }) {
  const run = async (n) => {
    const words = `Stored row ${n} of ${n}, the newest`;
    const t0 = Date.parse('2026-11-01T09:00:00Z');
    stub.fleet = null;
    stub.rows = Array.from({ length: n }, (_, i) => ({
      seq: i + 1, role: i % 2 ? 'assistant' : 'user', inserted_at: new Date(t0 + i * 60000).toISOString(),
      source_markdown: i === n - 1 ? words : `Stored row ${i + 1}: a few words of an old turn, enough to wrap the column once.`,
    }));
    await page.send('Page.enable');
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: probe(words) });
    await open(`${base}/`);
    await until(async () => (await ev(() => window.__replay?.seen ?? null)) !== null, 15000, `the last of ${n} stored rows`).catch(() => {});
    await wait(300);
    const got = await ev(() => {
      const p = window.__replay;
      if (!p) return null;
      const long = p.long.filter((t) => p.opened !== null && t.start >= p.opened).map((t) => Math.round(t.ms));
      return { opened: p.opened !== null, ms: p.seen !== null && p.opened !== null ? Math.round(p.seen - p.opened) : null, longest: long.length ? Math.max(...long) : 0, bubbles: document.querySelectorAll('.bubble').length };
    });
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return got;
  };

  const few = await run(50);
  precondition('the probe saw the conversation stream open', !!few?.opened, few);
  check(`control: 50 stored rows open with the last row's words on screen within ${BOUND} ms of the stream opening`, !!few && few.ms !== null && few.ms <= BOUND && few.bubbles >= 50, few);
  const many = await run(1500);
  check(`1,500 alternating stored rows with times: the last row's words are on screen within ${BOUND} ms of the stream opening, with no long task over ${LONG} ms`,
    !!many && many.ms !== null && many.ms <= BOUND && many.longest <= LONG && many.bubbles >= 1500, many);
  stub.rows = [];
}
