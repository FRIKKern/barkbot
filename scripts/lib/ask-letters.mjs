// A choice's letter typed with the focus in the bot's question card presses that choice, as a click
// does (Cards.tsx QuestionCard). The letters A, B, C were only drawn: with the focus on the card,
// pressing B did nothing, and no rule pressed a letter. Control: b typed in Prompt picks nothing,
// as the card never sees Prompt's keys. Runs in behaviour.mjs's question section, the live page
// against the stand-in Barkpark, with its helpers passed in.

const LETTER_B = { key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 };

export async function askLetters({ check, precondition, ev, page, wait, until, stub, choices, asks, say, clearPrompt }) {
  const typeB = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...LETTER_B, text: 'b' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...LETTER_B });
    await wait(30);
  };
  asks('q-1c', 'AskUserQuestion', { questions: [{ question: 'Which tree?', multiSelect: false, options: ['oak', 'elm', 'ash'] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the tree question card').catch(() => {});
  await wait(300);
  const c = await choices(), ch0 = stub.choices.length;
  precondition('the tree question shows its three lettered choices', c.map((x) => x.letter + x.label).join() === 'Aoak,Belm,Cash', { c });
  const elm = await ev(() => [...document.querySelectorAll('.ask .ask-choice')].find((b) => b.querySelector('.ask-label')?.textContent.trim() === 'elm')?.getAttribute('aria-keyshortcuts'));
  check('the elm button exposes B as its keyboard shortcut', elm === 'B', { elm });

  // Control: b typed in Prompt, the card still up, sends no answer.
  await ev(() => document.querySelector('.prompt')?.focus());
  await typeB();
  await until(() => stub.choices.length > ch0, 1000, 'a stray answer').catch(() => {});
  const inPrompt = { sent: stub.choices.slice(ch0), prompt: await ev(() => document.querySelector('.prompt')?.innerText.trim() ?? null) };
  await clearPrompt();
  check('control: b typed in Prompt while the bot asks sends no answer, and the b is in Prompt', inPrompt.sent.length === 0 && inPrompt.prompt === 'b', inPrompt);

  // The focus on the card's first choice, b pressed: the second option is the answer, once.
  const focused = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  await typeB();
  await until(() => stub.choices.length > ch0, 5000, 'the lettered choice to reach the stand-in').catch(() => {});
  await wait(300);
  const sent = stub.choices.slice(ch0);
  check('with the focus on a question card\'s first choice, b answers that question once with its second option', focused && sent.length === 1 && sent[0].request_id === 'q-1c' && JSON.stringify(sent[0].answers) === '{"Which tree?":"elm"}', { focused, sent });

  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the tree card to go').catch(() => {});
}
