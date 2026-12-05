// Coming back to a bot opens its conversation where you left it scrolled (app/src/chat/scroll-kept.ts,
// Transcript.tsx's `place`): Ada's forty stored rows scrolled so the 10th sits at the top, Bea picked
// and Ada again, show the 10th at the same top within 4 px, with Jump to latest. Before this a pick
// remounted the transcript pinned to its end. Control: left at its end, Ada opens at its end.
// Read on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea).
export async function scrollKept({ check, precondition, ev, open, base, until, wait, click, stub, first, second }) {
  const kept = stub.rowsBy.get(first.session);
  stub.rowsBy.set(first.session, Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.` })));
  const ROW = 'Stored row 10:';
  const read = () => ev((row) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.textContent.includes(row));
    ok({
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      bubbles: document.querySelectorAll('.transcript .bubble').length,
      top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      button: !!document.querySelector('button[aria-label="Jump to latest"]'),
    });
  }))), ROW);
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot, rows) => {
    const at = await tileOf(bot.name);
    if (at) await click(...at);
    await until(async () => { const s = await read(); return s.bot === bot.id && s.header === bot.name && s.bubbles >= rows; }, 10000, `${bot.name}'s page`).catch(() => {});
    await wait(800);
    return read();
  };
  const scroll = (to) => ev((to) => { const el = document.querySelector('.transcript'); el.scrollTop = to === 'end' ? el.scrollHeight : el.scrollTop + to; el.dispatchEvent(new Event('scroll')); }, to);

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await read()).bubbles >= 40 && !!(await tileOf(second.name)), 15000, `${first.name}'s forty rows`).catch(() => {});
  await wait(500);
  const start = await read();
  precondition(`${first.name}'s forty stored rows overflow the transcript, pinned to its end, with ${second.name}'s tile`, start.header === first.name && start.bubbles >= 40 && start.gap < 2 && start.top !== null && start.top < -400 && !!(await tileOf(second.name)), start);

  // The 10th row at the top, 12 px below the transcript's top edge.
  await scroll(start.top - 12);
  await wait(400);
  const left = await read();
  await pick(second, 2);
  const back = await pick(first, 40);
  check(`${first.name}'s forty rows scrolled to the 10th, ${second.name} picked and ${first.name} again: the 10th row is at the same top within 4 px, with Jump to latest`,
    left.top !== null && Math.abs(left.top - 12) < 2 && left.gap > 400 && back.header === first.name && back.top !== null && Math.abs(back.top - left.top) <= 4 && back.button, { left, back });

  // Control: left at its end, it opens at its end.
  await scroll('end');
  await wait(400);
  const end = await read();
  await pick(second, 2);
  const again = await pick(first, 40);
  check(`control: ${first.name} left at its end opens at its end after ${second.name}, with no Jump to latest`,
    end.gap < 2 && again.header === first.name && again.gap < 2 && !again.button, { end, again });
  stub.rowsBy.set(first.session, kept);
}
