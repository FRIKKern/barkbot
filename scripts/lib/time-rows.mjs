// Time rows between messages on the live page (task-5ca85303610bf166). Grok 1.2.3 parts a
// conversation with a time row where a message comes a while after the one before it, and the row
// reads that message's time (app/src/components/Transcript.tsx laterRow: the captures bound the gap
// to more than a minute and at most 3 h 8 min). The page times a message by Barkpark's inserted_at
// for a stored row, and by its own clock for one it shows before the row comes.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function timeRows({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('time-later') ? `time ${e.querySelector('time')?.getAttribute('datetime')} ${e.textContent.trim()}` : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim()}` : null).filter(Boolean));
  const at = (seq, role, text, iso) => ({ seq, role, source_markdown: text, inserted_at: iso });
  await answeredTimes({ check, precondition, ev, open, base, until, stub, at });
  stub.rows = [
    at(1, 'user', 'first', '2026-11-15T10:00:00Z'), at(2, 'assistant', 'first reply', '2026-11-15T10:00:05Z'),
    // 40 s on: no row (control).
    at(3, 'user', 'soon after', '2026-11-15T10:00:40Z'), at(4, 'assistant', 'soon reply', '2026-11-15T10:00:45Z'),
    // 3 h 10 min on: a row over this message, at its time.
    at(5, 'user', 'much later', '2026-11-15T13:10:00Z'), at(6, 'assistant', 'later reply', '2026-11-15T13:10:05Z'),
  ];
  await open(`${base}/`);
  await until(async () => (await rows()).filter((r) => !r.startsWith('time')).length >= 6, 30000, 'the stored rows').catch(() => {});
  let r = await rows();
  precondition('the live page shows the six stored rows', r.filter((x) => !x.startsWith('time')).length === 6, { r });
  const times = r.filter((x) => x.startsWith('time'));
  check('stored rows 3 h 10 min apart: one time row, right above the later message, reading its time (control: 40 s apart, none)',
    times.length === 1 && times[0].startsWith('time 2026-11-15T13:10:00Z ') && r[r.indexOf(times[0]) + 1] === 'user much later', { r });
  // A turn sent now, days after the last stored row: the page's own clock times it.
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'hello again' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until(async () => (await rows()).includes('user hello again'), 8000, 'our message').catch(() => {});
  await wait(200);
  r = await rows();
  const mine = r.indexOf('user hello again');
  check('a message sent now, after a gap: a time row right above it, "Today" at its time',
    mine > 0 && /^time \S+ Today \d+:\d\d [AP]M$/.test(r[mine - 1]) && r.filter((x) => x.startsWith('time')).length === 2, { r });
  // A stored row whose inserted_at is not a time: the page takes no time from it, so no row and no
  // "Invalid Date" (rev297). The row before it has a real time.
  stub.rows = [at(1, 'user', 'a real time', '2026-11-15T10:00:00Z'), at(2, 'user', 'no time', 'garbage')];
  await open(`${base}/`);
  await until(async () => (await rows()).filter((x) => !x.startsWith('time')).length >= 2, 30000, 'the stored rows').catch(() => {});
  r = await rows();
  const said = await ev(() => document.querySelector('.transcript')?.textContent ?? '');
  precondition('the live page shows the two stored rows', JSON.stringify(r.filter((x) => !x.startsWith('time'))) === '["user a real time","user no time"]', { r });
  check('a stored row with inserted_at "garbage": no time row and no "Invalid Date"', !r.some((x) => x.startsWith('time')) && !said.includes('Invalid Date'), { r });
  // A conversation whose own inserted_at is not a time (the session's: the page's startedAt): no top
  // time row and no "Invalid Date" anywhere on the page (rev301). Control: the same page with the
  // session's real time draws its top row.
  const top = () => ev(() => ({ top: [...document.querySelectorAll('.transcript .column > .time-row:not(.time-later)')].map((e) => e.textContent.trim()), invalid: document.body.innerText.includes('Invalid Date') }));
  const kept = stub.sessions;
  const shown = async () => { await open(`${base}/`); await until(async () => (await rows()).includes('user one row'), 30000, 'the stored row').catch(() => {}); return { r: await rows(), ...(await top()) }; };
  stub.rows = [at(1, 'user', 'one row', '2026-11-15T10:00:00Z')];
  const real = await shown();
  stub.sessions = kept.map((x) => ({ ...x, inserted_at: 'garbage' }));
  const bad = await shown();
  stub.sessions = kept;
  precondition('the live page shows the stored row, with and without a readable session time', real.r.includes('user one row') && bad.r.includes('user one row'), { real, bad });
  check('a session with inserted_at "garbage": no top time row and no "Invalid Date" on the page (control: its real time draws one top row)', real.top.length === 1 && !real.invalid && bad.top.length === 0 && !bad.invalid, { real, bad });
  // A stored row from a year back names its year in its time row ("Dec 1, 2025 8:21 PM"); one from
  // earlier this year does not ("Jan 1 10:00 AM"; early in January, "Yesterday" or a weekday, also
  // yearless: app/src/chat/when.ts). Dates from the clock, so the rule holds any year.
  const now = new Date();
  const back = new Date(now); back.setFullYear(now.getFullYear() - 1);
  const before = new Date(back.getTime() - 86400000);
  const early = new Date(now.getFullYear(), 0, now.getMonth() === 0 && now.getDate() === 1 ? 2 : 1, 10);
  stub.rows = [at(1, 'user', 'an opener', before.toISOString()), at(2, 'user', 'last year', back.toISOString()), at(3, 'user', 'this year', early.toISOString())];
  await open(`${base}/`);
  await until(async () => (await rows()).includes('user this year'), 30000, 'the stored rows').catch(() => {});
  r = await rows();
  precondition('the live page shows the three stored rows', ['user an opener', 'user last year', 'user this year'].every((x) => r.includes(x)), { r });
  const over = (text) => r[r.indexOf(`user ${text}`) - 1] ?? '';
  check(`a stored row a year back: its time row names ${back.getFullYear()} (control: one from earlier this year names no year)`,
    new RegExp(`^time \\S+ [A-Z][a-z]{2} \\d+, ${back.getFullYear()} \\d+:\\d\\d [AP]M$`).test(over('last year')) &&
    /^time \S+ (?:[A-Z][a-z]{2} \d+|[A-Z][a-z]+day) \d+:\d\d [AP]M$/.test(over('this year')), { r });
  stub.rows = [];
}

// Fixed local dates keep the three-minute gap across midnight independent of the test runner's clock.
async function answeredTimes({ check, precondition, ev, open, base, until, stub, at }) {
  const start = '2020-01-15T23:58:00';
  const question = (seq, text, clock, pending = false) => ({
    ...at(seq, 'question', 'AskUserQuestion', `2020-01-16T${clock}:00`),
    metadata: {
      request_id: `time-${seq}`, tool_name: 'AskUserQuestion', approval_status: pending ? 'pending' : 'allowed',
      input: { questions: [{ question: text, multiSelect: false, options: ['Monday', 'Tuesday'] }] },
      ...(!pending && { answers: { [text]: 'Monday' } }),
    },
  });
  const { rows, sessions, fleet } = stub;
  try {
    stub.fleet = 'blocked';
    stub.sessions = sessions.map((s) => ({ ...s, inserted_at: start }));
    stub.rows = [
      at(1, 'user', 'Pick a day', start), question(2, 'Which day?', '00:01'),
      at(3, 'assistant', 'Done', '2020-01-16T00:02:00'), question(4, 'Next day?', '00:03'),
      question(5, 'Last day?', '03:13'), question(6, 'Another day?', '06:23', true),
    ];
    await open(`${base}/`);
    const read = () => ev(() => [...document.querySelectorAll('.transcript .column > :is(.time-row, .turn)')].map((e) => {
      if (e.matches('.time-row')) return `time ${e.textContent.trim().replace(/\s+/g, ' ')}`;
      if (e.matches('.turn-card')) return `${e.querySelector('[aria-label="Your answer"]') ? 'answered' : 'waiting'} ${e.querySelector('.qcard-q')?.textContent}`;
      return e.querySelector('.bubble-text')?.textContent;
    }));
    const turns = ['Pick a day', 'answered Which day?', 'Done', 'answered Next day?', 'answered Last day?', 'waiting Another day?'];
    await until(async () => {
      const seen = await read();
      return turns.every((t) => seen.includes(t));
    }, 30000, 'the messages, three answers and waiting question');
    const order = await read();
    precondition('all six stored turns in order', JSON.stringify(order.filter((x) => !x?.startsWith('time '))) === JSON.stringify(turns), { order });
    const [first, midnight, done, quick, late, waiting] = turns;
    const between = (a, b) => order.slice(order.indexOf(a) + 1, order.indexOf(b)).join('|');
    check('one opening time, no extra time above Done, a quick answer or the waiting question',
      order[0] === 'time Jan 15, 2020 11:58 PM' && order[1] === first && order.at(-1) === waiting &&
      !between(midnight, done) && !between(done, quick) && !between(late, waiting), { order });
    check('midnight puts one time row above the answered question, even after just three minutes',
      between(first, midnight) === 'time Jan 16, 2020 12:01 AM', { order });
    check('a gap of 3 h 10 min on the same day puts one time row above the later answer',
      between(quick, late) === 'time Jan 16, 2020 3:13 AM', { order });
  } finally {
    stub.rows = rows;
    stub.sessions = sessions;
    stub.fleet = fleet;
  }
}
