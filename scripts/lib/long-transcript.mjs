// A new message in a 2,000-row conversation lands without a long freeze. Each row of the transcript
// is kept while its props hold (Transcript.tsx Row), its element too, so a send draws its own row and
// the one before it and makes no element for the rest; the details panel reads each reply's links and work once (Details.tsx, openWork.ts), and its
// Turns card no longer copies the rest of the list per message nor makes a date format per time
// (turns.ts, when.ts). 2,000 stored rows (1,000 replies, each with a ```ts fence, every row timed);
// after load a message is sent and a PerformanceObserver watches for long tasks while it lands:
// none over 50 ms. Control: the first load records a long task, so the observer works.
// Run inside the stand-in's open conversation (behaviour.mjs).
const ROWS = 2000;
const LIMIT = 50;
const WORDS = 'one more line at the end';
const T0 = Date.parse('2026-11-20T08:00:00Z');

// Watches long tasks from the page's first script, so the load's own tasks are read too.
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
    await wait(1500);
    const loaded = await ev(() => ({ bubbles: document.querySelectorAll('.bubble').length, times: document.querySelectorAll('.time-later').length, code: document.querySelectorAll('.bubble pre').length, long: window.__long ?? null }));
    precondition('2,000 stored rows are drawn, each reply with its code block, parted by time rows, and the stand-in stream is open',
      loaded.bubbles >= ROWS && loaded.code >= ROWS / 2 && loaded.times > 0 && Array.isArray(loaded.long) && stub.streams.length > 0, { ...loaded, long: loaded.long?.length ?? null });
    check(`control: the first load of 2,000 rows records a long task (over ${LIMIT} ms), so the observer works`,
      Array.isArray(loaded.long) && loaded.long.some((d) => d > LIMIT), { long: loaded.long?.slice(0, 10) });

    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: WORDS });
    await wait(500);
    const s0 = stub.sent.length;
    await ev(() => { window.__long = []; });
    await key('Enter');
    await until(async () => stub.sent.length > s0 && (await ev(() => document.querySelectorAll('.bubble').length)) > ROWS, 10000, 'the message to land').catch(() => {});
    await wait(1500);
    const landed = await ev((w) => ({ bubbles: document.querySelectorAll('.bubble').length, last: [...document.querySelectorAll('.bubble-user')].at(-1)?.textContent.includes(w) ?? false, long: window.__long }), WORDS);
    const sent = stub.sent.slice(s0).map((m) => m.content);
    check(`2,000 rows, a message sent: it lands (drawn and taken by the stand-in) with no task over ${LIMIT} ms`,
      landed.last && landed.bubbles > ROWS && sent.includes(WORDS) && Array.isArray(landed.long) && landed.long.every((d) => d <= LIMIT), { landed, sent });
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
