// A question card's choices answer Up, Down, Home and End (Cards.tsx QuestionCard): with the focus on
// choice A, Down focuses B, End the last, Down there stays (no wrap), Up the one before and Home the
// first, and none of it sends an answer. The arrows did nothing: a keyboard user reached the choices
// only with Tab or by letter. Control: Enter on the focused choice answers with it, as today.
// Runs in behaviour.mjs's question section, the live page against the stand-in Barkpark.

export async function askArrows({ check, precondition, ev, wait, until, key, stub, choices, asks, say }) {
  const focus = () => ev(() => { const f = document.activeElement; return f?.classList.contains('ask-choice') ? f.querySelector('.ask-label')?.textContent ?? null : null; });
  asks('q-1k', 'AskUserQuestion', { questions: [{ question: 'Which river?', multiSelect: false, options: ['Tana', 'Glomma', 'Otra'] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the river question card').catch(() => {});
  await wait(300);
  const c = await choices(), ch0 = stub.choices.length;
  const start = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  precondition('the river question shows its three choices, the focus on A', c.map((x) => x.letter + x.label).join() === 'ATana,BGlomma,COtra' && start, { c, start });

  const seen = {};
  for (const [name, k] of [['down', 'ArrowDown'], ['end', 'End'], ['past', 'ArrowDown'], ['up', 'ArrowUp'], ['home', 'Home']]) { await key(k); await wait(150); seen[name] = await focus(); }
  await wait(300);
  const sent = stub.choices.slice(ch0);
  check('with the focus on choice A of a stored question, Down focuses B and End the last choice, Down there stays, Up and Home go back, nothing is sent', seen.down === 'Glomma' && seen.end === 'Otra' && seen.past === 'Otra' && seen.up === 'Glomma' && seen.home === 'Tana' && sent.length === 0, { seen, sent });

  // Control: End, then Enter on the focused last choice answers with it, once.
  await key('End'); await wait(150);
  const onLast = await focus();
  await key('Enter');
  await until(() => stub.choices.length > ch0, 5000, 'the entered choice to reach the stand-in').catch(() => {});
  await wait(300);
  const answered = stub.choices.slice(ch0);
  check('control: Enter on the focused choice answers with it', onLast === 'Otra' && answered.length === 1 && answered[0].request_id === 'q-1k' && JSON.stringify(answered[0].answers) === '{"Which river?":"Otra"}', { onLast, answered });

  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the river card to go').catch(() => {});
}
