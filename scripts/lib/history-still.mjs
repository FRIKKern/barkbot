// A message sent before the older ones have come waits for them (routes/index.tsx standing), on the page at once and marked as
// on its way. They land above it one by one, and the page
// stands still for the eye (Transcript.tsx foot): on every drawn frame the message is the last, at the same place just
// above the message box, the conversation at its end, and Jump to latest is not drawn. Before, it stood at the top of the
// page and was pushed down, row by row. One who scrolls up while they come keeps the message they are looking at.
// Control: older messages do land above it meanwhile, and a short conversation all there as you send is not moved.
// Uses stub.rowGap (ms between the stored rows a stream sends), stub.rowWait (before the first), stub.rows and stub.sent.
const ROWS = 40, GAP = 60, MINE = 'And now the last one?';
const rows = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: i % 2 ? `Older answer ${i + 1}: words enough to wrap the column at least once, so that they overflow the window by far, and some are longer than others.${' More of it.'.repeat(i % 7)}` : `Older question ${i + 1}`, inserted_at: new Date(Date.UTC(2026, 11, 1, 8, i)).toISOString(), metadata: {} }));

export async function historyStill({ check, precondition, ev, open, base, page, key, mouse, until, wait, stub }) {
  const kept = stub.rowGap, keptWait = stub.rowWait;
  // Every frame, as drawn: read in a task of its own right after it.
  const watch = () => ev((mine) => {
    window.__frames = [];
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      const el = document.querySelector('.transcript');
      if (!el) return;
      const box = el.getBoundingClientRect(), all = [...el.querySelectorAll('.bubble')], b = all.find((x) => x.textContent.includes(mine));
      const top = [...el.querySelectorAll('[data-key]')].find((r) => r.getBoundingClientRect().bottom > box.top + 1);
      window.__frames.push({ n: all.length, y: b ? Math.round((box.bottom - b.getBoundingClientRect().bottom) * 10) / 10 : null, last: !!b && all.at(-1) === b, gap: Math.round((el.scrollHeight - el.scrollTop - el.clientHeight) * 10) / 10, jump: !!document.querySelector('button[aria-label="Jump to latest"]'), row: top?.dataset.key ?? null, at: top ? Math.round((top.getBoundingClientRect().top - box.top) * 10) / 10 : null });
    };
    const frame = () => { if (!window.__frames) return; ch.port2.postMessage(0); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }, MINE);
  const frames = () => ev(() => { const f = window.__frames; window.__frames = null; return f; });
  const count = () => ev(() => document.querySelectorAll('.bubble').length);
  const send = async () => { await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: MINE }); await key('Enter'); };
  const shown = () => until(() => ev((mine) => [...document.querySelectorAll('.bubble')].some((b) => b.textContent.includes(mine)), MINE), 8000, 'the message').catch(() => {});
  // The first frame of each state only: what differs from the one before.
  const told = (f) => f.filter((x, i) => !i || JSON.stringify(x) !== JSON.stringify(f[i - 1])).slice(0, 30);
  try {
    stub.rows = rows(ROWS); stub.rowGap = GAP; stub.rowWait = 700;
    const was0 = stub.sent.length;
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await watch();
    await send(); await shown();
    const early = await count(), s0 = stub.sent.length - was0, way = () => ev(() => document.querySelectorAll('.on-its-way[aria-label="On its way"]').length), marked = await way();
    precondition('the message is there while most of the older ones are still to come', early < ROWS - 8, { early });
    check('it is marked as on its way, and is not sent before the older ones are in, or 3 s have passed', marked === 1 && s0 === 0, { marked, s0 });
    await until(async () => (await count()) >= ROWS + 1, 15000, 'every older message').catch(() => {});
    await wait(300);
    const seen = (await frames()).filter((f) => f.y !== null), ys = seen.map((f) => f.y);
    check('older messages land above the one just sent: on every frame it is the last, at the same place, the page at its end, and no Jump to latest (control: they came one by one)',
      new Set(seen.map((f) => f.n)).size > 8 && seen.at(-1).n === ROWS + 1 && Math.max(...ys) - Math.min(...ys) <= 1 && seen.every((f) => f.last && f.gap < 2 && !f.jump), { frames: seen.length, y: [Math.min(...ys), Math.max(...ys)], told: told(seen.filter((f) => !f.last || f.gap >= 2 || f.jump || Math.abs(f.y - ys.at(-1)) > 1)) });

    await until(async () => stub.sent.length > was0 && !(await way()), 8000, 'the message on its way no more').catch(() => {});
    check('then it goes, once, and the mark goes', stub.sent.slice(was0).filter((m) => m.content === MINE).length === 1 && !(await way()), { sent: stub.sent.length - was0 });

    // Scrolled up while they come.
    stub.rowWait = 0;
    stub.rows = rows(ROWS * 2);
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await send(); await shown();
    await until(async () => (await count()) >= 26, 15000, 'a screen and more of them').catch(() => {});
    const at = await ev(() => { const r = document.querySelector('.transcript').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await mouse('mouseMoved', ...at);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at[0], y: at[1], deltaX: 0, deltaY: -400 });
    await wait(300); // the wheel's own scroll is over
    await watch(); const from = await count();
    await until(async () => (await count()) >= ROWS * 2 + 1, 15000, 'every older message').catch(() => {});
    await wait(300);
    const up = await frames();
    check('scrolled up while older messages come: the message at the top stays there on every frame, and Jump to latest is drawn (control: more came meanwhile)',
      from < ROWS * 2 - 4 && up.at(-1).n === ROWS * 2 + 1 && up.every((f) => f.row === up[0].row && Math.abs(f.at - up[0].at) <= 1 && f.jump), { from, frames: up.length, told: told(up) });

    // Control: three messages, all there as you send: they stay at the top, and yours stands under them.
    stub.rows = rows(3); stub.rowGap = 0;
    await open(`${base}/`);
    await until(async () => (await count()) === 3, 15000, 'three messages').catch(() => {});
    await wait(900);
    const first = () => ev(() => Math.round(document.querySelector('.transcript .bubble').getBoundingClientRect().top));
    const was = await first();
    await send(); await shown(); await wait(300);
    const now = { was, now: await first(), n: await count() };
    check('control: a short conversation that is all there does not move as you send', now.was === now.now && now.n === 4, now);
  } finally {
    stub.rowGap = kept; stub.rowWait = keptWait; stub.rows = [];
    await ev(() => { window.__frames = null; }).catch(() => {});
    await mouse('mouseMoved', 1, 1).catch(() => {});
  }
}
