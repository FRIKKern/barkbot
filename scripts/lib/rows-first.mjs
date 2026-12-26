// A long conversation is built from its end (app/src/components/rowsFirst.ts). Counted and not timed, so a slow machine changes
// nothing: rows are counted as they are put into the page, each element once.
// - a reload: at most half the rows are in the page when the newest one is. Before, all of them.
// - a press on another bot that was seen before: its rows are built once and a few. Before, twice: for the words shown while its
//   record is read (LeavingTo), and for its own page.
// - and nothing is seen of it: the newest message stands still while the earlier ones come over it, the window is full from the
//   first picture on, one who has scrolled up keeps the message at the top, and all rows are there in their order.
// - nor heard: the conversation is a log, which a screen reader reads as it grows, and it is quiet while the earlier ones come.
// - Alt with an arrow, or Show in conversation, before they have come: one message is in Tab's way, as at any other time.
// - where the browser does not hold the reader's place (Safari 18 to 26; Chrome's own is switched off here, as in place-held.mjs),
//   a first scroll up moves nothing either. FEW rows, so that few are left; the steps wait meanwhile, as while the scroll bar is held.
// Positions are read when a frame has been painted. scripts/rows-first.test.mjs holds the choice of the rows alone.
const ROWS = 300, HALF = ROWS / 2, ONCE = ROWS * 1.5, FEW = 100;
const T0 = Date.parse('2026-11-20T08:00:00Z');
const talk = (n) => (name) => Array.from({ length: n }, (_, i) => ({
  seq: i + 1, role: i % 2 ? 'assistant' : 'user', inserted_at: new Date(T0 + i * 60000).toISOString(),
  source_markdown: i % 2 ? `${name} answer ${i + 1}: the **small** one.\n\n- the Tern at four\n- the Gull at seven` : `${name} question ${i + 1}: which boat goes first?`,
}));

// What the next page does as soon as the newest message stands there: { n: its messages, way: 'up', 'safari', 'alt' or 'show' }.
const DO = 'rows-first-do';
const WATCH = `(() => {
  let todo = null;
  try { todo = JSON.parse(sessionStorage.getItem('${DO}')); } catch {}
  const N = todo?.n ?? ${ROWS}, way = todo?.way ?? null, HELD = 10;
  const me = window.__rows = { put: new Set(), first: null, late: 0, loud: 0, seen: [], up: null, held: [], acted: null };
  const rows = () => [...document.querySelectorAll('.transcript [data-key]')];
  new MutationObserver((records) => {
    const late = me.first !== null;
    for (const r of records) for (const n of r.addedNodes) if (n instanceof Element) for (const e of [n, ...n.querySelectorAll('[data-key]')]) if (e.matches('.turn[data-key]')) {
      me.put.add(e);
      if (!late) continue;
      me.late++;
      if (e.closest('.transcript')?.getAttribute('aria-live') !== 'off') me.loud++;
    }
    if (me.first === null && document.querySelector('.transcript [data-key="seq-' + N + '"]')) me.first = me.put.size;
  }).observe(document, { subtree: true, childList: true });
  const drawn = (then) => { const c = new MessageChannel(); c.port1.onmessage = then; c.port2.postMessage(0); };
  const act = (box, all, b) => {
    if (way === 'alt' || way === 'show') {
      me.acted = { rows: all.length, focus: document.hasFocus() };
      if (way === 'show') return window.dispatchEvent(new CustomEvent('barkbot:reveal', { detail: 'seq-5' }));
      box.focus();
      return box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true }));
    }
    if (way === 'safari') {
      box.style.overflowAnchor = 'none';
      document.querySelector('.convo-bar').toggleAttribute('data-held', true);
    }
    box.scrollTop -= 150;
    const row = all.find((e) => e.getBoundingClientRect().bottom > b.top);
    me.up = { key: row.dataset.key, top: row.getBoundingClientRect().top - b.top, rows: all.length };
  };
  let after = 0;
  const look = () => drawn(() => {
    const all = rows(), box = document.querySelector('.transcript'), last = all.at(-1);
    if (box && last && last.dataset.key === 'seq-' + N) {
      const b = box.getBoundingClientRect();
      if (me.up) {
        const row = all.find((e) => e.dataset.key === me.up.key);
        me.held.push({ rows: all.length, top: row ? row.getBoundingClientRect().top - b.top : null });
        if (way === 'safari' && me.held.length === HELD) document.querySelector('.convo-bar').removeAttribute('data-held');
      } else {
        me.seen.push({ rows: all.length, top: last.getBoundingClientRect().top - b.top, high: b.height, wide: b.width, full: all[0].getBoundingClientRect().top <= b.top });
        if (way && !me.acted) act(box, all, b);
      }
      if (all.length >= N) after++;
    }
    if (after < 20) requestAnimationFrame(look);
  });
  requestAnimationFrame(look);
})();`;

export async function rowsFirst({ check, precondition, ev, open, base, until, wait, page, click, windowFocus, seat, reload }) {
  const [ada, bea] = seat(2, talk(ROWS));
  const there = (bot, n = ROWS) => ev((id, n, name) => {
    const all = [...document.querySelectorAll('.transcript [data-key]')];
    return document.querySelector('.convo .prompt')?.dataset.bot === id && all.length === n && all.at(-1).textContent.includes(`${name} answer ${n}`);
  }, bot.id, n, bot.name);
  const all = (bot, n = ROWS) => until(() => there(bot, n), 60000, `${bot.name}'s ${n} rows`).catch(() => {});
  const order = () => ev(() => [...document.querySelectorAll('.transcript [data-key]')].every((e, i) => e.dataset.key === `seq-${i + 1}`));
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  const told = () => ev(() => { const { put, ...rest } = window.__rows; return { ...rest, put: put.size }; });
  /** A reload on which `way` is done as soon as the newest message stands there. */
  const doing = async (way, n = ROWS) => {
    await ev((k, v) => sessionStorage.setItem(k, v), DO, JSON.stringify({ n, way }));
    await reload();
    await all(ada, n);
    await wait(800);
    await ev((k) => sessionStorage.removeItem(k), DO);
    return told();
  };
  const off = ({ up, held }) => held.filter((h) => h.top === null || Math.abs(h.top - up.top) >= 1);
  const heardAgain = () => until(() => ev(() => { const box = document.querySelector('.transcript'); return !!box && box.getAttribute('aria-live') !== 'off'; }), 5000, 'the conversation heard again').then(() => true, () => false);
  try {
    await open(`${base}/?bot=${ada.id}`);
    await windowFocus(true);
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
    check('a reload: the earlier messages come while the conversation is quiet to a screen reader, and it is heard again after', one.late > 0 && one.loud === 0 && (await heardAgain()), { late: one.late, loud: one.loud });

    const two = await doing('up');
    precondition('scrolled up while earlier messages were still to come', !!two.up && two.up.rows < ROWS && two.held.length > 1, { up: two.up, frames: two.held.length });
    check('scrolled up meanwhile: the message at the top stays where it is as the earlier ones come', off(two).length === 0 && two.held.at(-1).rows === ROWS, { up: two.up, off: off(two).slice(0, 3) });

    // Alt+Up last: it stays at the end, where the presses below begin. `to`: Show goes to the message it is told (WATCH), and Alt+Up from the
    // conversation itself to the last one.
    for (const [way, what, to] of [['show', 'Show in conversation', 'seq-5'], ['alt', 'Alt+Up', `seq-${ROWS}`]]) {
      const did = await doing(way);
      const loose = await ev(() => {
        const all = [...document.querySelectorAll('.transcript [data-key]')];
        const reached = all.filter((r) => [...r.querySelectorAll('a[href], button, [tabindex]')].some((c) => c.tabIndex >= 0));
        return { rows: all.length, at: document.activeElement?.closest('[data-key]')?.dataset.key ?? null, buttons: all[0]?.querySelectorAll('button').length ?? 0, reached: reached.length, some: reached.slice(0, 3).map((r) => r.dataset.key) };
      });
      precondition(`${what} while earlier messages were still to come: all are built, and the focus is on one`, !!did.acted && did.acted.rows < ROWS && did.acted.focus && loose.rows === ROWS && loose.at !== null && loose.buttons > 0, { acted: did.acted, loose });
      check(`${what} meanwhile: the focus is on the message it goes to, ${to}, and only that one has its buttons in Tab's way`, loose.at === to && loose.reached === 1 && loose.some[0] === to, loose);
    }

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
    await ev(() => { window.__rows.put.clear(); window.__rows.late = window.__rows.loud = 0; });
    seen.push(await go(bea));
    const pressed = await told(), built = pressed.put;
    precondition('both bots were seen, and the pressed one shows its whole conversation', seen.every(Boolean) && built >= ROWS, { seen, built });
    check(`a press on another bot with ${ROWS} messages builds at most ${ONCE} rows, not each of them twice`, built <= ONCE, { built });
    check('and they stand in their order', await order());
    check('and they come while the conversation is quiet to a screen reader, which is told of new ones again after', pressed.loud === 0 && (await heardAgain()), { late: pressed.late, loud: pressed.loud });

    seat(2, talk(FEW));
    await open(`${base}/?bot=${ada.id}`);
    await all(ada, FEW);
    const three = await doing('safari', FEW);
    const waited = three.held.slice(0, 10);
    precondition(`scrolled up with few of ${FEW} messages still to come, in a browser that does not hold the place`, !!three.up && three.up.rows < FEW && three.held.length > 10, { up: three.up, frames: three.held.length });
    check('there a first scroll up brings none of them, and as they come the message at the top stays where it is',
      waited.every((h) => h.rows === three.up.rows) && off(three).length === 0 && three.held.at(-1).rows === FEW, { up: three.up, rows: [...new Set(three.held.map((h) => h.rows))], off: off(three).slice(0, 3) });
  } finally {
    await ev((k) => { try { sessionStorage.removeItem(k); } catch {} }, DO).catch(() => {});
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
}
