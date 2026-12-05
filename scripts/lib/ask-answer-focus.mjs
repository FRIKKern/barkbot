// Answering the bot's question card from the keyboard leaves the focus in Prompt (Cards.tsx
// QuestionCard). The focused choice went with the card (a one-question card turns into its answered
// card), and Send disables the card's questions, so the focus fell to the page and the next key
// went nowhere. Control: Up and Down before answering keep the focus on the choices. Runs in
// behaviour.mjs's question section, the live page against the stand-in Barkpark.

const LETTER_B = { key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 };

export async function askAnswerFocus({ check, precondition, ev, page, wait, until, click, key, stub, choices, asks, say }) {
  const where = () => ev(() => { const f = document.activeElement; return f?.classList.contains('prompt') ? 'prompt' : f?.classList.contains('ask-choice') ? f.querySelector('.ask-label')?.textContent ?? 'choice' : f?.tagName ?? null; });
  const gone = async (what) => {
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, what).catch(() => {});
  };

  asks('q-1f', 'AskUserQuestion', { questions: [{ question: 'Which lake?', multiSelect: false, options: ['Mjøsa', 'Femunden', 'Tyrifjorden'] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the lake question card').catch(() => {});
  await wait(300);
  const c = await choices(), ch0 = stub.choices.length;
  const start = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  precondition('the lake question shows its three choices, the focus on A', c.length === 3 && start, { c, start });

  // Control: Up and Down before answering keep the focus on the choices.
  await key('ArrowDown'); await wait(150);
  const down = await where();
  await key('ArrowUp'); await wait(150);
  const up = await where();
  check('control: Up and Down on a question card before answering keep the focus on its choices', down === 'Femunden' && up === 'Mjøsa' && stub.choices.length === ch0, { down, up });

  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...LETTER_B, text: 'b' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...LETTER_B });
  await until(() => stub.choices.length > ch0, 5000, 'the lettered choice to reach the stand-in').catch(() => {});
  await wait(300);
  const one = { sent: stub.choices.slice(ch0), at: await where() };
  check('b pressed on a one-question card\'s choice: the answer reaches the stand-in and the focus is in Prompt', one.sent.length === 1 && JSON.stringify(one.sent[0].answers) === '{"Which lake?":"Femunden"}' && one.at === 'prompt', one);
  await gone('the lake card to go');

  asks('q-2f', 'AskUserQuestion', { questions: [{ question: 'Which boat?', multiSelect: false, options: ['canoe', 'kayak'] }, { question: 'Which paddle?', multiSelect: false, options: ['short', 'long'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card').catch(() => {});
  await wait(300);
  const c2 = await choices(), ch2 = stub.choices.length;
  if (c2.length === 4) { await click(...c2[0].at); await click(...c2[3].at); await wait(200); }
  const ready = await ev(() => { const s = document.querySelector('.ask .ask-allow'); s?.focus(); return !!s && !s.disabled && document.activeElement === s; });
  precondition('the two-question card has a choice in each question and the focus on Send', c2.length === 4 && ready, { c2, ready });
  await key('Enter');
  await until(() => stub.choices.length > ch2, 5000, 'the two answers to reach the stand-in').catch(() => {});
  await wait(300);
  const two = { sent: stub.choices.slice(ch2), at: await where() };
  check('Enter on Send of a two-question card: the answers reach the stand-in and the focus is in Prompt', two.sent.length === 1 && JSON.stringify(two.sent[0].answers) === '{"Which boat?":"canoe","Which paddle?":"long"}' && two.at === 'prompt', two);
  await gone('the two-question card to go');
}
