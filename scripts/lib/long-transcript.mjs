// A new message in a long conversation lands without a long freeze: Transcript.tsx draws a row again
// only when its bubble or its corners change (and finds each row's earlier timed row in one pass), and
// Activity's Turns words the times on show only (chat/turns.ts whenOf), not every message's.
// 2,000 stored rows, 1,000 of them replies with a ts fence: after load, a sent message lands with no
// task over 50 ms. Control: the first load records a long task, so the observer works.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
const SENT = 'one more thing, walrus';
// Before the page's own code: every long task, with its start and length.
const WATCH = `(() => {
  const r = (window.__long = { on: false, tasks: [] });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) r.tasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); r.on = true; } catch {}
})();`;

export async function longTranscript({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const N = 2000;
  stub.rows = Array.from({ length: N }, (_, i) => ({
    seq: i + 1, role: i % 2 ? 'assistant' : 'user',
    source_markdown: i % 2
      ? `Reply ${i + 1}: here is the **code** you asked about.\n\n\`\`\`ts\nexport const add${i} = (a: number, b: number): number => a + b // ${i}\nconst seen = new Map<string, number>([['row', ${i}]])\n\`\`\`\n\nThat is all.`
      : `Question ${i + 1}: what about this one?`,
    inserted_at: new Date(Date.UTC(2026, 10, 15, 10) + i * 30000).toISOString(),
  }));
  const bubbles = () => ev(() => document.querySelectorAll('.bubble').length);
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    await open(`${base}/`);
    await until(async () => (await bubbles()) >= N, 60000, `${N} stored rows drawn`).catch(() => {});
    await wait(1500);
    const loaded = await ev(() => ({ on: window.__long?.on ?? false, tasks: (window.__long?.tasks ?? []).map((t) => Math.round(t.ms)), code: document.querySelectorAll('.bubble pre').length }));
    const count = await bubbles();
    precondition(`the page drew ${N} stored rows, 1,000 with a code block, under a long-task observer`, loaded.on && count >= N && loaded.code >= N / 2, { count, ...loaded });
    check(`control: the first load of ${N} rows records a long task, so the observer sees one`, loaded.tasks.some((t) => t > 50), loaded);
    const from = await ev(() => performance.now());
    await ev(() => document.querySelector('.prompt').focus());
    await page.send('Input.insertText', { text: SENT });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    const landed = (s) => [...document.querySelectorAll('.bubble[data-role="user"]')].some((b) => b.textContent.includes(s));
    await until(async () => ev(landed, SENT), 10000, 'the sent message').catch(() => {});
    await wait(1000);
    const sent = await ev((f, s) => ({
      landed: [...document.querySelectorAll('.bubble[data-role="user"]')].some((b) => b.textContent.includes(s)),
      long: (window.__long?.tasks ?? []).filter((t) => t.at + t.ms > f).map((t) => Math.round(t.ms)),
    }), from, SENT);
    check(`${N} rows, 1,000 replies with a ts fence: a sent message lands with no task over 50 ms`, sent.landed && sent.long.every((t) => t <= 50), sent);
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
