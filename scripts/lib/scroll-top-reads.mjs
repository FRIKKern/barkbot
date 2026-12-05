// A scroll event finds the transcript's top row in a few layout reads (app/src/chat/scroll-kept.ts
// topOf, a binary search over the rows), not one getBoundingClientRect per row above it: Ada's 1,000
// stored rows scrolled so row 900 sits at the top, one scroll event reads at most 40 rects inside the
// transcript (about 900 before). Control: Bea picked and Ada again, row 900 is back at the same top
// within 4 px, so the kept place still names the right row.
// Read on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea).
const N = 1000;
const AT = 900;
const MOST = 40;

export async function scrollTopReads({ check, precondition, ev, open, base, until, wait, click, stub, first, second }) {
  const kept = stub.rowsBy.get(first.session);
  stub.rowsBy.set(first.session, Array.from({ length: N }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: a short line.` })));
  try {
    const ROW = `Stored row ${AT}:`;
    const read = () => ev((row) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector('.transcript');
      const all = [...document.querySelectorAll('.transcript .bubble')];
      const b = all.find((x) => x.textContent.includes(row));
      ok({
        bot: new URLSearchParams(location.search).get('bot'),
        header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
        bubbles: all.length,
        top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
        gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      });
    }))), ROW);
    const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
    const pick = async (bot, rows) => {
      const at = await tileOf(bot.name);
      if (at) await click(...at);
      await until(async () => { const s = await read(); return s.bot === bot.id && s.header === bot.name && s.bubbles >= rows; }, 20000, `${bot.name}'s page`).catch(() => {});
      await wait(800);
      return read();
    };
    const scroll = (to) => ev((to) => { const el = document.querySelector('.transcript'); el.scrollTop = to === 'end' ? el.scrollHeight : el.scrollTop + to; el.dispatchEvent(new Event('scroll')); }, to);
    // One scroll event, with every getBoundingClientRect on the transcript or inside it counted while it
    // is handled (React runs onScroll inside dispatchEvent); the rows above the top row, for scale.
    const count = () => ev(() => {
      const el = document.querySelector('.transcript');
      const real = Element.prototype.getBoundingClientRect;
      let reads = 0;
      Element.prototype.getBoundingClientRect = function () {
        if (this === el || el.contains(this)) reads++;
        return real.call(this);
      };
      try { el.dispatchEvent(new Event('scroll')); } finally { Element.prototype.getBoundingClientRect = real; }
      const top = el.getBoundingClientRect().top;
      const above = [...el.querySelectorAll('[data-key]')].filter((r) => r.getBoundingClientRect().bottom <= top).length;
      return { reads, above, rows: el.querySelectorAll('[data-key]').length };
    });

    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await read()).bubbles >= N && !!(await tileOf(second.name)), 30000, `${first.name}'s ${N} rows`).catch(() => {});
    await wait(500);
    const start = await read();
    precondition(`${first.name}'s ${N} stored rows overflow the transcript, pinned to its end, with ${second.name}'s tile`,
      start.header === first.name && start.bubbles >= N && start.gap < 2 && start.top !== null && start.top < -400 && !!(await tileOf(second.name)), start);

    // Row 900 at the top, 12 px below the transcript's top edge; the scroll it took has settled.
    await scroll(start.top - 12);
    await wait(400);
    const left = await read();
    const one = await count();
    check(`${first.name}'s ${N} rows scrolled so row ${AT} is at the top: one scroll event reads at most ${MOST} rects (one per row above would be about ${AT})`,
      left.top !== null && Math.abs(left.top - 12) < 2 && left.gap > 400 && one.above >= AT - 5 && one.reads >= 1 && one.reads <= MOST, { left, one });

    // Control: the kept place still names row 900.
    await pick(second, 2);
    const back = await pick(first, N);
    check(`control: ${second.name} picked and ${first.name} again, row ${AT} is back at the same top within 4 px`,
      back.header === first.name && back.top !== null && left.top !== null && Math.abs(back.top - left.top) <= 4, { left, back });

    await scroll('end');
    await wait(400);
  } finally {
    stub.rowsBy.set(first.session, kept);
  }
}
