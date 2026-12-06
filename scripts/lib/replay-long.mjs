// A long conversation opens at once (app/src/chat/useConversation.ts land(), `later`): every stored row
// replayed on a stream open was its own setBubbles and its own render of the whole transcript, so 1,500
// rows took a render each, roughly cubic in the conversation's length. Now the rows heard in a frame are
// drawn together. Ada's 1,500 alternating stored rows, each with its time: the last row's words are on
// screen within 2,000 ms of her stream opening, and no long task over 200 ms runs meanwhile. Control:
// 50 rows open within the same bound. Read on the live page; the clock and the long tasks are the page's
// own (a script on every new document watches the conversation's EventSource and a longtask observer).
const BOUND = 2000;
const LONGEST = 200;

const WATCH = `(() => {
  const r = (window.__replayLong = { opened: null, seen: null, long: [] });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) r.long.push({ start: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  // The last row's words are on screen: the transcript's last bubble reads Stored row N of N and is inside the transcript's box.
  const look = () => {
    const el = document.querySelector('.transcript');
    const all = el ? el.querySelectorAll('.bubble') : [];
    const b = all[all.length - 1];
    if (b && /Stored row (\\d+) of \\1:/.test(b.textContent)) {
      const t = el.getBoundingClientRect(), x = b.getBoundingClientRect();
      if (x.height > 0 && x.bottom > t.top && x.top < t.bottom) return void (r.seen = performance.now());
    }
    requestAnimationFrame(look);
  };
  const E = window.EventSource;
  window.EventSource = class extends E {
    constructor(u, o) {
      super(u, o);
      if (/\\/api\\/chat\\/[^/]+\\/events/.test(String(u))) this.addEventListener('open', () => { if (r.opened === null) { r.opened = performance.now(); requestAnimationFrame(look); } });
    }
  };
})();`;

export async function replayLong({ check, precondition, ev, open, base, until, wait, page, stub, first }) {
  const kept = stub.rowsBy.get(first.session);
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', inserted_at: new Date(Date.UTC(2026, 10, 1, 9) + i * 60000).toISOString(), source_markdown: `Stored row ${i + 1} of ${n}: a line of words for the transcript.` }));
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    const opened = async (n) => {
      stub.rowsBy.set(first.session, rows(n));
      await open(`${base}/?bot=${first.id}`);
      await until(async () => (await ev(() => window.__replayLong?.seen ?? null)) !== null, 20000, `the last of ${n} rows on screen`).catch(() => {});
      await wait(300);
      const r = await ev(() => window.__replayLong ?? null);
      const bubbles = await ev(() => document.querySelectorAll('.transcript .bubble').length);
      const ms = r?.opened != null && r?.seen != null ? Math.round(r.seen - r.opened) : null;
      const long = (r?.long ?? []).filter((t) => r?.opened != null && t.start + t.ms > r.opened && (r.seen == null || t.start < r.seen));
      return { n, bubbles, ms, longest: long.reduce((m, t) => Math.max(m, t.ms), 0), long: long.slice(0, 10), opened: r?.opened ?? null };
    };

    const control = await opened(50);
    precondition(`${first.name}'s 50 stored rows show, with the page's watch on her stream`, !!control.opened && control.bubbles >= 50, control);
    check(`control: 50 alternating stored rows with times: the last row's words are visible within ${BOUND} ms of the stream opening`, control.ms !== null && control.ms <= BOUND, control);

    const long = await opened(1500);
    precondition(`${first.name}'s 1,500 stored rows show, with the page's watch on her stream`, !!long.opened && long.bubbles >= 1500, long);
    check(`1,500 alternating stored rows with times: the last row's words are visible within ${BOUND} ms of the stream opening, with no long task over ${LONGEST} ms`,
      long.ms !== null && long.ms <= BOUND && long.longest <= LONGEST, long);
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rowsBy.set(first.session, kept);
  }
}
