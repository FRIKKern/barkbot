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
// DIAGNOSTIC (not for merge): long animation frames with their phases and scripts.
const LOAF = `window.__loaf = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__loaf.push({ d: Math.round(e.duration), block: Math.round(e.blockingDuration), render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0), layout: Math.round(e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0), scripts: e.scripts.map((x) => ({ inv: x.invoker, fn: x.sourceFunctionName, src: (x.sourceURL || '').split('/').pop(), d: Math.round(x.duration), layout: Math.round(x.forcedStyleAndLayoutDuration) })).filter((x) => x.d > 2) }); }).observe({ type: 'long-animation-frame', buffered: true }); } catch {}`;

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
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH + LOAF });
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
    await ev(() => { window.__long = []; window.__loaf = []; });
    const traced = []; let traceDone = null; const traceEnd = new Promise((ok) => (traceDone = ok));
    page.on('Tracing.dataCollected', (p) => traced.push(...p.value)); page.on('Tracing.tracingComplete', () => traceDone());
    await page.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'v8.execute'] }, transferMode: 'ReportEvents' });
    await key('Enter');
    await until(async () => stub.sent.length > s0 && (await ev(() => document.querySelectorAll('.bubble').length)) > ROWS, 10000, 'the message to land').catch(() => {});
    await wait(1500);
    try {
      await page.send('Tracing.end'); await Promise.race([traceEnd, wait(10000)]);
      const open = new Map(), paired = [];
      for (const e of traced) {
        if (e.ph === 'B') { const st = open.get(e.tid) ?? []; st.push(e); open.set(e.tid, st); }
        else if (e.ph === 'E') { const b = open.get(e.tid)?.pop(); if (b) paired.push({ ...b, ph: 'X', dur: e.ts - b.ts, args: { ...b.args, endData: e.args?.endData ?? e.args } }); }
      }
      const big = [...traced, ...paired].filter((e) => e.ph === 'X' && e.dur > 1500).sort((a, b) => b.dur - a.dur).slice(0, 40)
        .map((e) => [e.name, Math.round(e.dur / 100) / 10, e.tid, JSON.stringify(e.args?.beginData ?? e.args?.data ?? e.args ?? {}).slice(0, 220), JSON.stringify(e.args?.endData ?? e.args?.endData ?? {}).slice(0, 160)]);
      console.log('DIAG trace: ' + JSON.stringify(big));
    } catch (e) { console.log('DIAG trace failed ' + e); }
    console.log('DIAG loaf: ' + JSON.stringify(await ev(() => window.__loaf)));
    const landed = await ev((w) => ({ bubbles: document.querySelectorAll('.bubble').length, last: [...document.querySelectorAll('.bubble-user')].at(-1)?.textContent.includes(w) ?? false, long: window.__long }), WORDS);
    // DIAGNOSTIC: forced layout of one appended row, by variant, in this 2,000-row DOM (median of 7, ms).
    console.log('DIAG bench: ' + JSON.stringify(await ev(() => {
      const box = document.querySelector('.transcript'), col = box.querySelector('.column');
      const css = document.createElement('style'); document.head.appendChild(css);
      const run = () => { const out = []; for (let k = 0; k < 7; k++) { const d = document.createElement('div'); d.className = 'turn turn-user'; d.innerHTML = '<div class="bubble bubble-user"><div class="bubble-text">x</div></div>'; void box.scrollHeight; const t = performance.now(); col.appendChild(d); void box.scrollHeight; out.push(performance.now() - t); d.remove(); void box.scrollHeight; } out.sort((a, b) => a - b); return Math.round(out[3] * 10) / 10; };
      const res = {};
      const v = (name, rules) => { css.textContent = rules; void box.scrollHeight; res[name] = run(); };
      const NOCV = '.turn.far{content-visibility:visible!important}';
      v('A cv far (this branch)', '');
      v('B none', NOCV);
      v('C block column', NOCV + '.transcript .column{display:block!important}');
      v('D turn contain layout', NOCV + '.transcript .turn{contain:layout style}');
      v('E turn contain content', NOCV + '.transcript .turn{contain:content}');
      v('H bubble-text contain content', NOCV + '.transcript .bubble-text{contain:content}');
      // Chunks of 100 children, each its own flex column (moves React's nodes: last, the page is done after).
      const kids = [...col.children]; const chunks = [];
      for (let i = 0; i < kids.length - 100; i += 100) { const c = document.createElement('div'); c.className = 'chunk'; col.insertBefore(c, kids[i]); kids.slice(i, Math.min(i + 100, kids.length - 100)).forEach((k) => c.appendChild(k)); chunks.push(c); }
      v('F chunks flex', NOCV + '.chunk{display:flex;flex-direction:column}');
      v('G chunks flex contain layout', NOCV + '.chunk{display:flex;flex-direction:column;contain:layout style}');
      v('I chunks block', NOCV + '.chunk{display:block}');
      return res;
    })));
    const sent = stub.sent.slice(s0).map((m) => m.content);
    check(`2,000 rows, a message sent: it lands (drawn and taken by the stand-in) with no task over ${LIMIT} ms`,
      landed.last && landed.bubbles > ROWS && sent.includes(WORDS) && Array.isArray(landed.long) && landed.long.every((d) => d <= LIMIT), { landed, sent });
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    stub.rows = [];
  }
}
