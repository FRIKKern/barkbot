// The Computer card reads Working while the open bot's turn runs (the fleet stream says working),
// Asleep again when it is idle, and Unreachable whenever the computer is offline, working or not.
// Before this the card only knew online (Asleep) or not (Unreachable).
// `flip(sid, state)` writes a state event on every open fleet stream, as Barkpark does.
export async function computerWorking({ check, precondition, ev, open, base, until, wait, stub, flip, host, session, freshStore }) {
  const SID = '00000000-0000-4000-8000-0000000000c7';
  const word = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  stub.hosts = host(true); stub.sessions = [session(SID)]; stub.rows = []; freshStore(); stub.fleet = 'idle'; stub.stateBy.clear();
  await open(`${base}/`);
  await until(async () => stub.fleets.length > 0 && (await word()) === 'Asleep', 30000, 'the live page with its computer, idle').catch(() => {});
  await wait(300);
  const idle = await word();
  precondition('the live page has its conversation and the fleet stream open, the card reading Asleep', idle === 'Asleep' && stub.fleets.length > 0, { idle, fleets: stub.fleets.length });
  flip(SID, 'working');
  await until(async () => (await word()) === 'Working', 5000, 'the card to read Working').catch(() => {});
  const working = await word();
  flip(SID, 'idle');
  await until(async () => (await word()) === 'Asleep', 5000, 'the card to read Asleep again').catch(() => {});
  const after = await word();
  check('the fleet stream says working: the card reads Working, then Asleep at idle (control: Asleep before the flip)', idle === 'Asleep' && working === 'Working' && after === 'Asleep', { idle, working, after });
  // A page that opens in the middle of a turn, asked for five minutes ago, and hears nothing of it (a long tool): the working line,
  // its time from the message, Turns and the status say so all the same. Before, no line until the next word of the turn, its time
  // from there, and Turns "no reply yet" beside the card's Working.
  const said = () => ev(() => {
    const row = document.querySelector('.working:not(.leaving)');
    return { line: !!row, time: row?.querySelector('.work-time')?.textContent ?? null, status: document.querySelector('.sr-status')?.textContent ?? null, turn: document.querySelector('aside.details .tabpanel button.row.turn .turn-time')?.textContent ?? null };
  });
  const quiet = await said();
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tidy the folder', inserted_at: new Date(Date.now() - 300_000).toISOString() }];
  flip(SID, 'working');
  await open(`${base}/`);
  await until(async () => { const s = await said(); return !!s.time && !!s.turn; }, 15000, 'the line of a turn begun before the page').catch(() => {});
  const back = await said();
  check('a page opened five minutes into a turn it hears nothing of: the working line is there with 5m on it, the status says the bot is working, and Turns reads Working (control: no line while idle)',
    !quiet.line && back.line && /^5m \d\ds$/.test(back.time ?? '') && / is working$/.test(back.status ?? '') && / · Working$/.test(back.turn ?? ''), { quiet, back });
  // Control: an offline computer reads Unreachable while the stream says working.
  flip(SID, 'working');
  await until(async () => (await word()) === 'Working', 5000, 'Working again').catch(() => {});
  const before = await word();
  // With Bot settings covering the conversation, follow the open bot's preview as the computer goes away.
  await ev(() => document.querySelector('aside.details .bot-gear').click());
  await until(() => ev(() => document.activeElement.matches('.bot-page')), 5000, 'Bot settings to take focus');
  await ev(() => {
    document.querySelector('.bot-page-line').focus();
    document.querySelector('.rail-tile[aria-current="page"]').focus();
  });
  const preview = () => ev(() => {
    const card = document.querySelector('.preview[role=dialog]');
    if (!document.activeElement.matches('.rail-tile[aria-current="page"]') || !document.querySelector('.bot-page')) return null;
    if (!card?.getBoundingClientRect().height || getComputedStyle(card).visibility !== 'visible') return null;
    return card.querySelector('.preview-line')?.textContent;
  });
  await until(async () => (await preview()) === 'Working...', 5000, 'the focused tile to show the running turn');
  const busy = await preview();
  stub.hosts = host(false);
  await until(async () => (await word()) === 'Unreachable', 10000, 'the page to notice the computer is gone').catch(() => {});
  await wait(300);
  const last = await preview();
  await ev(() => document.querySelector('.bot-page-close').click());
  const offline = await word(), gone = await said();
  check('control: an offline computer reads Unreachable while working (it read Working while on)', before === 'Working' && offline === 'Unreachable', { before, offline });
  check('with the computer offline nothing says that a turn nothing was heard of still runs', !gone.line && !/ is working$/.test(gone.status ?? '') && !!gone.turn && !/ · Working$/.test(gone.turn), gone);
  check('with Bot settings open the focused preview returns to the last message when the computer becomes unreachable',
    busy === 'Working...' && offline === 'Unreachable' && last === 'tidy the folder', { busy, offline, last });
  stub.hosts = host(true); flip(SID, 'idle');
  // The conversation can be answering the stored question before the first fleet snapshot arrives.
  const prior = new Set(stub.streams);
  const live = () => stub.streams.find((s) => s.sid === SID && !prior.has(s) && !s.destroyed);
  stub.fleet = null;
  try {
    await open(`${base}/`);
    await until(async () => live() && (await word()) === 'Asleep', 15000, 'the conversation before the first fleet state');
    const stream = live();
    const tell = (event) => stream.write(`event: runtime\ndata: ${JSON.stringify(event)}\n\n`);
    tell({kind: 'turn_started'});
    tell({kind: 'status', native: {label: 'Checking the garden'}});
    await until(() => ev(() => document.querySelector('.working .work-label')?.textContent === 'Checking the garden'), 5000, 'the live working line');
    const during = await word();
    tell({kind: 'turn_completed'});
    await until(() => ev(() => !document.querySelector('.working')), 5000, 'the working line to leave');
    const ended = await word();
    check('before the first fleet state the card reads Working with the live line, then Asleep when the turn ends',
      during === 'Working' && ended === 'Asleep', { during, ended });
  } finally {
    stub.rows = []; stub.sessions = []; stub.stateBy.clear(); stub.fleet = null; freshStore();
  }
}
