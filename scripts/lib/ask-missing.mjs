// A question card with more than one question says beside its grey Send how many questions still
// need a choice, counting down as choices are made, and the line goes once Send is on (Cards.tsx
// QuestionCard). Before it, Send was only grey, with nothing saying what was missing. Control: a
// one-question card has no Send and no such line. Runs in behaviour.mjs's question section, the
// live page against the stand-in Barkpark, with its helpers passed in.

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

  asks('q-1m', 'AskUserQuestion', { questions: [{ question: 'Which size?', multiSelect: false, options: ['small', 'large'] }, { question: 'Which lid?', multiSelect: false, options: ['on', 'off'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card').catch(() => {});
  await wait(300);
  const c = await choices();
  precondition('the two-question card shows its four choices', c.length === 4, { c });
  const none = await state();
  if (c[0]) { await click(...c[0].at); await wait(200); }
  const one = await state();
  if (c[2]) { await click(...c[2].at); await wait(200); }
  const both = await state();
  check('a two-question card says 2 questions still need a choice, one pick makes it 1, a pick in each removes the line and turns Send on', none.line === '2 questions still need a choice' && none.send === false && one.line === '1 question still needs a choice' && one.send === false && both.line === null && both.send === true, { none, one, both });
  const ch0 = stub.choices.length;
  const at = await ev(() => { const r = document.querySelector('.ask .ask-allow')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) { await click(...at); await until(() => stub.choices.length > ch0, 5000, 'the two answers to reach the stand-in').catch(() => {}); }
  await gone('the two-question card to go');

  // Control: a one-question card answers on a press; it has no Send and no line.
  asks('q-1n', 'AskUserQuestion', { questions: [{ question: 'Tea or coffee?', multiSelect: false, options: ['tea', 'coffee'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the one-question card').catch(() => {});
  await wait(300);
  const single = { choices: (await choices()).length, ...(await state()) };
  check('control: a one-question card shows no line on missing choices and no Send', single.choices === 2 && single.line === null && single.send === null, single);
  const c1 = await choices(), ch1 = stub.choices.length;
  if (c1[0]) { await click(...c1[0].at); await until(() => stub.choices.length > ch1, 5000, 'the one answer to reach the stand-in').catch(() => {}); }
  await gone('the one-question card to go');
}
