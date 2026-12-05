// An answer sent from the bot's question card hands the focus to Prompt (Cards.tsx QuestionCard).
// A one-question card turns into its answered card on a press, and Send disables a several-question
// card's fieldset, so the focused button went and the focus fell to the page. Control: Up and Down
// before answering keep the focus on the choices. Runs in behaviour.mjs's question section, the live
// page against the stand-in Barkpark, with its helpers passed in.

const LETTER_B = { key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 };

export async function askAnswerFocus({ check, precondition, ev, page, wait, until, key, stub, choices, asks, say, clearPrompt }) {
  const where = () => ev(() => {
    const f = document.activeElement;
    return { prompt: !!f?.closest('.composer .prompt'), choice: f?.classList.contains('ask-choice') ? f.querySelector('.ask-label')?.textContent ?? null : null, text: document.querySelector('.composer .prompt')?.textContent ?? null };
  });
  const gone = async (what) => {
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, what).catch(() => {});
  };
  await clearPrompt?.();

  // A one-question card: focus A, Down and Up (control), then b answers with B.
  asks('q-1f', 'AskUserQuestion', { questions: [{ question: 'Which bird?', multiSelect: false, options: ['crow', 'gull', 'wren'] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the bird question card').catch(() => {});
  await wait(300);
  const c = await choices(), ch0 = stub.choices.length;
  const start = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  precondition('the bird question shows its three choices, the focus on A', c.map((x) => x.letter + x.label).join() === 'Acrow,Bgull,Cwren' && start, { c, start });
  await key('ArrowDown'); await wait(150);
  const down = await where();
  await key('ArrowUp'); await wait(150);
  const up = await where();
  check('control: Up and Down before answering keep the focus on the choices, nothing sent', down.choice === 'gull' && up.choice === 'crow' && !down.prompt && !up.prompt && stub.choices.length === ch0, { down, up, sent: stub.choices.slice(ch0) });

  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...LETTER_B, text: 'b' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...LETTER_B });
  await until(() => stub.choices.length > ch0, 5000, 'the pressed choice to reach the stand-in').catch(() => {});
  await wait(300);
  const one = await where(), sent1 = stub.choices.slice(ch0);
  check('b on a one-question card sends B and leaves the focus in Prompt, Prompt still empty', sent1.length === 1 && sent1[0].request_id === 'q-1f' && JSON.stringify(sent1[0].answers) === '{"Which bird?":"gull"}' && one.prompt && !one.text, { one, sent1 });
  await gone('the bird card to go');

  // A two-question card: a pick in each from the keyboard, then Send focused and pressed with Enter.
  asks('q-1g', 'AskUserQuestion', { questions: [{ question: 'Which boat?', multiSelect: false, options: ['skiff', 'ferry'] }, { question: 'Which oar?', multiSelect: false, options: ['long', 'short'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card').catch(() => {});
  await wait(300);
  const ch1 = stub.choices.length;
  const ready = await ev(() => {
    const bs = [...document.querySelectorAll('.ask .ask-choice')];
    bs[0]?.click(); bs[3]?.click();
    return { n: bs.length };
  });
  await wait(200);
  const onSend = await ev(() => { const s = document.querySelector('.ask .ask-allow'); s?.focus(); return !!s && !s.disabled && document.activeElement === s; });
  precondition('the two-question card has a pick in each question and Send is on and focused', ready.n === 4 && onSend, { ready, onSend });
  await key('Enter');
  await until(() => stub.choices.length > ch1, 5000, 'the two answers to reach the stand-in').catch(() => {});
  await wait(300);
  const two = await where(), sent2 = stub.choices.slice(ch1);
  check('Send on a two-question card sends both answers and leaves the focus in Prompt', sent2.length === 1 && sent2[0].request_id === 'q-1g' && JSON.stringify(sent2[0].answers) === '{"Which boat?":"skiff","Which oar?":"short"}' && two.prompt, { two, sent2 });
  await gone('the two-question card to go');
}
