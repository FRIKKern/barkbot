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
export async function scrollKeptLive(options) {
  const { stub, first } = options;
  const kept = stub.rowsBy.get(first.session);
  try {
    await run(options);
  } finally {
    stub.rowsBy.set(first.session, kept);
  }
}

async function run({ check, precondition, ev, open, base, until, click, stub, say, first, second }) {
  const stored = () => Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.` }));
  const REPLY = Array.from({ length: 30 }, (_, i) => `Live reply part ${i + 1}: a paragraph long enough to wrap the column, so thirty of them are taller than the window.`).join('\n\n');
  // A stored row written straight to the open stream, as Barkpark sends it after a turn.
  const row = (r) => stub.streams.forEach((res) => res.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`));
  const read = (text) => ev((text) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.textContent.includes(text));
    const jump = document.querySelector('button[aria-label="Jump to latest"]');
    const last = [...document.querySelectorAll('.transcript .bubble-text')].at(-1);
    const box = el?.getBoundingClientRect(), tail = last?.getBoundingClientRect();
    ok({
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      known: document.querySelector('.convo-head .share')?.dataset.stored === 'known',
      status: el?.querySelector('.sr-status')?.textContent,
      working: !!el?.querySelector('.working'),
      entering: !!last?.closest('.bubble')?.getAnimations().some((a) => a.animationName === 'bubble-in'),
      inView: !!tail && tail.height > 0 && tail.top >= box.top && tail.bottom <= box.bottom,
      bubbles: document.querySelectorAll('.transcript .bubble').length,
      top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      button: !!jump,
      dot: !!jump?.querySelector('.jump-dot'),
      description: jump?.getAttribute('aria-description') ?? null,
      key: last?.closest('[data-key]')?.dataset.key,
      words: last && [...last.children].map((p) => p.textContent.trim()).join('\n\n'),
    });
  }))), text);
  const atEnd = (s) => s.gap !== null && Math.abs(s.gap) < 2 && !s.button;
  const plain = (s) => s.button && !s.dot && s.description === null;
  const news = (s) => s.button && s.dot && s.description === 'New reply below';
  const waitFor = async (text, holds, what) => {
    let s;
    await until(async () => {
      s = await read(text);
      return !s.entering && holds(s);
    }, 10000, what);
    return s;
  };
  const lastKept = () => ev(async (session) => (await import('/src/chat/scroll-kept.ts')).keptAt(session)?.last ?? null, first.session);
  const newStream = (before) => stub.streams.some((r) => r.sid === first.session && !before.has(r));
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot, rows, text) => {
    const from = bot === first ? second : first, before = await read(text);
    const at = await tileOf(bot.name);
    precondition(`${from.name} open with ${bot.name}'s tile`, before.bot === from.id && before.header === from.name && before.bubbles > 0 && !!at, { before, at });
    const streams = new Set(stub.streams);
    await click(...at);
    return waitFor(text, (s) => s.bot === bot.id && s.header === bot.name && s.bubbles === rows && s.key === `seq-${rows}` &&
      (bot === second ? s.top === null && !s.button : newStream(streams) && s.known), `${bot.name}'s own rows after the switch`);
  };
  const scroll = (by) => ev((by) => { const el = document.querySelector('.transcript'); el.scrollTop = by === 'end' ? el.scrollHeight : el.scrollTop + by; el.dispatchEvent(new Event('scroll')); }, by);
  const reply = (text) => { say('turn_started'); say('text_delta', { native: { delta: text } }); say('turn_completed'); };
  // Ada opened fresh (a navigation: no place kept yet) on her forty stored rows, with Bea's tile.
  const start = async (text) => {
    stub.rowsBy.set(first.session, stored());
    const streams = new Set(stub.streams);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => {
      const s = await read(text);
      return s.bot === first.id && s.header === first.name && s.bubbles === 40 && s.key === 'seq-40' && atEnd(s) && !s.entering &&
        newStream(streams) && !!(await tileOf(second.name));
    }, 15000, `${first.name}'s forty rows`);
  };
  // Back on Ada scrolled up, scrolled 200 px further up (a reader's own scroll), and a new reply lands live.
  const fresh = async (tag) => {
    const NEW = `A new reply after the switch (${tag}).`;
    const back = await read(NEW);
    precondition('back above the end before scrolling further', back.gap > 0 && plain(back) && back.top === null, back);
    await scroll(-200);
    const before = await waitFor(NEW, (s) => s.gap > back.gap + 100, 'the scroll further up');
    precondition('scrolled up with neither the new reply nor its dot yet', plain(before) && before.top === null, before);
    reply(NEW);
    return waitFor(NEW, (s) => s.bubbles === before.bubbles + 1 && s.top !== null && s.words === NEW && news(s), 'the new reply and its dot');
  };

  await start('Live reply part 1:');
  const empty = await read('Live reply part 1:');
  precondition('no live reply yet', atEnd(empty) && empty.top === null && empty.bubbles === 40, empty);
  reply(REPLY);
  await waitFor('Live reply part 1:', (s) => s.top !== null && s.key?.startsWith('local-') && s.words === REPLY && atEnd(s), 'the live reply');
  // Its stored row claims the live bubble, as after any turn; the replay after a pick sends it too.
  const claim = { seq: 41, role: 'assistant', source_markdown: REPLY };
  const drawn = () => ev(async (session) => (await import('/src/chat/seen.ts')).seenSeq(session), first.session);
  await until(async () => await drawn() === 40, 10000, 'only the forty stored rows numbered');
  row(claim);
  stub.rowsBy.set(first.session, [...stored(), claim]);
  await until(async () => await drawn() === 41, 10000, 'the claim drawn');
  const live = await waitFor('Live reply part 1:', (s) => !s.working && atEnd(s), 'the end after the claim');
  precondition(`${first.name}'s forty stored rows and a live reply taller than the window, pinned to its end, with ${second.name}'s tile`,
    live.header === first.name && live.bubbles === 41 && live.gap !== null && live.gap < 2 && live.top !== null && live.top < -500 && !!(await tileOf(second.name)), live);

  // The live reply's top 40 px above the transcript's top: it is the top row.
  await scroll(live.top + 40);
  const left = await waitFor('Live reply part 1:', (s) => s.top !== null && Math.abs(s.top + 40) < 2 && s.gap > 400 && plain(s), '40 px into the live reply');
  precondition('the claimed live reply is kept by number', left.key?.startsWith('local-') && await lastKept() === 'seq-41', left);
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
  precondition('above the live reply with its dot before going down', news(dot) && dot.gap > 100, dot);
  await scroll('end');
  const bottom = await waitFor(AT, atEnd, 'the end before the garden turn');
  precondition('neither garden message yet', bottom.bubbles === 42 && bottom.top === null && (await read(LOOK)).top === null, bottom);
  say('turn_started'); say('text_delta', { native: { delta: LOOK } }); say('item_completed', textItem); say('text_delta', { native: { delta: GARDEN } }); say('turn_completed');
  const garden = await waitFor(AT, (s) => s.bubbles === 44 && s.words === GARDEN && !s.working && atEnd(s), 'the two messages at the end');
  const paragraph = await words(AT);
  precondition('both garden messages landed', (await read(LOOK)).top !== null && paragraph.top !== null && paragraph.top < 0, garden);
  stub.rowsBy.set(first.session, [...stored(), claim, { seq: 42, role: 'assistant', source_markdown: 'A new reply after the switch (live).' }, { seq: 43, role: 'assistant', source_markdown: `${LOOK}\n\n${GARDEN}` }]);
  await scroll(paragraph.top - 12);
  await until(async () => (await words(AT)).button && await lastKept() === garden.key, 10000, 'the second garden message kept');
  const leftWords = await words(AT);
  precondition(`${first.name}'s last turn stands as two messages, the second left with its third paragraph 12 px down and more than a window below`,
    leftWords.bubbles === 44 && leftWords.first === 'Garden part 1:' && leftWords.top !== null && Math.abs(leftWords.top - 12) < 2 && leftWords.gap > 400 && !leftWords.dot, { leftWords });
  await pick(second, 2, AT);
  await pick(first, 43, AT);
  const backWords = await words(AT);
  check(`a turn whose row no open stream was told of, ${second.name} picked and ${first.name} again: the words read are at the same top within 4 px, in the turn's one row, with Jump to latest and no dot`,
    backWords.bubbles === 43 && backWords.first === LOOK.slice(0, 14) && backWords.top !== null && Math.abs(backWords.top - leftWords.top) <= 4 && backWords.button && !backWords.dot, { leftWords, backWords });
  const later = await fresh('not told of');
  check(`after that switch too, a reply landing while scrolled up lights Jump to latest's dot`, later.gap > 100 && later.button && later.dot, { later });

  // Two live updates become one list above the report when the turn comes back as one row.
  await start(AT);
  const updates = ['- Watered the roses.', '- Pruned the apple tree.'];
  say('turn_started');
  for (const delta of updates) {
    say('text_delta', { native: { delta } });
    say('item_completed', textItem);
  }
  say('text_delta', { native: { delta: GARDEN } });
  say('turn_completed');
  const report = await waitFor(AT, (s) => s.bubbles === 43 && s.words === GARDEN && !s.working && atEnd(s), 'two updates and the report');
  const third = await words(AT);
  precondition('the report starts in its own bubble with its third paragraph above the window', third.first === 'Garden part 1:' && third.top < 0, third);
  await scroll(third.top - 12);
  await until(async () => (await words(AT)).button && await lastKept() === report.key, 10000, 'the report saved above the end');
  const reading = await words(AT);
  precondition('reading the third paragraph below two updates', Math.abs(reading.top - 12) < 2 && reading.gap > 400, reading);
  await pick(second, 2, AT);
  stub.rowsBy.set(first.session, [...stored(), { seq: 41, role: 'assistant', source_markdown: [...updates, GARDEN].join('\n\n') }]);
  await pick(first, 41, AT);
  const returned = await words(AT);
  const items = await ev(() => document.querySelectorAll('.transcript [data-key="seq-41"] .bubble-text > ul:first-child > li').length);
  check('back after two updates join into one list, the same report paragraph is still at the top',
    items === 2 && returned.top !== null && Math.abs(returned.top - reading.top) <= 4 && returned.button, { reading, returned, items });

  // Control: only stored rows (the 10th at the top, 12 px down): the dot already shows.
  await start('Stored row 10:');
  const s = await read('Stored row 10:');
  precondition('row 10 above the window before scrolling', atEnd(s) && s.top !== null && s.top < -400, s);
  await scroll(s.top - 12);
  await waitFor('Stored row 10:', (s) => s.top !== null && Math.abs(s.top - 12) < 2 && plain(s), 'row 10 at the top');
  await pick(second, 2, 'Stored row 10:');
  const stay = await pick(first, 40, 'Stored row 10:');
  precondition('row 10 back before the stored control', stay.top !== null && Math.abs(stay.top - 12) <= 4 && plain(stay), stay);
  const control = await fresh('stored');
  check(`control: with only stored rows, ${second.name} picked and ${first.name} again, a reply landing while scrolled up lights the dot`,
    stay.header === first.name && stay.button && control.gap > 100 && control.button && control.dot, { stay, control });

  // Two long replies stored while Bea is open. No wheel and no finger here: either would tell the page that the opening is over.
  const newLine = () => ev(() => { const el = document.querySelector('.transcript'), n = el.querySelector('.new-line'); return n ? n.getBoundingClientRect().top - el.getBoundingClientRect().top : null; });
  precondition('no New line or long replies yet', await newLine() === null && (await read(AT)).top === null && (await read('Live reply part 1:')).top === null, control);
  await pick(second, 2, 'Stored row 10:');
  precondition('no New line on Bea before returning to the two long replies', await newLine() === null, control);
  stub.rowsBy.set(first.session, [...stored(), 'A new reply after the switch (stored).', REPLY, GARDEN].map((r, i) => (typeof r === 'string' ? { seq: i + 1, role: 'assistant', source_markdown: r } : r)));
  const came = { ...(await pick(first, 43, 'Stored row 10:')), line: await newLine() };
  precondition(`${first.name} is back at her place, with the New line below it, two long replies under that and Jump to latest`,
    news(came) && came.gap > 2000 && came.line > 0 && came.words === GARDEN && (await read('Live reply part 30:')).top > came.line, { came });
  const jumpAt = await ev(() => { const r = document.querySelector('button[aria-label="Jump to latest"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  precondition('Jump to latest can be pressed', !!jumpAt, { jumpAt });
  await click(...jumpAt);
  const NEXT = 'One more reply, at the end.';
  const jumped = await waitFor(NEXT, atEnd, 'the end');
  precondition('at the end of both long replies before the next', jumped.bubbles === 43 && jumped.words === GARDEN && jumped.top === null && await newLine() < -1000, jumped);
  reply(NEXT);
  await waitFor(NEXT, (s) => s.top !== null && s.bubbles === 44 && s.words === NEXT && !s.working, 'the next reply');
  const stays = { ...(await read(NEXT)), line: await newLine() };
  check('Jump to latest pressed there goes to the end, and the next reply finds you at the end: not back up at the New line, which stands where it stood', stays.top !== null && atEnd(stays) && stays.line < -1000, { came, stays });

  // Leave at the end this time. One short reply fits on return. From here on nobody touches the transcript.
  const SHORT = 'One short reply while away.';
  await start('Stored row 40:');
  const end = await read('Stored row 40:');
  precondition('no New line or short reply yet', atEnd(end) && end.top !== null && await newLine() === null && (await read(SHORT)).top === null, end);
  const away = await pick(second, 2, SHORT);
  precondition(`${first.name} left at the end of forty rows and ${second.name} open`,
    end.header === first.name && end.bubbles === 40 && end.top !== null && atEnd(end) && away.header === second.name && away.bot === second.id && await newLine() === null, { end, away });
  stub.rowsBy.set(first.session, [...stored(), { seq: 41, role: 'assistant', source_markdown: SHORT }]);
  await pick(first, 41, SHORT);
  const fit = { ...(await read(SHORT)), line: await ev(() => {
    const el = document.querySelector('.transcript'), line = el.querySelector('.new-line')?.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return line && line.height > 0 && line.top >= box.top + parseFloat(getComputedStyle(el).paddingTop) && line.bottom <= box.bottom ? line.top - box.top : null;
  }) };
  precondition(`${first.name} back at the end with New in sight above the short reply`,
    fit.header === first.name && fit.bubbles === 41 && fit.line !== null && fit.top > fit.line && atEnd(fit), { fit });
  precondition('opening settled before the long reply', fit.known && (await read('Live reply part 30:')).top === null, fit);
  reply(REPLY);
  await waitFor('Live reply part 30:', (s) => s.top !== null && s.words === REPLY && !s.working, 'the long live reply');
  const after = { ...(await read('Live reply part 30:')), line: await newLine() };
  check('after a short unread reply fits, the next long live reply keeps its end in view, with New above and no Jump to latest',
    after.header === first.name && after.bubbles === 42 && after.top !== null && after.top < -500 && after.line !== null && after.line < after.top && atEnd(after), { fit, after });

  // Only while Bea is open does Ada get row 41. Its last words can be new, or already read by scrolling down.
  const anchor = 'Stored row 20:', prefix = 'Checking.';
  const here = () => read(anchor);
  const upToAnchor = async (s) => {
    precondition('at the end with row 20 above the window', atEnd(s) && s.inView && s.top !== null && s.top < -400, s);
    await scroll(s.top - 12);
    return waitFor(anchor, (s) => s.button && s.top !== null && Math.abs(s.top - 12) < 2 && s.gap > 400, 'row 20 at the top');
  };
  for (const course of ['space', 'away', 'read']) {
    await start(anchor);
    const initial = await here();
    precondition('Ada at the end before the first block, with no row 41 or jump',
      initial.bot === first.id && initial.bubbles === 40 && initial.key === 'seq-40' && atEnd(initial) &&
      (await read(prefix)).top === null && (await read('Friday.')).top === null && await lastKept() === null, initial);
    say('turn_started');
    say('text_delta', { native: { delta: prefix } });
    say('item_completed', textItem);
    const live = await waitFor(anchor, (s) => s.bubbles === 41 && s.key?.startsWith('local-') && s.words === prefix && atEnd(s), 'only Checking. heard live at the end');
    let left = await upToAnchor(live);
    const last = await lastKept();
    precondition('the first block is the last seen, with no news below row 20',
      last === live.key && left.key === last && left.bubbles === 41 && left.words === prefix && left.gap > 400 && plain(left), { left, last });
    if (course === 'read') {
      say('text_delta', { native: { delta: 'Friday.' } });
      say('turn_completed');
      const landed = await waitFor(anchor, (s) => s.bubbles === 42 && s.words === 'Friday.' && s.key?.startsWith('local-') &&
        s.key !== live.key && s.status === `${first.name} replied` && !s.working && news(s), 'Friday. live with a dot');
      precondition('Friday. below the window before scrolling down', !landed.inView && landed.gap > 400 && landed.top !== null && Math.abs(landed.top - left.top) <= 4, landed);
      await scroll('end');
      const readIt = await waitFor(anchor, (s) => atEnd(s) && s.key === landed.key && s.words === 'Friday.' && s.inView, 'Friday. in view at the end');
      precondition('the previous place is gone at the end', await lastKept() === null, readIt);
      left = await upToAnchor(readIt);
      precondition('back up with Friday. read and the dot gone', left.bubbles === 42 && left.key === landed.key && left.words === 'Friday.' && plain(left), left);
    }
    const kept = await lastKept();
    precondition('a live key kept before leaving', kept?.startsWith('local-'), { left, kept });
    const away = await pick(second, 2, anchor);
    precondition('Bea has her own two rows and no jump', away.bot === second.id && away.bubbles === 2 && away.top === null && !away.button && away.words === 'Here are the bananas.', away);
    const full = course === 'space' ? prefix : `${prefix}\n\nFriday.`;
    stub.rowsBy.set(first.session, [...stored(), { seq: 41, role: 'assistant', source_markdown: ` \n${full}\n  ` }]);
    await pick(first, 41, anchor);
    const restored = (s) => s.bot === first.id && s.bubbles === 41 && s.key === 'seq-41' && s.words === full &&
      s.top !== null && Math.abs(s.top - left.top) <= 4 && s.gap > 400 && s.button;
    const back = await waitFor(anchor, restored, 'row 20 back within 4 px and the whole answer in row 41');
    if (course !== 'away') {
      const why = course === 'read' ? 'Friday. already read by scrolling to the end' : 'only blank space added at the ends';
      check(`${why} leaves Jump to latest plain at the saved place`, restored(back) && plain(back), { left, kept, back });
      // Start the next turn and see it start before testing for silence again. Only the words should light the dot.
      const next = course === 'read' ? 'Another turn after Friday.' : 'A separate turn after Checking.';
      const working = `${first.name} is working`;
      precondition('no later turn or dot yet', restored(back) && plain(back) && back.status !== working && (await read(next)).top === null, back);
      say('turn_started');
      const started = await waitFor(anchor, (s) => s.status === working, 'the later turn to start');
      precondition('still no dot before the later words', restored(started) && plain(started), started);
      say('text_delta', { native: { delta: next } });
      say('turn_completed');
      const nextReply = await waitFor(anchor, (s) => s.bubbles === 42 && s.words === next && s.key?.startsWith('local-') && news(s), 'a later reply to light the dot');
      check(`a later reply lights the dot after ${why}`, nextReply.gap > 400 && news(nextReply), nextReply);
      continue;
    }
    const marked = await waitFor(anchor, (s) => restored(s) && news(s), 'Friday. in the same row to light the dot and say New reply below');
    check('Friday. added while away marks Jump to latest at the saved place', restored(marked) && news(marked), { left, marked });
    await scroll('end');
    await waitFor(anchor, (s) => s.key === 'seq-41' && s.words === full && s.inView && atEnd(s), 'the end of the answer with no jump');
    await scroll(-300);
    const up = await waitFor(anchor, (s) => s.button && s.gap > 200, 'Jump to latest back after reading Friday.');
    check('reaching the end clears both the dot and its description', up.key === 'seq-41' && up.words === full && up.gap > 200 && plain(up), up);
  }
}
