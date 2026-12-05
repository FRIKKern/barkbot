// Answering the bot's question card from the keyboard leaves the focus in Prompt (Cards.tsx
// QuestionCard). Before it, the pressed choice went (a one-question card turns into its answered
// card) or was disabled with Send's fieldsets, and the focus fell to the page. Control: Up and Down
// before answering keep the focus on the choices. Runs in behaviour.mjs's question section, the live
// page against the stand-in Barkpark, with its helpers passed in.

const LETTER_B = { key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 };

export async function askAnswerFocus({ check, precondition, ev, page, wait, until, key, stub, choices, asks, say }) {
  const where = () => ev(() => {
    const f = document.activeElement;
    return f?.classList.contains('ask-choice') ? 'choice:' + (f.querySelector('.ask-label')?.textContent ?? '') : f?.closest('.prompt') ? 'prompt' : f?.className || f?.tagName || null;
  });
  const gone = async (what) => {
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, what).catch(() => {});
  };

  // A card left up by a first try that failed (retry runs the rule again) goes first.
  if ((await choices()).length) await gone('a card left from a first try to go');

  // One question: the focus on its first choice, Down and Up stay on the choices, then b answers.
  asks('q-1f', 'AskUserQuestion', { questions: [{ question: 'Which bird?', multiSelect: false, options: ['crow', 'wren', 'tern'] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the bird question card').catch(() => {});
  await wait(300);
  const ch0 = stub.choices.length;
  const start = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  precondition('the bird question shows its three choices, the focus on A', start && (await choices()).length === 3, { start });
  await key('ArrowDown'); await wait(150);
  const down = await where();
  await key('ArrowUp'); await wait(150);
  const up = await where();
  check('control: Down and Up before answering keep the focus on the choices, nothing sent', down === 'choice:wren' && up === 'choice:crow' && stub.choices.length === ch0, { down, up, sent: stub.choices.slice(ch0) });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...LETTER_B, text: 'b' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...LETTER_B });
  await until(() => stub.choices.length > ch0, 5000, 'the bird answer to reach the stand-in').catch(() => {});
  await wait(300);
  const one = { sent: stub.choices.slice(ch0), at: await where() };
  check('b pressed on a one-question card answers it and the focus is in Prompt', one.sent.length === 1 && JSON.stringify(one.sent[0].answers) === '{"Which bird?":"wren"}' && one.at === 'prompt', one);
  await gone('the bird card to go');

  // Two questions: a pick in each, then Enter on the focused Send.
  asks('q-1g', 'AskUserQuestion', { questions: [{ question: 'Which boat?', multiSelect: false, options: ['skiff', 'yawl'] }, { question: 'Which oar?', multiSelect: false, options: ['long', 'short'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card').catch(() => {});
  await wait(300);
  const ch1 = stub.choices.length;
  const ready = await ev(() => {
    const cs = [...document.querySelectorAll('.ask .ask-choice')];
    cs[0]?.click(); cs[3]?.click();
    return true;
  });
  await wait(200);
  const onSend = await ev(() => { const s = document.querySelector('.ask .ask-allow'); s?.focus(); return !!s && !s.disabled && document.activeElement === s; });
  precondition('the two-question card has a pick in each and the focus on its Send', ready && onSend, { onSend });
  await key('Enter');
  await until(() => stub.choices.length > ch1, 5000, 'the two answers to reach the stand-in').catch(() => {});
  await wait(300);
  const two = { sent: stub.choices.slice(ch1), at: await where() };
  check('Send pressed from the keyboard on a two-question card answers both and the focus is in Prompt', two.sent.length === 1 && JSON.stringify(two.sent[0].answers) === '{"Which boat?":"skiff","Which oar?":"short"}' && two.at === 'prompt', two);
  await gone('the two-question card to go');
}
