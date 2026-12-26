// Coming back to a bot opens its conversation where you left it scrolled (app/src/chat/scroll-kept.ts,
// Transcript.tsx's `place`): Ada's forty stored rows scrolled so the 10th sits at the top, Bea picked
// and Ada again, show the 10th at the same top within 4 px, with Jump to latest. Before this a pick
// remounted the transcript pinned to its end. Control: left at its end, Ada opens at its end.
// Read on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea).
//
// And what else scrolls: both bots have the same reply, two code blocks of the same words and a wide table, and a panel lower than
// what it holds. Ada's are scrolled and Bea is picked: hers stand at their start. The router gives a page it goes to the scroll places
// of the page it left, by the spot in the page, so without a name of their own (app/src/components/ownPlace.ts, Details.tsx) they
// stood where Ada's had. Bea is seen once before: only then are her words there as the router gives the places out.
// Control: the browser's Back gives Ada's their places again, each block its own.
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

  // The panel, the code blocks and the table.
  const other = stub.prefs.get(`barkbot.bot.${second.id}`)?.session_id, keptOther = stub.rowsBy.get(other);
  const fence = `\`\`\`text\n${'made up words on one long line, '.repeat(12)}\n\`\`\``;
  const columns = Array.from({ length: 10 }, (_, i) => `Madeupcolumn${i}`);
  const table = [columns, columns.map(() => '---'), columns.map((_, i) => `cell${i}`)].map((r) => `| ${r.join(' | ')} |`).join('\n');
  const reply = [fence, 'The same once more:', fence, 'And a table:', table].join('\n\n');
  const same = () => [{ seq: 1, role: 'user', source_markdown: 'Show me the made-up lines.' }, { seq: 2, role: 'assistant', source_markdown: reply }];
  const places = () => ev(() => {
    const codes = [...document.querySelectorAll('.transcript .bubble-text pre')], wide = document.querySelector('.transcript .table-box'), panel = document.querySelector('.details-body');
    return {
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      at: { code: codes[0]?.scrollLeft ?? null, second: codes[1]?.scrollLeft ?? null, table: wide?.scrollLeft ?? null, panel: panel?.scrollTop ?? null },
      room: [...codes, wide].map((x) => (x ? x.scrollWidth - x.clientWidth : 0)).concat(panel ? panel.scrollHeight - panel.clientHeight : 0),
    };
  });
  const near = (a, b) => a !== null && Math.abs(a - b) <= 1;
  const scrolls = (p, bot) => p.header === bot.name && p.room.length === 4 && p.room.every((n) => n >= 120);
  try {
    stub.rowsBy.set(first.session, same());
    stub.rowsBy.set(other, same());
    await open(`${base}/?bot=${first.id}`);
    // A low panel, as in a low window. The style stays through a pick.
    await ev(() => document.head.append(Object.assign(document.createElement('style'), { textContent: '.details-body { flex: none !important; height: 200px !important; }' })));
    await until(async () => scrolls(await places(), first), 15000, `${first.name}'s reply`).catch(() => {});
    await pick(second, 2);
    const seen = await places();
    await pick(first, 2);
    const before = await places();
    precondition(`${first.name}'s and ${second.name}'s two code blocks, table and panel all have 120 px to scroll`, !!other && scrolls(seen, second) && scrolls(before, first), { other, seen, before });

    await ev(() => {
      document.querySelectorAll('.transcript .bubble-text pre')[1].scrollLeft = 110;
      document.querySelector('.transcript .table-box').scrollLeft = 90;
      document.querySelector('.details-body').scrollTop = 70;
    });
    await wait(400);
    const set = await places();
    precondition(`${first.name}'s second code block, table and panel are scrolled`, near(set.at.second, 110) && near(set.at.table, 90) && near(set.at.panel, 70) && near(set.at.code, 0), set);

    await pick(second, 2);
    const picked = await places();
    check(`${first.name}'s panel scrolled and ${second.name} picked: her panel stands at its top`, scrolls(picked, second) && near(picked.at.panel, 0), { set, picked });
    check(`${first.name}'s code block and table scrolled aside and ${second.name} picked: hers stand at their start`, scrolls(picked, second) && near(picked.at.code, 0) && near(picked.at.second, 0) && near(picked.at.table, 0), { set, picked });

    await ev(() => history.back());
    await until(async () => (await places()).header === first.name, 10000, `Back to ${first.name}`).catch(() => {});
    await wait(800);
    const again2 = await places();
    check(`control: Back gives ${first.name}'s panel, second code block and table their places again, and her first block, of the same words, stands at its start`,
      scrolls(again2, first) && near(again2.at.panel, 70) && near(again2.at.second, 110) && near(again2.at.table, 90) && near(again2.at.code, 0), { set, again2 });
  } finally {
    stub.rowsBy.set(first.session, kept);
    if (other) stub.rowsBy.set(other, keptOther);
  }
}
