// Answering a question card from the keyboard leaves the focus in Prompt (Cards.tsx QuestionCard): a
// one-question card turns into its answered card on a press, and Send on a several-question card is
// disabled once it sends, so the focused button went and the focus fell to the page. Control: Up and
// Down before answering keep the focus on the choices. Runs in behaviour.mjs's question section, the
// live page against the stand-in Barkpark.

export async function askAnswerFocus({ check, precondition, ev, page, wait, until, key, stub, choices, asks, say }) {
  const letter = async (l) => {
    const k = { key: l, code: `Key${l.toUpperCase()}`, windowsVirtualKeyCode: l.toUpperCase().charCodeAt(0) };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: l });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
    await wait(30);
  };
  const where = () => ev(() => { const f = document.activeElement; return f?.classList.contains('prompt') ? 'prompt' : f?.classList.contains('ask-choice') ? f.querySelector('.ask-label')?.textContent ?? 'choice' : f?.classList.contains('ask-allow') ? 'send' : f?.tagName ?? null; });
  const promptText = () => ev(() => document.querySelector('.prompt')?.innerText.trim() ?? null);
  const gone = async (what) => {
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, what).catch(() => {});
  };

  // One question: focus choice A, Down and Up keep the focus on the choices, b answers.
  asks('q-1f', 'AskUserQuestion', { questions: [{ question: 'Which lake?', multiSelect: false, options: ['Mjøsa', 'Femunden'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the lake question card').catch(() => {});
  await wait(300);
  const start = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  const text0 = await promptText();
  precondition('the lake question shows its two choices, the focus on A', start && (await choices()).length === 2, { start });
  await key('ArrowDown'); await wait(150);
  const down = await where();
  await key('ArrowUp'); await wait(150);
  const up = await where();
  check('control: Up and Down before answering keep the focus on the choices', down === 'Femunden' && up === 'Mjøsa', { down, up });
  const ch0 = stub.choices.length;
  await letter('b');
  await until(() => stub.choices.length > ch0, 5000, 'the lake answer to reach the stand-in').catch(() => {});
  await wait(300);
  const one = { at: await where(), text: await promptText(), sent: stub.choices.slice(ch0) };
  check('focus a choice of a one-question card and press b: the answer reaches the stand-in and the focus is in Prompt, with no b typed there', one.sent.length === 1 && JSON.stringify(one.sent[0].answers) === '{"Which lake?":"Femunden"}' && one.at === 'prompt' && one.text === text0, one);
  await gone('the lake card to go');

  // Two questions: a pick in each by letter, then Send from the keyboard.
  asks('q-2f', 'AskUserQuestion', { questions: [{ question: 'Which boat?', multiSelect: false, options: ['canoe', 'kayak'] }, { question: 'Which oar?', multiSelect: false, options: ['short', 'long'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the boat card').catch(() => {});
  await wait(300);
  await ev(() => document.querySelectorAll('.ask .ask-choice')[0]?.focus()); await letter('a'); await wait(150);
  await ev(() => document.querySelectorAll('.ask .ask-choice')[2]?.focus()); await letter('b'); await wait(150);
  const ready = await ev(() => { const s = document.querySelector('.ask .ask-allow'); s?.focus(); return !!s && !s.disabled && document.activeElement === s; });
  precondition('the boat card has a pick in each question and the focus on an enabled Send', ready, { ready });
  const ch1 = stub.choices.length;
  await key('Enter');
  await until(() => stub.choices.length > ch1, 5000, 'the boat answers to reach the stand-in').catch(() => {});
  await wait(300);
  const two = { at: await where(), sent: stub.choices.slice(ch1) };
  check('the same with Send on a two-question card: the answers reach the stand-in and the focus is in Prompt', two.sent.length === 1 && JSON.stringify(two.sent[0].answers) === '{"Which boat?":"canoe","Which oar?":"long"}' && two.at === 'prompt', two);
  await gone('the boat card to go');
}
