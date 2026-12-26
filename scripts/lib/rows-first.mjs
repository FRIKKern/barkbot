// A long conversation is built from its end (app/src/components/rowsFirst.ts). Counted and not timed, so a slow machine changes
// nothing: rows are counted as they are put into the page, each element once.
// - a reload: at most half the rows are in the page when the newest one is. Before, all of them.
// - a press on another bot that was seen before: its rows are built once and a few. Before, twice: for the words shown while its
//   record is read (LeavingTo), and for its own page.
// - and nothing is seen of it: the newest message stands still while the earlier ones come over it, the window is full from the
//   first picture on, one who has scrolled up keeps the message at the top, and all rows are there in their order.
// Positions are read when a frame has been painted. scripts/rows-first.test.mjs holds the choice of the rows alone.
const ROWS = 300, HALF = ROWS / 2, ONCE = ROWS * 1.5;
const T0 = Date.parse('2026-11-20T08:00:00Z');
const talk = (name) => Array.from({ length: ROWS }, (_, i) => ({
  seq: i + 1, role: i % 2 ? 'assistant' : 'user', inserted_at: new Date(T0 + i * 60000).toISOString(),
  source_markdown: i % 2 ? `${name} answer ${i + 1}: the **small** one.\n\n- the Tern at four\n- the Gull at seven` : `${name} question ${i + 1}: which boat goes first?`,
}));

const WATCH = `(() => {
  const N = ${ROWS}, me = window.__rows = { put: new Set(), first: null, seen: [], up: null, held: [] };
  const rows = () => [...document.querySelectorAll('.transcript [data-key]')];
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n instanceof Element) for (const e of [n, ...n.querySelectorAll('[data-key]')]) if (e.matches('.turn[data-key]')) me.put.add(e);
    if (me.first === null && document.querySelector('.transcript [data-key="seq-' + N + '"]')) me.first = me.put.size;
  }).observe(document, { subtree: true, childList: true });
  let goesUp = false;
  try { goesUp = sessionStorage.getItem('rows-first-up') === '1'; } catch {}
  const drawn = (then) => { const c = new MessageChannel(); c.port1.onmessage = then; c.port2.postMessage(0); };
  let after = 0;
  const look = () => drawn(() => {
    const all = rows(), box = document.querySelector('.transcript'), last = all.at(-1);
    if (box && last && last.dataset.key === 'seq-' + N) {
      const b = box.getBoundingClientRect();
      if (me.up) {
        const row = all.find((e) => e.dataset.key === me.up.key);
        me.held.push({ rows: all.length, top: row ? row.getBoundingClientRect().top - b.top : null });
      } else {
        me.seen.push({ rows: all.length, top: last.getBoundingClientRect().top - b.top, high: b.height, wide: b.width, full: all[0].getBoundingClientRect().top <= b.top });
        if (goesUp) {
          box.scrollTop -= 150;
          const row = all.find((e) => e.getBoundingClientRect().bottom > b.top);
          me.up = { key: row.dataset.key, top: row.getBoundingClientRect().top - b.top, rows: all.length };
        }
      }
      if (all.length >= N) after++;
    }
    if (after < 20) requestAnimationFrame(look);
  });
  requestAnimationFrame(look);
})();`;

export async function rowsFirst({ check, precondition, ev, open, base, until, wait, page, click, seat, reload }) {
  const [ada, bea] = seat(2, talk);
  const there = (bot) => ev((id, n, name) => {
    const all = [...document.querySelectorAll('.transcript [data-key]')];
    return document.querySelector('.convo .prompt')?.dataset.bot === id && all.length === n && all.at(-1).textContent.includes(`${name} answer ${n}`);
  }, bot.id, ROWS, bot.name);
  const all = (bot) => until(() => there(bot), 60000, `${bot.name}'s ${ROWS} rows`).catch(() => {});
  const order = () => ev(() => [...document.querySelectorAll('.transcript [data-key]')].every((e, i) => e.dataset.key === `seq-${i + 1}`));
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  const told = () => ev(() => { const { first, seen, up, held, put } = window.__rows; return { first, seen, up, held, put: put.size }; });
  try {
    await open(`${base}/?bot=${ada.id}`);
    await all(ada);
    await reload();
    await all(ada);
    await wait(800);
    const one = await told();
    precondition(`a reload of ${ROWS} messages: all of them come, and the frames were looked at`, (await there(ada)) && one.first !== null && one.seen.length > 1, { first: one.first, frames: one.seen.length });
    console.log(`  · info (not gated): ${one.first} rows built when the newest stood there; rows at each step ${JSON.stringify([...new Set(one.seen.map((s) => s.rows))])}`);
    check(`a reload of ${ROWS} messages: at most ${HALF} are built before the newest stands there, not all`, one.first <= HALF, { first: one.first });
    check('a reload: every message is built once, and all stand in their order', one.put === ROWS && (await order()), { put: one.put });
    // Only from one frame to the next where rows came and the box itself stayed as it was: its own size is not this rule's.
    const moved = one.seen.slice(1).map((s, i) => [one.seen[i], s]).filter(([a, b]) => b.rows > a.rows && a.high === b.high && a.wide === b.wide && Math.abs(a.top - b.top) >= 0.5);
    check('a reload: the newest message does not move while the earlier ones come', moved.length === 0, moved.slice(0, 3));
    check('a reload: the messages reach the top of the conversation in every frame', one.seen.every((s) => s.full), one.seen.filter((s) => !s.full).slice(0, 3));

    await ev(() => sessionStorage.setItem('rows-first-up', '1'));
    await reload();
    await all(ada);
    await wait(800);
    const two = await told();
    await ev(() => sessionStorage.removeItem('rows-first-up'));
    precondition('scrolled up while earlier messages were still to come', !!two.up && two.up.rows < ROWS && two.held.length > 1, { up: two.up, frames: two.held.length });
    check('scrolled up meanwhile: the message at the top stays where it is as the earlier ones come',
      two.held.every((h) => h.top !== null && Math.abs(h.top - two.up.top) < 1) && two.held.at(-1).rows === ROWS, { up: two.up, off: two.held.filter((h) => h.top === null || Math.abs(h.top - two.up.top) >= 1).slice(0, 3) });

    // Both have been seen, so what the pressed one showed is there at once.
    const go = async (bot) => {
      const at = await ev((id) => { const r = document.querySelector(`.rail-list [data-bot="${id}"] .rail-tile`)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, bot.id);
      if (at) await click(...at);
      await all(bot);
      await wait(1500); // its rows have been read again
      return there(bot);
    };
    await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight; });
    await wait(300);
    const seen = [await go(bea), await go(ada)];
    await ev(() => window.__rows.put.clear());
    seen.push(await go(bea));
    const built = (await told()).put;
    precondition('both bots were seen, and the pressed one shows its whole conversation', seen.every(Boolean) && built >= ROWS, { seen, built });
    check(`a press on another bot with ${ROWS} messages builds at most ${ONCE} rows, not each of them twice`, built <= ONCE, { built });
    check('and they stand in their order', await order());
  } finally {
    await ev(() => { try { sessionStorage.removeItem('rows-first-up'); } catch {} }).catch(() => {});
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
}
