// A new message in a 2,000-row conversation lands without redoing the conversation's work.
// Transcript.tsx keeps unchanged rows (each row's element is cached and Row is memoized), and
// transcript.css leaves rows far from the end out of layout. Activity's folded Turns card
// (Turns.tsx, turns.ts) formats only the five turns it shows. The rule exercises these paths on a
// synthetic history with time dividers and code fences. It runs inside the stand-in's open
// conversation (behaviour.mjs).
// Before #932 and #936, a send drew all 2,000 rows again, formatted about 1,000 turns, and laid out
// every row. The rule counts that work instead of timing it, so a loaded runner cannot change the
// result. A long-task budget (50 ms) failed on hosted macOS under load while the app was unchanged.
// - Rows drawn: React commits are read through a stand-in DevTools hook installed before the page
//   loads (fleet-same-state.mjs uses the same hook). A transcript Row drew in a commit when its
//   fiber is new to the tree and has PerformedWork (flag 1). A row that kept its element or passed
//   memo keeps the old fiber, or gets a clone with its flags cleared.
// - Date formats: Intl.DateTimeFormat format/formatToParts and Date toLocale*String calls are
//   counted while the send lands.
// - Rows in layout: after the send, bubbles that checkVisibility({contentVisibilityAuto: true})
//   finds rendered. The last NEAR (100) rows stay in layout, plus any far row near the view.
// Long tasks while the send lands are logged for information only and are not gated.
import { findWaits } from './find-across.mjs';

const ROWS = 2000;
const DRAWN = 20; // distinct rows drawn by the send: the new row, its neighbour, and the row that becomes far; 2,001 before #932
// Date formats while the send lands. Each drawing of the page makes a few, however long the conversation is: the rail's date for
// each bot whose last message is older than yesterday, the time of a row drawn again, and a new turn's in Activity. They were 8 as
// the rule was written, and 103 with the own message drawn from Enter. Each of the 1,000 turns read again makes two (before #936).
const FORMATS = ROWS / 10;
const LAID = 150; // bubbles in layout after the send: the last 100 plus margin; 2,001 without .far
const WORDS = 'one more line at the end';
const T0 = Date.parse('2026-11-20T08:00:00Z');

// Start before the page loads and arm just before the send. Exported for the headless check of the hook.
export const WATCH = `(() => {
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch {}
  let on = false;
  window.__formats = 0;
  const counted = (fn) => function (...a) { if (on) window.__formats++; return fn.apply(this, a); };
  for (const k of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) Date.prototype[k] = counted(Date.prototype[k]);
  const DTF = Intl.DateTimeFormat.prototype;
  DTF.formatToParts = counted(DTF.formatToParts);
  const fmt = Object.getOwnPropertyDescriptor(DTF, 'format');
  Object.defineProperty(DTF, 'format', { ...fmt, get() { const f = fmt.get.call(this); return (d) => { if (on) window.__formats++; return f(d); }; } });
  // Transcript rows (Transcript.tsx Row: a component named Row whose props hold a bubble, b) in a
  // committed tree. The walk does not descend into a row.
  const isRow = (f) => typeof f.type === 'function' && f.type.name === 'Row' && !!f.memoizedProps && typeof f.memoizedProps === 'object' && 'b' in f.memoizedProps;
  const rowsOf = (root) => {
    const out = [], top = root.current;
    let f = top;
    while (f) {
      const row = isRow(f);
      if (row) out.push(f);
      if (!row && f.child) { f = f.child; continue; }
      while (f && f !== top && !f.sibling) f = f.return;
      if (!f || f === top) break;
      f = f.sibling;
    }
    return out;
  };
  const roots = new Set();
  const seen = new Map(); // root -> its Row fibers at the last commit while armed
  window.__drawn = [];
  window.__rowsAt = 0;
  window.__arm = () => {
    seen.clear(); window.__drawn = []; window.__formats = 0; window.__long = [];
    let n = 0;
    for (const r of roots) { const s = new Set(rowsOf(r)); seen.set(r, s); n += s.size; }
    window.__rowsAt = n;
    on = true;
  };
  window.__disarm = () => { on = false; };
  let id = 0;
  const hook = {
    renderers: new Map(), supportsFiber: true, isDisabled: false,
    inject: (r) => { hook.renderers.set(++id, r); return id; },
    checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_, root) {
      roots.add(root);
      if (!on) return;
      const was = seen.get(root) ?? new Set(), now = rowsOf(root);
      for (const f of now) if (!was.has(f) && (f.flags & 1)) window.__drawn.push(f.key);
      seen.set(root, new Set(now));
    },
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
})();`;

export async function longTranscript(given) {
  const { check, precondition, ev, open, base, until, stub, page, key, failed } = findWaits(given);
  const { rows, fleet } = stub;
  await page.send('Page.enable'); // without it the watch never runs on the new page (turn-live.mjs)
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    stub.fleet = null;
    // A minute apart, with a two-hour gap every 100 rows, so time rows part the conversation too.
    stub.rows = Array.from({ length: ROWS }, (_, i) => ({
      seq: i + 1,
      role: i % 2 ? 'assistant' : 'user',
      inserted_at: new Date(T0 + i * 60000 + Math.floor(i / 100) * 7200000).toISOString(),
      source_markdown: i % 2
        ? `Reply ${i + 1}: **here** is the \`step\` you asked for, Åse.\n\n\`\`\`ts\nexport function step${i}(n: number): string {\n  const out = [n, n * 2].map((x) => \`v\${x}\`)\n  return out.join(', ') // ${i}\n}\n\`\`\`\n\nThat should do it.`
        : `Question ${i + 1}: Åse, how would this read at https://example.com/${i + 1}?`,
    }));
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= ROWS && stub.streams.length > 0, 60000, 'the 2,000 stored rows');
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(() => ev(() => document.querySelector('aside.details .turns-more')?.textContent.trim() === 'Show 995 more turns'
      && document.querySelector('.transcript [data-key="seq-1"] .bubble-text')?.checkVisibility({ contentVisibilityAuto: true }) === false),
    30000, 'Activity counted and the first row outside layout');
    const loaded = await ev(() => ({
      bubbles: document.querySelectorAll('.bubble').length,
      times: document.querySelectorAll('.time-later').length,
      code: document.querySelectorAll('.bubble pre').length,
      shownTurns: document.querySelectorAll('aside.details button.turn').length,
      more: document.querySelector('aside.details .turns-more')?.textContent.trim(),
      watch: Array.isArray(window.__long) && typeof window.__arm === 'function',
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

    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: WORDS });
    await until(() => ev((words) => document.activeElement?.matches('.prompt') && document.activeElement.innerText.trim() === words, WORDS), 15000, 'the new message ready to send');
    const s0 = stub.sent.length;
    // The hook must see every stored row before the send. If it sees none, the count proves nothing.
    const armed = await ev(() => { window.__arm(); return window.__rowsAt; });
    precondition('the stand-in React hook sees the 2,000 transcript rows before the send', armed >= ROWS, { armed });
    await key('Enter');
    // The optimistic row can be at the bottom before the 202 and the turn's events are drawn.
    const settled = async () => {
      const s = await ev((words) => {
        const log = document.querySelector('.transcript');
        return {
          bubbles: log.querySelectorAll('.bubble').length,
          last: [...log.querySelectorAll('.bubble-user')].at(-1)?.textContent.includes(words),
          gap: log.scrollHeight - log.scrollTop - log.clientHeight,
          sending: !!document.querySelector('.bubble[data-sending]'), working: !!document.querySelector('.working'),
        };
      }, WORDS);
      return stub.sent.slice(s0).some((m) => m.content === WORDS) && s.bubbles > ROWS && s.last && s.gap < 2 && !s.sending && !s.working;
    };
    await until(async () => {
      if (!await settled()) return false;
      await ev(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
      return settled();
    }, 30000, 'the message at the bottom and the turn finished for two frames');
    const landed = await ev((w) => {
      window.__disarm();
      const transcript = document.querySelector('.transcript');
      const keys = [...transcript.querySelectorAll('[data-key]')];
      return {
        bubbles: transcript.querySelectorAll('.bubble').length,
        last: [...transcript.querySelectorAll('.bubble-user')].at(-1)?.textContent.includes(w) ?? false,
        lastKey: keys.at(-1)?.dataset.key ?? null,
        gap: transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight,
        drawn: [...new Set(window.__drawn)],
        renders: window.__drawn.length,
        formats: window.__formats,
        laid: [...transcript.querySelectorAll('.bubble')].filter((b) => b.checkVisibility({ contentVisibilityAuto: true })).length,
        long: window.__long,
      };
    }, WORDS);
    const sent = stub.sent.slice(s0).map((m) => m.content);
    console.log(`  · info (not gated): long tasks while the send landed ${JSON.stringify(landed.long)} ms; ${landed.renders} row renders over ${landed.drawn.length} rows; ${landed.formats} date formats; ${landed.laid} bubbles in layout`);
    check('2,000 rows, a message sent: it lands, drawn and taken by the stand-in',
      landed.last && landed.bubbles > ROWS && landed.gap < 2 && sent.includes(WORDS), { landed: { ...landed, drawn: landed.drawn.slice(0, 30) }, sent });
    // Control for the counter: the new message's row is one the hook saw drawn.
    check('control: the hook counts the new message\'s row as drawn', !!landed.lastKey && landed.drawn.includes(landed.lastKey), { lastKey: landed.lastKey, drawn: landed.drawn.slice(0, 30) });
    check(`2,000 rows, a message sent: it draws at most ${DRAWN} rows again, not every row`,
      landed.drawn.length >= 1 && landed.drawn.length <= DRAWN, { drawn: landed.drawn.length, first: landed.drawn.slice(0, 30) });
    check(`2,000 rows, a message sent: at most ${FORMATS} date formats while it lands, not one for each turn`,
      landed.formats <= FORMATS, { formats: landed.formats });
    check(`2,000 rows, a message sent: at most ${LAID} bubbles are in layout, rows far from the end are left out`,
      landed.laid >= 1 && landed.laid <= LAID, { laid: landed.laid, bubbles: landed.bubbles });

    await ev(() => document.querySelector('.transcript')?.focus({ preventScroll: true }));
    const home = { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36, modifiers: 1 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...home });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...home });
    await until(async () => (await first()).inView, 15000, 'the first message to come into view');
    const shown = await first();
    check('Alt+Home brings the first message into view and focuses it', shown.drawn && shown.focused && shown.inView, shown);
    await findCost({ check, ev, until, key, page });
  } catch (error) {
    failed(error);
  } finally {
    stub.rows = rows;
    stub.fleet = fleet;
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await ev(() => window.__disarm?.());
  }
}

// Each stored row has a distinct heading and one Å. Measure from this field's input event
// to a frame with its own count and current Range. Only the amount of work gates the run.
async function findCost({ check, ev, until, key, page }) {
  try {
    await ev(() => {
      const proto = String.prototype;
      const m = window.__findCost = { lower: proto.toLowerCase, normalize: proto.normalize, rows: new Set(), calls: 0, accents: 0 };
      proto.toLowerCase = function () {
        const row = /^(?:Question|Reply) (\d+):/.exec(this);
        if (row) { m.rows.add(+row[1]); m.calls++; }
        return m.lower.call(this);
      };
      proto.normalize = function (form) {
        if (this.includes('Å')) m.accents++;
        return m.normalize.call(this, form);
      };
      window.dispatchEvent(new Event('barkbot:find'));
    });
    await until(() => ev(() => document.activeElement?.matches('.find-field') && document.activeElement.value === ''), 15000, 'an empty Find field');
    const measure = async (query, total, seq, step = false) => {
      await ev((query, total, seq, step) => {
        const m = window.__findCost, field = document.querySelector('.find-field');
        m.done = null;
        const measure = () => {
          const start = performance.now();
          const frame = () => {
            const r = [...(CSS.highlights.get('find-current') ?? [])][0];
            if (field.value === query && document.querySelector('.find-count').textContent === (step ? '2' : '1') + ' of ' + total
              && CSS.highlights.get('find')?.size === total && r?.toString() === query
              && r.startContainer.parentElement.closest('[data-key]')?.dataset.key === 'seq-' + seq) {
              m.done = { ms: Math.round(performance.now() - start), rows: m.rows.size, calls: m.calls, accents: m.accents };
            } else m.frame = requestAnimationFrame(frame);
          };
          m.frame = requestAnimationFrame(frame);
        };
        m.listener = new AbortController();
        field.addEventListener(step ? 'keydown' : 'input', measure, { capture: true, once: true, signal: m.listener.signal });
        if (!step) field.select();
      }, query, total, seq, step);
      if (step) await key('Enter');
      else await page.send('Input.insertText', { text: query });
      await until(async () => (await ev(() => ({
        done: !!window.__findCost.done, query: document.querySelector('.find-field')?.value,
        count: document.querySelector('.find-count')?.textContent, marks: CSS.highlights.get('find')?.size,
      }))).done, 30000, `${query} on row ${seq}`);
      return ev(() => window.__findCost.done);
    };
    const cold = await measure('Reply 1', 555, 10);
    const warm = await measure('Reply 19', 55, 190);
    const typed = await measure('Reply 199', 5, 1990);
    const stepped = await measure('Reply 199', 5, 1992, true);
    const work = { cold, warm, typed, stepped };
    console.log(`  · Find work and input-to-frame ms: ${JSON.stringify(work)}`);
    check('all 2,000 rows measured cold, no row folded again on either keystroke or Enter',
      cold.rows === ROWS && cold.calls >= ROWS && cold.accents >= ROWS
        && [warm, typed, stepped].every((m) => m.calls === cold.calls && m.accents === cold.accents), work);
  } finally {
    await ev(() => {
      const m = window.__findCost;
      if (!m) return;
      m.listener?.abort();
      cancelAnimationFrame(m.frame);
      String.prototype.toLowerCase = m.lower;
      String.prototype.normalize = m.normalize;
      delete window.__findCost;
      document.querySelector('.find-close')?.click();
    });
  }
}
