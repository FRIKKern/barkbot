// A place kept after a live turn (app/src/chat/scroll-kept.ts namesOf, Transcript.tsx's `place`): a reply
// heard live keeps its local key once its stored row claims it, but the replay after a pick keys every
// row seq-N. Before, the kept row was never found (Ada opened at her end) and the replay never ended,
// so a reply landing while scrolled up showed no dot on Jump to latest. Ada's forty stored rows and
// one live reply, scrolled 40 px into that reply, Bea picked and Ada again: the reply is at the same
// top within 4 px; scrolled up a little more, a new reply lights the dot, which was dark till then. Control: with only stored
// rows (the 10th at the top), the dot already shows. Two bots, `first` (Ada, `session`) and `second` (Bea).
//
// And an answer heard in two parts, which has one stored row: 40 px into part two, it opens there again and not that far into part one,
// a second time too, and also where the row came, or did not, after the last scroll. Both parts end in the same wide code block, each
// scrolled to a column of its own: the browser's Back gives each its own again (app/src/components/ownPlace.ts).
export async function scrollKeptLive({ check, precondition, ev, open, base, until, wait, click, stub, say, first, second }) {
  const kept = stub.rowsBy.get(first.session);
  const stored = () => Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.` }));
  const REPLY = Array.from({ length: 30 }, (_, i) => `Live reply part ${i + 1}: a paragraph long enough to wrap the column, so thirty of them are taller than the window.`).join('\n\n');
  // A stored row written straight to the open stream, as Barkpark sends it after a turn.
  const row = (r) => stub.streams.forEach((res) => res.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`));
  const read = (text) => ev((text) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.textContent.includes(text));
    const jump = document.querySelector('button[aria-label="Jump to latest"]');
    ok({
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      bubbles: document.querySelectorAll('.transcript .bubble').length,
      top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      button: !!jump,
      dot: !!jump?.querySelector('.jump-dot'),
    });
  }))), text);
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot, rows, text) => {
    const at = await tileOf(bot.name);
    if (at) await click(...at);
    await until(async () => { const s = await read(text); return s.bot === bot.id && s.header === bot.name && s.bubbles >= rows; }, 10000, `${bot.name}'s page`).catch(() => {});
    await wait(800);
    const s = await read(text);
    precondition(`a press on ${bot.name}'s tile opens her page, with ${rows} messages or more`, s.bot === bot.id && s.header === bot.name && s.bubbles >= rows, s);
    return s;
  };
  const scroll = (by) => ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop = by === 'end' ? el.scrollHeight : el.scrollTop + by; el.dispatchEvent(new Event('scroll')); }, by);
  const reply = (text) => { say('turn_started'); say('text_delta', { native: { delta: text } }); say('turn_completed'); };
  // Ada opened fresh (a navigation: no place kept yet) on her forty stored rows, with Bea's tile.
  const start = async (text) => {
    stub.rowsBy.set(first.session, stored());
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await read(text)).bubbles >= 40 && stub.streams.length > 0 && !!(await tileOf(second.name)), 15000, `${first.name}'s forty rows`).catch(() => {});
    await wait(500);
  };
  // Back on Ada scrolled up, scrolled 200 px further up (a reader's own scroll), and a new reply lands live. `before`: just before that.
  const fresh = async (tag) => {
    await scroll(-200);
    await wait(400);
    const NEW = `A new reply after the switch (${tag}).`;
    const before = await read(NEW);
    reply(NEW);
    await until(async () => (await read(NEW)).top !== null, 5000, 'the new reply').catch(() => {});
    await until(async () => (await read(NEW)).dot, 2000, 'the dot').catch(() => {});
    return { before, ...(await read(NEW)) };
  };
  // A lit dot counts only where the button had none before the reply, and the reply is there: one lit by the rows read again is no news.
  const lights = (d) => d.before.button && !d.before.dot && d.before.top === null && d.top !== null && d.gap > 100 && d.button && d.dot;

  await start('Live reply part 1:');
  reply(REPLY);
  await until(async () => (await read('Live reply part 1:')).top !== null, 5000, 'the live reply').catch(() => {});
  // Its stored row claims the live bubble, as after any turn; the replay after a pick sends it too.
  const claim = { seq: 41, role: 'assistant', source_markdown: REPLY };
  row(claim);
  stub.rowsBy.set(first.session, [...stored(), claim]);
  await wait(500);
  const live = await read('Live reply part 1:');
  precondition(`${first.name}'s forty stored rows and a live reply taller than the window, pinned to its end, with ${second.name}'s tile`,
    live.header === first.name && live.bubbles === 41 && live.gap !== null && live.gap < 2 && live.top !== null && live.top < -500 && !!(await tileOf(second.name)), live);

  // The live reply's top 40 px above the transcript's top: it is the top row.
  await scroll(live.top + 40);
  await wait(400);
  const left = await read('Live reply part 1:');
  await pick(second, 2, 'Live reply part 1:');
  const back = await pick(first, 41, 'Live reply part 1:');
  check(`a live reply scrolled 40 px into, ${second.name} picked and ${first.name} again: the reply is at the same top within 4 px, with Jump to latest`,
    left.top !== null && Math.abs(left.top + 40) < 2 && left.gap > 400 && back.header === first.name && back.top !== null && Math.abs(back.top - left.top) <= 4 && back.button, { left, back });
  const dot = await fresh('live');
  check(`after the live turn and the switch, a reply landing while scrolled up lights Jump to latest's dot`, lights(dot), { dot });

  // An answer in two parts, each taller than the window. One row for both.
  const TEXT = { native: { params: { item: { type: 'text' } } } }, TWO = 'Part two line 1:';
  const FENCE = `\`\`\`text\n${'made up words on one long line, '.repeat(12)}\n\`\`\``;
  const PARTS = ['one', 'two'].map((n) => [...Array.from({ length: 30 }, (_, i) => `Part ${n} line ${i + 1}: a paragraph long enough to wrap the column, so thirty of them are taller than the window.`), FENCE].join('\n\n'));
  const both = { seq: 41, role: 'assistant', source_markdown: PARTS.join('\n\n') };
  const inTwo = async () => {
    await start(TWO);
    say('turn_started');
    for (const words of PARTS) { say('item_started', TEXT); say('text_delta', { native: { delta: words } }); say('item_completed', TEXT); }
    say('turn_completed');
    await until(async () => (await read(TWO)).top !== null, 5000, 'part two').catch(() => {});
    await wait(500);
    const s = await read(TWO);
    precondition(`${first.name}'s forty stored rows and a live answer in two parts, pinned to its end`, s.header === first.name && s.bubbles === 42 && s.gap !== null && s.gap < 2 && s.top !== null && s.top < -500, s);
    await scroll(s.top + 40);
    await wait(400);
    return read(TWO);
  };
  const stays = (a, b) => a.top !== null && a.gap > 400 && b.header === first.name && b.bubbles === 42 && b.top !== null && Math.abs(b.top - a.top) <= 4 && b.button;

  await inTwo();
  row(both);
  stub.rowsBy.set(first.session, [...stored(), both]);
  await wait(500);
  await scroll(5); // so that its place is kept once more, now that it has its row
  await wait(400);
  const deep = await read(TWO);
  await pick(second, 2, TWO);
  const once = await pick(first, 42, TWO);
  check(`${first.name}'s answer in two parts, part two scrolled 45 px into, ${second.name} picked and ${first.name} again: part two is at the same top within 4 px`, Math.abs(deep.top + 45) < 2 && stays(deep, once), { deep, once });
  await scroll(20);
  await wait(400);
  const deeper = await read(TWO);
  await pick(second, 2, TWO);
  const twice = await pick(first, 42, TWO);
  check('and once more, 20 px further down in part two', once.top !== null && Math.abs(deeper.top - once.top + 20) < 2 && stays(deeper, twice), { once, deeper, twice });

  // Its row comes after the last scroll, or not while she is open: then her words have no number of their own when she is left. By Back.
  const blocks = () => ev(() => { const all = [...document.querySelectorAll('.transcript .bubble-text pre')].slice(-2); return { at: all.map((e) => e.scrollLeft), room: all.map((e) => e.scrollWidth - e.clientWidth), names: all.map((e) => e.dataset.scrollRestorationId ?? null) }; });
  for (const [when, comes] of [['which came after the last scroll', true], ['which had not come when she was left', false]]) {
    const from = await inTwo();
    await ev(() => { const [one, two] = [...document.querySelectorAll('.transcript .bubble-text pre')].slice(-2); one.scrollLeft = 30; two.scrollLeft = 80; });
    if (comes) row(both);
    stub.rowsBy.set(first.session, [...stored(), both]);
    await wait(500);
    const [set, before] = [await blocks(), await read(TWO)];
    precondition(`the same code block in both parts has 120 px to scroll and stands at 30 and at 80, and the row moved nothing`, set.room.length === 2 && set.room.every((n) => n >= 120) && Math.abs(set.at[0] - 30) <= 1 && Math.abs(set.at[1] - 80) <= 1 && Math.abs(before.top - from.top) < 1, { set, from, before });
    await pick(second, 2, TWO);
    await ev(() => history.back());
    await until(async () => { const s = await read(TWO); return s.bot === first.id && s.header === first.name && s.bubbles >= 42; }, 10000, `Back to ${first.name}`).catch(() => {});
    await wait(800);
    const [now, home] = [await blocks(), await read(TWO)];
    check(`Back to an answer in two parts with one row, ${when}: part two is at the same top within 4 px`, Math.abs(before.top + 40) < 2 && stays(before, home), { before, home });
    check('and each part has its code block where it stood in it, under the name it had', now.at.length === 2 && now.at.every((n, i) => Math.abs(n - set.at[i]) <= 1) && now.names.every((n, i) => n && n === set.names[i]) && now.names[0] !== now.names[1], { set, now });
    if (!comes) continue;
    const lit = await fresh('two parts');
    check("and a reply landing while scrolled up lights Jump to latest's dot", lights(lit), { lit });
  }

  // Control: only stored rows (the 10th at the top, 12 px down): the dot already shows.
  await start('Stored row 10:');
  const s = await read('Stored row 10:');
  await scroll(s.top - 12);
  await wait(400);
  await pick(second, 2, 'Stored row 10:');
  const stay = await pick(first, 40, 'Stored row 10:');
  const control = await fresh('stored');
  check(`control: with only stored rows, ${second.name} picked and ${first.name} again, a reply landing while scrolled up lights the dot`,
    stay.header === first.name && stay.button && lights(control), { stay, control });
  stub.rowsBy.set(first.session, kept);
}
