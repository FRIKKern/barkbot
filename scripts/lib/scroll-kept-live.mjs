// A place kept after a live turn (app/src/chat/scroll-kept.ts keyOf, Transcript.tsx's `place`): a reply
// heard live keeps its local key once its stored row claims it, but the replay after a pick keys every
// row seq-N. Before, the kept row was never found (Ada opened at her end) and the replay never ended,
// so a reply landing while scrolled up showed no dot on Jump to latest. Ada's forty stored rows and
// one live reply, scrolled 40 px into that reply, Bea picked and Ada again: the reply is at the same
// top within 4 px; scrolled up a little more, a new reply lights the dot. Control: with only stored
// rows (the 10th at the top), the dot already shows. Two bots, `first` (Ada, `session`) and `second` (Bea).
// And with no row sent to the open stream, as Barkpark does it: it stores a turn as ONE row at its end and sends it only when a stream
// opens. The words you read, in the second message of such a turn, are at the same top after the switch, and a new reply lights the dot.
// Long replies come while you are away: back at your place with the New line below it, Jump to latest goes to the end, and there
// you stay when the next reply lands. Before, that reply took you back up to the New line.
// A short reply fits on return to the end. The next long reply should keep you there without a jump.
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
    return read(text);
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
  // Back on Ada scrolled up, scrolled 200 px further up (a reader's own scroll), and a new reply lands live.
  const fresh = async (tag) => {
    await scroll(-200);
    await wait(400);
    const NEW = `A new reply after the switch (${tag}).`;
    reply(NEW);
    await until(async () => (await read(NEW)).top !== null, 5000, 'the new reply').catch(() => {});
    await until(async () => (await read(NEW)).dot, 2000, 'the dot').catch(() => {});
    return read(NEW);
  };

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
  check(`after the live turn and the switch, a reply landing while scrolled up lights Jump to latest's dot`, dot.gap > 100 && dot.button && dot.dot, { dot });

  // A turn of two messages, stored as one row that no open stream is told of. Before, nothing named the kept message after the switch:
  // Ada opened at her end. Its second message is left with its third paragraph 12 px down.
  const AT = 'Garden part 3:', LOOK = 'I will look in the garden first.', GARDEN = REPLY.replaceAll('Live reply part', 'Garden part');
  const words = (text) => ev((text) => {
    const el = document.querySelector('.transcript'), p = [...el.querySelectorAll('.bubble-text > p')].find((x) => x.textContent.startsWith(text)), jump = document.querySelector('button[aria-label="Jump to latest"]');
    return { top: p ? p.getBoundingClientRect().top - el.getBoundingClientRect().top : null, first: p?.parentElement.firstElementChild.textContent.slice(0, 14) ?? null, bubbles: el.querySelectorAll('.bubble').length, gap: el.scrollHeight - el.scrollTop - el.clientHeight, button: !!jump, dot: !!jump?.querySelector('.jump-dot') };
  }, text);
  const textItem = { native: { params: { item: { type: 'text' } } } };
  // At the end as the turn lands: the newest message seen is then one of its own, with a key of the page's.
  await scroll('end');
  await wait(400);
  say('turn_started'); say('text_delta', { native: { delta: LOOK } }); say('item_completed', textItem); say('text_delta', { native: { delta: GARDEN } }); say('turn_completed');
  await until(async () => (await words(AT)).top !== null, 5000, 'the two messages').catch(() => {});
  await wait(500); // the message slides into place, and the Working line goes
  stub.rowsBy.set(first.session, [...stored(), claim, { seq: 42, role: 'assistant', source_markdown: 'A new reply after the switch (live).' }, { seq: 43, role: 'assistant', source_markdown: `${LOOK}\n\n${GARDEN}` }]);
  await scroll((await words(AT)).top - 12);
  await wait(400);
  const leftWords = await words(AT);
  precondition(`${first.name}'s last turn stands as two messages, the second left with its third paragraph 12 px down and more than a window below`,
    leftWords.bubbles === 44 && leftWords.first === 'Garden part 1:' && Math.abs(leftWords.top - 12) < 2 && leftWords.gap > 400 && !leftWords.dot, { leftWords });
  await pick(second, 2, AT);
  await pick(first, 43, AT);
  const backWords = await words(AT);
  check(`a turn whose row no open stream was told of, ${second.name} picked and ${first.name} again: the words read are at the same top within 4 px, in the turn's one row, with Jump to latest and no dot`,
    backWords.bubbles === 43 && backWords.first === LOOK.slice(0, 14) && backWords.top !== null && Math.abs(backWords.top - leftWords.top) <= 4 && backWords.button && !backWords.dot, { leftWords, backWords });
  const later = await fresh('not told of');
  check(`after that switch too, a reply landing while scrolled up lights Jump to latest's dot`, later.gap > 100 && later.button && later.dot, { later });

  // Control: only stored rows (the 10th at the top, 12 px down): the dot already shows.
  await start('Stored row 10:');
  const s = await read('Stored row 10:');
  await scroll(s.top - 12);
  await wait(400);
  await pick(second, 2, 'Stored row 10:');
  const stay = await pick(first, 40, 'Stored row 10:');
  const control = await fresh('stored');
  check(`control: with only stored rows, ${second.name} picked and ${first.name} again, a reply landing while scrolled up lights the dot`,
    stay.header === first.name && stay.button && control.gap > 100 && control.button && control.dot, { stay, control });

  // Two long replies stored while Bea is open. No wheel and no finger here: either would tell the page that the opening is over.
  stub.rowsBy.set(first.session, [...stored(), 'A new reply after the switch (stored).', REPLY, GARDEN].map((r, i) => (typeof r === 'string' ? { seq: i + 1, role: 'assistant', source_markdown: r } : r)));
  await pick(second, 2, 'Stored row 10:');
  const newLine = () => ev(() => { const el = document.querySelector('.transcript'), n = el.querySelector('.new-line'); return n ? n.getBoundingClientRect().top - el.getBoundingClientRect().top : null; });
  const came = { ...(await pick(first, 43, 'Stored row 10:')), line: await newLine() };
  precondition(`${first.name} is back at her place, with the New line below it, two long replies under that and Jump to latest`, came.button && came.dot && came.gap > 2000 && came.line > 0, { came });
  const jumpAt = await ev(() => { const r = document.querySelector('button[aria-label="Jump to latest"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (jumpAt) await click(...jumpAt);
  await until(async () => { const s = await read('Stored row 10:'); return s.gap < 2 && !s.button; }, 5000, 'the end').catch(() => {});
  const NEXT = 'One more reply, at the end.';
  reply(NEXT);
  await until(async () => (await read(NEXT)).top !== null, 5000, 'the next reply').catch(() => {});
  await wait(400);
  const stays = { ...(await read(NEXT)), line: await newLine() };
  check('Jump to latest pressed there goes to the end, and the next reply finds you at the end: not back up at the New line, which stands where it stood', stays.top !== null && stays.gap < 2 && !stays.button && stays.line < -1000, { came, stays });

  // Leave at the end this time. One short reply fits on return. From here on nobody touches the transcript.
  const SHORT = 'One short reply while away.';
  await start('Stored row 40:');
  const end = await read('Stored row 40:');
  const away = await pick(second, 2, SHORT);
  precondition(`${first.name} left at the end of forty rows and ${second.name} open`,
    end.header === first.name && end.bubbles === 40 && end.top !== null && Math.abs(end.gap) < 2 && !end.button && away.header === second.name && away.bot === second.id, { end, away });
  stub.rowsBy.set(first.session, [...stored(), { seq: 41, role: 'assistant', source_markdown: SHORT }]);
  await pick(first, 41, SHORT);
  await wait(500); // with pick's 800 ms, past stored-known's second of quiet
  const fit = { ...(await read(SHORT)), line: await ev(() => {
    const el = document.querySelector('.transcript'), line = el.querySelector('.new-line')?.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return line && line.height > 0 && line.top >= box.top + parseFloat(getComputedStyle(el).paddingTop) && line.bottom <= box.bottom ? line.top - box.top : null;
  }) };
  precondition(`${first.name} back at the end with New in sight above the short reply`,
    fit.header === first.name && fit.bubbles === 41 && fit.line !== null && fit.top > fit.line && Math.abs(fit.gap) < 2 && !fit.button, { fit });
  reply(REPLY);
  await until(async () => (await read('Live reply part 30:')).top !== null, 5000, 'the long live reply').catch(() => {});
  await wait(400);
  const after = { ...(await read('Live reply part 30:')), line: await newLine() };
  check('after a short unread reply fits, the next long live reply keeps its end in view, with New above and no Jump to latest',
    after.header === first.name && after.bubbles === 42 && after.top !== null && after.top < -500 && after.line !== null && after.line < after.top && Math.abs(after.gap) < 2 && !after.button, { fit, after });
  stub.rowsBy.set(first.session, kept);
}
