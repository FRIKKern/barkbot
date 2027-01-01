// Each question on a card with Send says how many choices it takes before the first press.
// The line beside Send counts unanswered questions. A one-press card has neither line nor Send.

export async function askMissing({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const state = () => ev(() => {
    const card = document.querySelector('.ask');
    const send = card?.querySelector('.ask-allow');
    return { line: card?.querySelector('.ask-missing')?.textContent ?? null, send: send ? !send.disabled : null };
  });
  const gone = async (what) => {
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, what).catch(() => {});
  };

  const fields = () => ev(() => [...document.querySelectorAll('.ask fieldset')].map(f => {
    const id = f.getAttribute('aria-describedby');
    const line = id && document.getElementById(id);
    const box = line && line.getBoundingClientRect();
    const question = f.querySelector('.qcard-q');
    const first = f.querySelector('.ask-choice');
    const visible = line && f.contains(line) && !line.closest('[aria-hidden="true"]') &&
      line.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      box.width > 0 && box.height > 0 && box.top >= question.getBoundingClientRect().bottom - 0.5 &&
      box.bottom <= first.getBoundingClientRect().top + 0.5;
    return { question: question?.textContent, id, description: visible ? line.innerText : null, text: f.textContent };
  }));

  asks('q-1m', 'AskUserQuestion', { questions: [{ question: 'Days?', multiSelect: true, options: ['Mon', 'Tue'] }, { question: 'Time?', multiSelect: false, options: ['Morning', 'Evening'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card').catch(() => {});
  await wait(350);
  const c = await choices(), before = await fields();
  precondition('Days and Time each start with A and B unpicked', before.length === 2 && before[0].question === 'Days?' && before[1].question === 'Time?' && c.map(x => x.letter).join('') === 'ABAB' && c.every(x => x.pressed === 'false'), { c, before });
  const none = await state();
  check('before a press each fieldset describes itself with the visible line under its own question',
    before[0].description === 'Choose one or more' && before[1].description === 'Choose one' && before[0].id !== before[1].id, { before });
  await click(...c[0].at); await wait(200);
  const one = await state();
  await click(...c[1].at); await wait(200);
  await click(...c[2].at); await wait(200);
  const both = await state();
  const next = await choices();
  if (next[3]) { await click(...next[3].at); await wait(200); }
  const last = await choices(), after = await fields();
  check('pressing A then B in both leaves AB for Days and B for Time',
    next.map(x => x.pressed).join() === 'true,true,true,false' && last.map(x => x.pressed).join() === 'true,true,false,true', { next, last });
  check('picking keeps the same description ids', after.length === 2 && after.every((f, i) => f.id === before[i].id), { before, after });
  check('a two-question card says 2 questions still need a choice, one pick makes it 1, a pick in each removes the line and turns Send on', none.line === '2 questions still need a choice' && none.send === false && one.line === '1 question still needs a choice' && one.send === false && both.line === null && both.send === true, { none, one, both });
  const ch0 = stub.choices.length;
  const at = await ev(() => { const r = document.querySelector('.ask .ask-allow')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) { await click(...at); await until(() => stub.choices.length > ch0, 5000, 'the two answers to reach the stand-in').catch(() => {}); }
  await gone('the two-question card to go');

  // Control: one single-choice question answers on a press.
  asks('q-1n', 'AskUserQuestion', { questions: [{ question: 'Tea or coffee?', multiSelect: false, options: ['tea', 'coffee'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the one-question card').catch(() => {});
  await wait(300);
  const single = { choices: (await choices()).length, ...(await state()) };
  check('control: a one-question card shows no line on missing choices and no Send', single.choices === 2 && single.line === null && single.send === null, single);
  const direct = await fields();
  check('a one-press card has no choice hint or description', direct.length === 1 && direct[0].id === null && !direct[0].text.includes('Choose one'), { direct });
  const c1 = await choices(), ch1 = stub.choices.length;
  if (c1[0]) { await click(...c1[0].at); await until(() => stub.choices.length > ch1, 5000, 'the one answer to reach the stand-in').catch(() => {}); }
  await gone('the one-question card to go');
}
