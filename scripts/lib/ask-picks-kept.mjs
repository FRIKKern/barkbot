// Choices picked on a card of several questions, not yet sent, stay picked when you switch bots
// and come back, or reload (Cards.tsx QuestionCard, chat/askPicks.ts: kept in sessionStorage by
// session and ask id). The same ask in another session and another ask in the same session start blank.
// Restore both conversations even if a precondition stops the first attempt before a retry.
export async function askPicksKept(args) {
  const { stub, first, second } = args;
  const saved = [first, second].map(({ session }) => ({
    session, rows: stub.rowsBy.get(session), state: stub.stateBy.get(session),
  }));
  try {
    await checkCards(args);
  } finally {
    for (const { session, rows, state } of saved) {
      if (rows === undefined) stub.rowsBy.delete(session); else stub.rowsBy.set(session, rows);
      if (state === undefined) stub.stateBy.delete(session); else stub.stateBy.set(session, state);
    }
  }
}

async function checkCards({ check, precondition, ev, open, reload, base, until, wait, click, stub, first, second }) {
  // Ids new to each run, so a retry in the same tab does not find the first try's picks kept.
  const run = Date.now().toString(36), KEPT = `q-kept-${run}`, OTHER = `q-other-${run}`;
  const ask = (id) => [{ seq: 1, role: 'user', source_markdown: 'pack for me', metadata: {} },
    { seq: 2, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: id, tool_name: 'AskUserQuestion', approval_status: 'pending', input: { questions: [{ question: 'Which bag?', multiSelect: false, options: ['tote', 'rucksack'] }, { question: 'Which shoes?', multiSelect: false, options: ['boots', 'sandals'] }] } } }];
  const state = () => ev(() => {
    const card = document.querySelector('.ask');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      pressed: [...(card?.querySelectorAll('.ask-choice') ?? [])].map((b) => `${b.querySelector('.ask-letter')?.textContent}${b.getAttribute('aria-pressed') === 'true' ? '+' : '-'}`).join(' '),
      disabled: card?.querySelector('.ask-allow')?.disabled,
      line: card?.querySelector('.ask-missing')?.textContent ?? null,
    };
  });
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const cardUp = async (what) => { await until(async () => (await state()).pressed.split(' ').length === 4, 10000, what).catch(() => {}); await wait(300); return state(); };
  const pick = async (bot) => {
    const at = await tileOf(bot.name);
    if (at) await click(...at);
    await until(async () => { const s = await state(); return s.bot === bot.id && s.header === bot.name; }, 10000, `${bot.name}'s page`).catch(() => {});
    await wait(500);
    return state();
  };

  stub.rowsBy.set(first.session, ask(KEPT));
  stub.stateBy.set(first.session, 'blocked');
  stub.rowsBy.set(second.session, ask(KEPT));
  stub.stateBy.set(second.session, 'blocked');
  await open(`${base}/?bot=${first.id}`);
  const start = await cardUp(`${first.name}'s two-question card`);
  precondition(`${first.name}'s page shows the stored two-question card, nothing pressed, with ${second.name}'s tile`, start.header === first.name && start.pressed === 'A- B- A- B-' && start.line === '2 questions still need a choice' && !!(await tileOf(second.name)), start);

  const press = async (index) => {
    const at = await ev((i) => { const r = document.querySelectorAll('.ask .ask-choice')[i]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, index);
    if (at) await click(...at);
    await wait(300);
  };
  await press(1); // rucksack
  const picked = await state();
  await pick(second);
  const blank = await cardUp(`${second.name}'s identical card`);
  await press(2); // boots alone must not complete this card with the first session's rucksack
  const shoes = await state();
  check(`the same ask in ${second.name}'s conversation starts blank and choosing only shoes leaves Send disabled`,
    blank.header === second.name && blank.pressed === 'A- B- A- B-' && blank.line === '2 questions still need a choice' &&
    shoes.pressed === 'A- B- A+ B-' && shoes.disabled === true, { blank, shoes });
  await pick(first);
  const back = await cardUp(`${first.name}'s card again`);
  await reload();
  const reloaded = await cardUp(`${first.name}'s card after the reload`);
  const want = { pressed: 'A- B+ A- B-', line: '1 question still needs a choice' };
  const same = (s) => s.header === first.name && s.pressed === want.pressed && s.line === want.line;
  check(`a pending two-question ask: pick B in question 1, switch to ${second.name} and back, then reload: B is still pressed and the card says 1 question still needs a choice`, same(picked) && same(back) && same(reloaded) && stub.choices.every((c) => c.request_id !== KEPT), { picked, back, reloaded });

  // Control: a different ask id, on the same page, starts blank.
  stub.rowsBy.set(first.session, ask(OTHER));
  await open(`${base}/?bot=${first.id}`);
  const other = await cardUp(`${first.name}'s other card`);
  check('control: a different ask id starts blank, nothing pressed, 2 questions still need a choice', other.header === first.name && other.pressed === 'A- B- A- B-' && other.line === '2 questions still need a choice', other);

  // The same switch with a decision still on its way. Hold just this request in the page.
  const request = `decision-${run}`;
  for (const bot of [first, second]) stub.rowsBy.set(bot.session, [ask(KEPT)[0], {
    seq: 2, role: 'approval', metadata: { request_id: request, approval_status: 'pending', tool_name: 'Bash', input: { command: 'ls' } },
  }]);
  await open(`${base}/?bot=${first.id}`);
  const buttons = () => ev(() => [...document.querySelectorAll('.ask-leave .ask-buttons button')].map(b => b.disabled));
  await until(async () => (await buttons()).length === 2, 5000, 'Allow and Deny');
  try {
    await ev(id => {
      const original = window.fetch;
      const hold = window.__decision = { calls: 0 };
      hold.restore = () => { window.fetch = original; hold.release?.(); delete window.__decision; };
      window.fetch = async (url, init) => {
        if (typeof init?.body !== 'string' || !init.body.includes(id)) return original(url, init);
        hold.calls++;
        hold.paused ??= new Promise(resolve => { hold.release = () => { delete hold.paused; resolve(); }; });
        await hold.paused;
        throw new TypeError('Failed to fetch');
      };
      document.querySelector('.ask-leave .ask-deny').click();
    }, request);
    await until(() => ev(() => window.__decision.calls === 1), 5000, 'the held Deny');
    const away = await pick(second), there = await buttons();
    const returned = await pick(first), here = await buttons();
    precondition('the other bot has two active buttons and the first bot opens again',
      away.header === second.name && there.join() === 'false,false' && returned.header === first.name, { away, there, returned });
    await ev(() => document.querySelector('.ask-leave .ask-allow')?.click());
    await wait(200);
    const calls = await ev(() => { window.__decision.release(); return window.__decision.calls; });
    await until(async () => (await buttons()).join() === 'false,false', 5000, 'the failed call to unlock the buttons');
    check('switching bots during Deny keeps both buttons disabled until failure and sends only once',
      here.join() === 'true,true' && calls === 1, { here, calls });

    // This time the bot confirms the answer before the call returns or its row changes.
    await ev(() => document.querySelector('.ask-leave .ask-allow').click());
    await until(() => ev(() => window.__decision.calls === 2), 5000, 'the held Allow');
    const awayAgain = await pick(second), backAgain = await pick(first);
    precondition('Allow was sent before switching away and back',
      awayAgain.header === second.name && backAgain.header === first.name, { awayAgain, backAgain });
    await until(async () => (await buttons()).join() === 'true,true', 5000, 'the locked card on return');
    const streams = () => stub.streams.filter(r => r.sid === first.session);
    await until(() => streams().length === 1, 5000, 'the returned conversation stream');
    const [main] = streams();
    main.write('event: runtime\ndata: {"kind":"control_completed","native":{"operation":"answer_approval"}}\n\n');
    await until(() => streams().some(r => r !== main), 5000, 'the read of the still pending row');
    await until(() => streams().length === 1 && streams()[0] === main, 8000, 'the history read to finish');
    const after = await buttons();
    await ev(() => document.querySelector('.ask-leave .ask-deny')?.click());
    await wait(200);
    const count = await ev(() => window.__decision.calls);
    check('a confirmed Allow stays closed when history still says pending after a bot switch',
      after.length === 0 && count === 2, { after, count });
  } finally {
    await ev(() => window.__decision?.restore());
  }
}
