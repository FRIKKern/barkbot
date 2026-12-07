// A new message in a 2,000-row conversation lands without a long freeze. Transcript.tsx keeps
// unchanged rows and skips layout of distant content (transcript.css). Activity's folded Turns
// card (Turns.tsx, turns.ts) formats only the five shown. Exercise both on a synthetic history
// with time dividers and code fences. Keep the earlier 50 ms budget for every task while the send lands.
// Run inside the stand-in's open conversation (behaviour.mjs).
const ROWS = 2000;
const LIMIT = 50;
const WORDS = 'one more line at the end';
const T0 = Date.parse('2026-11-20T08:00:00Z');

// Start before the page loads and clear the records just before measuring the send.
const WATCH = `window.__long = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch {}`;

export async function longTranscript({ check, precondition, ev, open, base, until, wait, stub, page, key }) {
  stub.fleet = null;
  // A minute apart, with a two-hour gap every 100 rows, so time rows part the conversation too.
  stub.rows = Array.from({ length: ROWS }, (_, i) => ({
    seq: i + 1,
    role: i % 2 ? 'assistant' : 'user',
    inserted_at: new Date(T0 + i * 60000 + Math.floor(i / 100) * 7200000).toISOString(),
    source_markdown: i % 2
      ? `Reply ${i + 1}: **here** is the \`step\` you asked for.\n\n\`\`\`ts\nexport function step${i}(n: number): string {\n  const out = [n, n * 2].map((x) => \`v\${x}\`)\n  return out.join(', ') // ${i}\n}\n\`\`\`\n\nThat should do it.`
      : `Question ${i + 1}: how would this read at https://example.com/${i + 1}?`,
  }));
  await page.send('Page.enable'); // without it the watch never runs on the new page (turn-live.mjs)
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= ROWS && stub.streams.length > 0, 60000, 'the 2,000 stored rows').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await wait(1500);
    const loaded = await ev(() => ({
      bubbles: document.querySelectorAll('.bubble').length,
      times: document.querySelectorAll('.time-later').length,
      code: document.querySelectorAll('.bubble pre').length,
      shownTurns: document.querySelectorAll('aside.details button.turn').length,
      more: document.querySelector('aside.details .turns-more')?.textContent.trim(),
      watch: Array.isArray(window.__long),
    }));
    precondition('2,000 stored rows are drawn, each reply with its code block, parted by time rows, and the stand-in stream is open',
      loaded.bubbles === ROWS && loaded.code === ROWS / 2 && loaded.times > 0 && loaded.watch && stub.streams.length > 0, loaded);
    check('Activity shows five turns and counts the rest', loaded.shownTurns === 5 && loaded.more === 'Show 995 more turns', loaded);
    const first = () => ev(() => {
      const row = document.querySelector('.transcript [data-key="seq-1"]');
      const offset = row?.getBoundingClientRect().top - row?.closest('.transcript').getBoundingClientRect().top;
      return {
        drawn: row?.querySelector('.bubble-text')?.checkVisibility({ contentVisibilityAuto: true }),
        focused: row === document.activeElement,
        inView: offset >= 0 && offset < row.closest('.transcript').clientHeight,
      };
    });
    const far = await first();
    check('the first message is outside layout while the transcript is at its end', far.drawn === false, far);

    // Replay is now drawn over several frames, so use a known long task to control the observer.
    await ev(() => new Promise((done) => setTimeout(() => {
      window.__long = [];
      const end = performance.now() + 75;
      while (performance.now() < end) { /* hold this control task */ }
      done();
    }, 0)));
    await until(() => ev(() => window.__long.some((d) => d >= 75)), 5000, 'the observer control').catch(() => {});
    const control = await ev(() => window.__long);
    check('control: the performance observer records a known long task', control.some((d) => d >= 75), control);

    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: WORDS });
    await wait(500);
    const s0 = stub.sent.length;
    await ev(() => { window.__long = []; });
    await key('Enter');
    await until(async () => stub.sent.length > s0 && (await ev(() => document.querySelectorAll('.bubble').length)) > ROWS, 10000, 'the message to land').catch(() => {});
    await wait(1500);
    const landed = await ev((w) => {
      const transcript = document.querySelector('.transcript');
      return {
        bubbles: transcript.querySelectorAll('.bubble').length,
        last: [...transcript.querySelectorAll('.bubble-user')].at(-1)?.textContent.includes(w) ?? false,
        gap: transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight,
        long: window.__long,
      };
    }, WORDS);
    const sent = stub.sent.slice(s0).map((m) => m.content);
    check(`2,000 rows, a message sent: it lands (drawn and taken by the stand-in) with no task over ${LIMIT} ms`,
      landed.last && landed.bubbles > ROWS && landed.gap < 2 && sent.includes(WORDS) && Array.isArray(landed.long) && landed.long.every((d) => d <= LIMIT), { landed, sent });

    await ev(() => document.querySelector('.transcript')?.focus({ preventScroll: true }));
    const home = { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36, modifiers: 1 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...home });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...home });
    await until(async () => (await first()).inView, 5000, 'the first message to come into view').catch(() => {});
    const shown = await first();
    check('Alt+Home brings the first message into view and focuses it', shown.drawn && shown.focused && shown.inView, shown);
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
