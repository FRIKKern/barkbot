// A long conversation opens with its newest message on screen within 2 s of its stream opening, and
// no long task over 200 ms on the way: the stored rows, one event each, are put on the transcript
// once a frame (app/src/chat/useConversation.ts land), not one render of the whole transcript per
// row. 1,500 alternating stored rows with times; control: 50 rows open within the same bound.
// A probe goes in before the page loads: when the conversation's stream opened, every long task, and
// the first frame the last row's words are on screen. Run inside the stand-in's open conversation
// (behaviour.mjs, the stored-rows section).
const PROBE = `(() => {
  window.__replay = { opened: null, seen: null, tasks: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__replay.tasks.push({ start: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  const Real = window.EventSource;
  window.EventSource = class extends Real {
    constructor(url, o) {
      super(url, o);
      if (/\\/api\\/chat\\/[^/]+\\/events/.test(String(url))) this.addEventListener('open', () => { window.__replay.opened ??= performance.now(); });
    }
  };
  const look = () => {
    const r = window.__replay;
    const all = document.querySelectorAll('.transcript .bubble .bubble-text');
    const last = all[all.length - 1];
    if (last && /^the newest message of \\d+$/.test(last.textContent.trim())) {
      const b = last.getBoundingClientRect();
      if (b.bottom > 0 && b.top < window.innerHeight && b.height > 0) { r.seen = performance.now(); return; }
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

export async function replayLong({ check, precondition, ev, open, base, until, wait, stub, page }) {
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
  const start = Date.parse('2026-11-01T09:00:00Z');
  const rows = (n) => Array.from({ length: n }, (_, i) => ({
    seq: i + 1, role: i % 2 ? 'assistant' : 'user', inserted_at: new Date(start + i * 30_000).toISOString(),
    source_markdown: i === n - 1 ? `the newest message of ${n}` : `${i % 2 ? 'A reply' : 'A question'}, row ${i + 1} of ${n}, with a few words more so it reads like a turn.`,
  }));
  const run = async (n) => {
    stub.rows = rows(n);
    await open(`${base}/`);
    await until(async () => (await ev(() => window.__replay?.seen ?? null)) !== null, 30000, `the newest of ${n} rows on screen`).catch(() => {});
    await wait(300);
    const r = await ev(() => window.__replay ?? null);
    const opened = r?.opened ?? null, seen = r?.seen ?? null;
    const during = (r?.tasks ?? []).filter((t) => opened !== null && t.start + t.ms >= opened && (seen === null || t.start <= seen + 300));
    return { n, opened, seen, ms: opened !== null && seen !== null ? Math.round(seen - opened) : null, longest: Math.round(Math.max(0, ...during.map((t) => t.ms))), tasks: during.length };
  };
  try {
    const few = await run(50);
    const many = await run(1500);
    precondition('the probe saw the conversation\'s stream open and the newest row on screen, for 50 and for 1,500 rows', few.ms !== null && many.ms !== null, { few, many });
    check('1,500 alternating stored rows with times: the last row\'s words are visible within 2,000 ms of the stream opening with no long task over 200 ms; control: 50 rows open within the same bound',
      many.ms <= 2000 && many.longest <= 200 && few.ms <= 2000 && few.longest <= 200, { few, many });
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
