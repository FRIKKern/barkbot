// A place kept after a live turn (app/src/chat/scroll-kept.ts's idOf, Transcript.tsx's `place`): a reply
// heard live keeps its local key in the page that heard it, while the replay after a remount keys its
// stored row seq-N. Before, the kept place named the local key: back on Ada, her live reply was not at
// the top it was left at, and the newest-seen bubble was never found, so a reply landing while scrolled
// up lit no dot on Jump to latest. Control: with only stored rows the dot already shows.
// Read on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea).
export async function scrollKeptLive({ check, precondition, ev, open, base, until, wait, click, say, stub, first, second }) {
  const kept = stub.rowsBy.get(first.session);
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const LIVE = `Live reply: ${'words enough to wrap the column many times, so this one reply is taller than the transcript. '.repeat(60).trim()}`;
  const stored = () => Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.` }));
  // One live turn on Ada's open stream; its row is stored at the turn's end, as Barkpark does.
  const reply = async (seq, text) => {
    await until(() => stub.streams.length === 1, 8000, 'one stream open').catch(() => {});
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: text } }); say('item_completed', textItem);
    stub.rowsBy.get(first.session).push({ seq, role: 'assistant', source_markdown: text });
    say('turn_completed');
    await wait(800);
  };
  const read = (row) => ev((row) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.textContent.includes(row));
    ok({
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      bubbles: document.querySelectorAll('.transcript .bubble').length,
      top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      dot: !!document.querySelector('button[aria-label="Jump to latest"] .jump-dot'),
    });
  }))), row);
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot, rows, row) => {
    const at = await tileOf(bot.name);
    if (at) await click(...at);
    await until(async () => { const s = await read(row); return s.header === bot.name && s.bubbles >= rows; }, 10000, `${bot.name}'s page`).catch(() => {});
    await wait(800);
  };
  // Ada's forty rows, then `live` live turns; `row` scrolled to 12 px below the top, Bea and Ada again, then a reply while scrolled up.
  const leaveAndReturn = async (live, row) => {
    stub.rowsBy.set(first.session, stored());
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await read(row)).bubbles >= 40 && !!(await tileOf(second.name)), 15000, `${first.name}'s forty rows`).catch(() => {});
    await wait(500);
    if (live) await reply(41, LIVE);
    const start = await read(row);
    await ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop += by; el.dispatchEvent(new Event('scroll')); }, (start.top ?? 0) - 12);
    await wait(400);
    const left = await read(row);
    await pick(second, 2, row);
    await pick(first, live ? 41 : 40, row);
    const back = await read(row);
    await reply(live ? 42 : 41, 'A new reply while you were scrolled up.');
    const after = await read(row);
    return { start, left, back, after };
  };

  const live = await leaveAndReturn(true, 'Live reply:');
  precondition(`${first.name}'s forty stored rows and a live reply taller than the transcript, its top left 12 px below the transcript's top`, live.start.bubbles >= 41 && live.start.gap < 2 && live.left.top !== null && Math.abs(live.left.top - 12) < 2 && live.left.gap > 100, live);
  check(`after a live turn with ${first.name}, scrolled up, ${second.name} picked and ${first.name} again: the live reply is at the same top within 4 px, and a reply landing while scrolled up shows Jump to latest's dot`,
    live.back.header === first.name && live.back.top !== null && Math.abs(live.back.top - live.left.top) <= 4 && !live.back.dot && live.after.dot && live.after.gap > 100, live);

  const control = await leaveAndReturn(false, 'Stored row 10:');
  check(`control: with only stored rows, ${first.name} opens at the 10th row and a reply landing while scrolled up shows the dot`,
    control.left.top !== null && control.back.top !== null && Math.abs(control.back.top - control.left.top) <= 4 && !control.back.dot && control.after.dot, control);
  stub.rowsBy.set(first.session, kept);
}
