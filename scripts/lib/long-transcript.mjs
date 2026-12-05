// A new message in a 2,000-row conversation lands without a long freeze: Transcript.tsx finds each
// row's time row in one pass (not a search of every earlier row per row), memoises each row (Row)
// and each reply's blocks (Rich), so a send redraws the new row and the one above it, not all 2,000.
// Watched with a PerformanceObserver for longtask, set before the page's own scripts: no task over
// 50 ms from Enter until the message has landed. Control: the first load of the 2,000 rows records
// a long task, so the observer works.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside timeRows).
const ROWS = 2000;
const WORDS = 'one more at the end';

const WATCH = `window.__long = [];
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); } catch {}`;

export async function longTranscript({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const look = () => ev((words) => ({
    bubbles: document.querySelectorAll('.transcript .bubble').length,
    code: document.querySelectorAll('.transcript .bubble-assistant .code-box').length,
    mine: [...document.querySelectorAll('.transcript .bubble-user')].filter((b) => b.querySelector('.bubble-text')?.innerText.trim() === words).map((b) => b.dataset.sending === undefined),
  }), WORDS);

  // 1,000 questions and 1,000 replies, each reply with a ts fence (highlight.ts colours it), 30 s apart.
  const t0 = Date.now() - (ROWS * 30 + 3600) * 1000;
  stub.rows = Array.from({ length: ROWS }, (_, i) => ({
    seq: i + 1,
    role: i % 2 ? 'assistant' : 'user',
    source_markdown: i % 2 ? `Reply ${i + 1}, with code:\n\n\`\`\`ts\nconst n${i} = ${i} // a note\nfunction twice${i}(x: number): number {\n  return x * 2\n}\n\`\`\`` : `Question ${i + 1}`,
    inserted_at: new Date(t0 + i * 30000).toISOString(),
  }));
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    await open(`${base}/`);
    await until(async () => (await look()).bubbles >= ROWS, 60000, 'the 2,000 stored rows').catch(() => {});
    const shown = await look();
    precondition('the live page shows the 2,000 stored rows, 1,000 replies with a code block each', shown.bubbles === ROWS && shown.code === ROWS / 2, { bubbles: shown.bubbles, code: shown.code });
    const first = await ev(() => window.__long ?? null);
    check('control: the first load of 2,000 rows records a long task, so the longtask observer works', Array.isArray(first) && first.length > 0, { first });

    // Settled: a second with no long task before the send.
    let quiet = false;
    for (let n = 0; n < 10 && !quiet; n++) {
      await ev(() => { window.__long = []; });
      await wait(1000);
      quiet = (await ev(() => window.__long.length)) === 0;
    }
    precondition('the page is quiet (no long task for a second) before the send', quiet, {});

    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: WORDS });
    await wait(300);
    await ev(() => { window.__long = []; });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await until(async () => (await look()).mine.includes(true), 10000, 'the sent message to land').catch(() => {});
    await wait(500);
    const landed = await look();
    const long = await ev(() => window.__long);
    precondition('the sent message lands as one bubble, no longer sending', landed.mine.length === 1 && landed.mine[0] === true && landed.bubbles === ROWS + 1, landed);
    check('a message sent in a 2,000-row conversation lands with no task over 50 ms (before: every row re-searched its earlier rows and every reply re-ran blocks() and highlight())', Array.isArray(long) && long.length === 0, { long });
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
