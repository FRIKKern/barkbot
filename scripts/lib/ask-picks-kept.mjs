// Choices picked on a card of several questions, not yet sent, stay picked when you switch bots
// and come back, or reload (Cards.tsx QuestionCard, chat/askPicks.ts: kept in sessionStorage by
// ask id). Before this the picks lived in the card's state only, and a pick of another bot
// remounted the card blank. Control: a different ask id starts blank.
// Read on the live page with two bots, `first` (Ada, its conversation `session`, the bot waiting on
// a stored two-question ask) and `second` (Bea).
export async function askPicksKept({ check, precondition, ev, open, reload, base, until, wait, click, stub, first, second }) {
  // Ids new to each run, so a retry in the same tab does not find the first try's picks kept.
  const run = Date.now().toString(36), KEPT = `q-kept-${run}`, OTHER = `q-other-${run}`;
  const keptRows = stub.rowsBy.get(first.session), keptState = stub.stateBy.get(first.session);
  const ask = (id) => [{ seq: 1, role: 'user', source_markdown: 'pack for me', metadata: {} },
    { seq: 2, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: id, tool_name: 'AskUserQuestion', approval_status: 'pending', input: { questions: [{ question: 'Which bag?', multiSelect: false, options: ['tote', 'rucksack'] }, { question: 'Which shoes?', multiSelect: false, options: ['boots', 'sandals'] }] } } }];
  const state = () => ev(() => {
    const card = document.querySelector('.ask');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      pressed: [...(card?.querySelectorAll('.ask-choice') ?? [])].map((b) => `${b.querySelector('.ask-letter')?.textContent}${b.getAttribute('aria-pressed') === 'true' ? '+' : '-'}`).join(' '),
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
  await open(`${base}/?bot=${first.id}`);
  const start = await cardUp(`${first.name}'s two-question card`);
  precondition(`${first.name}'s page shows the stored two-question card, nothing pressed, with ${second.name}'s tile`, start.header === first.name && start.pressed === 'A- B- A- B-' && start.line === '2 questions still need a choice' && !!(await tileOf(second.name)), start);

  // B in question 1: the second choice of the four.
  const at = await ev(() => { const r = document.querySelectorAll('.ask .ask-choice')[1]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  await wait(300);
  const picked = await state();
  await pick(second);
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

  stub.rowsBy.set(first.session, keptRows);
  if (keptState === undefined) stub.stateBy.delete(first.session); else stub.stateBy.set(first.session, keptState);
}
