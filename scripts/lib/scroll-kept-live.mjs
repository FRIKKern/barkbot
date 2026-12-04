// A place kept after a live turn (app/src/chat/scroll-kept.ts, Transcript.tsx's `place`): a reply heard
// live keeps its local key when its stored row claims it, but the replay after a switch keys every row
// by its seq. Ada's forty stored rows and one long reply heard live, scrolled so that reply straddles
// the top, Bea picked and Ada again: the reply's top is where it was within 4 px, and a new reply heard
// while scrolled up lights Jump to latest's dot. Before this the place was lost and the dot never came.
// Control: the same with only stored rows (a fresh page), the dot already shows.
// Read on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea).
export async function scrollKeptLive({ check, precondition, ev, open, base, until, wait, click, say, stub, first, second }) {
  const kept = stub.rowsBy.get(first.session);
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const LONG = Array.from({ length: 120 }, (_, i) => `Live sentence ${i + 1} of a long reply that wraps the column many times over.`).join(' ');
  const rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.` }));
  stub.rowsBy.set(first.session, rows.slice());
  const read = () => ev((word) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.textContent.includes(word));
    const j = document.querySelector('button[aria-label="Jump to latest"]');
    ok({
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      bubbles: document.querySelectorAll('.transcript .bubble').length,
      top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      button: !!j,
      dot: !!j?.querySelector('.jump-dot'),
    });
  }))), 'Live sentence 1 ');
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot, n) => {
    const at = await tileOf(bot.name);
    if (at) await click(...at);
    await until(async () => { const s = await read(); return s.bot === bot.id && s.header === bot.name && s.bubbles >= n; }, 10000, `${bot.name}'s page`).catch(() => {});
    await wait(800);
    return read();
  };
  const scrollBy = (by) => ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop += by; el.dispatchEvent(new Event('scroll')); }, by);
  // A reply heard live; its row is stored at the turn's end (claiming it) when `row` is given.
  const turn = async (words, row) => {
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem);
    if (row) stub.rowsBy.get(first.session).push(row);
    say('turn_completed');
    await wait(1500);
  };
  // Switched away and back, scrolled so the long reply's top sits 40 px above the transcript's top; then a new reply.
  const round = async () => {
    const s = await read();
    await scrollBy(s.top + 40);
    await wait(400);
    const left = await read();
    await pick(second, 2);
    const back = await pick(first, 41);
    await turn('A new reply while you read above.', null);
    const after = await read();
    return { left, back, after };
  };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await read()).bubbles >= 40 && !!(await tileOf(second.name)) && stub.streams.length > 0, 15000, `${first.name}'s forty rows`).catch(() => {});
  await wait(500);
  await turn(LONG, { seq: 41, role: 'assistant', source_markdown: LONG });
  const start = await read();
  precondition(`${first.name}'s forty stored rows and one long reply heard live, pinned to its end, with ${second.name}'s tile`, start.header === first.name && start.bubbles === 41 && start.gap < 2 && start.top !== null && start.top < -400 && !!(await tileOf(second.name)), start);
  const live = await round();
  check(`${first.name}'s long reply heard live, scrolled up, ${second.name} picked and ${first.name} again: the reply's top is where it was within 4 px, and a new reply while scrolled up lights Jump to latest's dot`,
    live.left.top !== null && Math.abs(live.left.top + 40) < 2 && live.left.gap > 2 && live.back.header === first.name && live.back.top !== null && Math.abs(live.back.top - live.left.top) <= 4 && live.back.button && !live.back.dot && live.after.dot, live);

  // Control: a fresh page, every row stored (the long reply too): the dot already shows.
  stub.rowsBy.set(first.session, [...rows, { seq: 41, role: 'assistant', source_markdown: LONG }]);
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await read()).bubbles >= 41 && stub.streams.length > 0, 15000, `${first.name}'s stored rows`).catch(() => {});
  await wait(500);
  const stored = await round();
  check(`control: ${first.name}'s rows all stored, scrolled up, ${second.name} picked and ${first.name} again: a new reply while scrolled up lights Jump to latest's dot`,
    stored.back.header === first.name && stored.back.button && !stored.back.dot && stored.after.dot, stored);
  stub.rowsBy.set(first.session, kept);
}
