// A choice whose answer Barkpark takes and never replies to gives up after 15 s (api.ts answerOnce):
// the page says the answer may have reached the bot and the card's choices can be pressed again.
// Before, the POST had no bound and the card stayed locked with no line for as long as the link
// stayed up. Control: while the answer is held, before the bound, the card is locked and no line is
// shown; released after the bound, nothing more is shown. Runs in behaviour.mjs's question section,
// the live page against the stand-in Barkpark, with its helpers passed in.

// Locked: a question card is up and none of its choices can be pressed. A one-question card shows
// its answered form while the answer is on its way (Cards.tsx QuestionCard), so it has no choice
// buttons then; a card with choices is locked when they are disabled (its fieldset).
const locked = (ev) => ev(() => !!document.querySelector('.qcard') && [...document.querySelectorAll('.ask-choice')].every((b) => b.matches(':disabled')));
// The answered form of the stone question: its letter and label.
const answered = (ev) => ev(() => {
  const q = [...document.querySelectorAll('.turn-ask .qcard')].find((c) => c.querySelector('.qcard-q')?.textContent === 'Which stone?' && c.querySelector('[aria-label="Your answer"]'));
  return q ? q.querySelector('[aria-label="Your answer"] .ask-letter')?.textContent + q.querySelector('[aria-label="Your answer"] .ask-label')?.textContent : null;
});
const line = (ev) => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
const emptyPrompt = (ev) => ev(() => {
  const box = document.querySelector('main.convo .prompt[aria-label="Prompt"]:empty');
  return box && { hint: box.getAttribute('data-placeholder'), height: box.offsetHeight };
});

export async function answerBound({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  await until(() => ev(() => !document.querySelector('.turn-ask')), 5000, 'the preceding question to be confirmed');
  const ordinary = await emptyPrompt(ev), ch0 = stub.choices.length;
  precondition('the empty Prompt names the bot before the question', ordinary?.height > 0 && /^Message .+/.test(ordinary.hint), ordinary);
  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'Which stone?', multiSelect: false, options: ['flint', 'slate'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the stone question card');
  await wait(300);
  const c = await choices(), open = await emptyPrompt(ev);
  precondition('the stone question shows its two lettered choices', c.map((x) => x.letter + x.label).join() === 'Aflint,Bslate', { c });
  precondition('no stone answer is held or shown yet', !stub.holdAnswer && !stub.heldAnswers.length && !(await answered(ev)) && stub.choices.length === ch0, { ch0, sent: stub.choices.slice(ch0) });
  check('before a pick the empty Prompt points to the choices', open?.hint === 'Choose an answer above' && open.height === ordinary.height, { ordinary, open });

  let after;
  try {
    stub.holdAnswer = true;
    const t0 = Date.now();
    await click(...c[1].at);
    await until(async () => stub.heldAnswers.length === 1 && stub.choices[ch0]?.request_id === 'q-1h' && (await answered(ev)) === 'Bslate', 5000, 'the stand-in to hold the displayed slate answer');
    const sending = await emptyPrompt(ev);
    check('while slate is on its way the empty Prompt names the bot again', sending?.hint === ordinary.hint && sending.height === ordinary.height, { ordinary, sending });
    await wait(1000);
    const held = { line: await line(ev), locked: await locked(ev), answered: await answered(ev), choices: (await choices()).length, heldAnswers: stub.heldAnswers.length };
    check('control: while Barkpark holds a choice\'s answer, the card is locked and no line is shown', held.heldAnswers === 1 && held.locked && held.answered === 'Bslate' && held.choices === 0 && !held.line, held);

    await until(async () => /may have reached the bot/.test((await line(ev)) ?? '') && await ev(() => document.querySelectorAll('.turn-ask .ask-choice:enabled').length === 2), 17000, 'the may-have-reached line and both choices to return');
    after = { line: await line(ev), locked: await locked(ev), ms: Date.now() - t0, choices: (await choices()).length };
    check('with Barkpark holding a choice\'s answer, the card shows the may-have-reached line within 17 s and its choices can be pressed again', /may have reached the bot/.test(after.line ?? '') && /15 s/.test(after.line ?? '') && after.ms < 17000 && after.ms >= 14000 && !after.locked && after.choices === 2, after);
    const reopened = await emptyPrompt(ev);
    check('when both choices reopen the empty Prompt points to them again', reopened?.hint === 'Choose an answer above' && reopened.height === ordinary.height, { ordinary, reopened });
  } finally {
    stub.holdAnswer = false; stub.heldAnswers.splice(0).forEach((done) => done());
  }

  await wait(800);
  const released = { line: await line(ev), locked: await locked(ev), choices: (await choices()).length, sent: stub.choices.slice(ch0) };
  check('released after the bound, nothing more is shown: the same line, the card still open, one answer sent', released.line === after.line && !released.locked && released.choices === 2 && released.sent.length === 1 && JSON.stringify(released.sent[0].answers) === '{"Which stone?":"slate"}', released);

  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the stone card to go');

  // This time the server answers promptly. Hold only that response on its way back to
  // the page and fire only the page's deadline. The stream and its timers run normally.
  asks('q-page-bound', 'AskUserQuestion', { questions: [{ question: 'Which stone?', multiSelect: false, options: ['flint', 'slate'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'a fresh stone card');
  await wait(300);
  const first = stub.choices.length;
  let before, back;
  try {
    await ev(() => {
      const fetch = window.fetch, timer = window.setTimeout;
      const hold = window.__pageAnswer = { held: 0, restore: () => {
        window.fetch = fetch; window.setTimeout = timer;
        hold.release(); delete window.__pageAnswer;
      } };
      const paused = new Promise((resolve) => { hold.release = resolve; });
      window.setTimeout = (fn, ms, ...args) => {
        const id = timer(fn, ms, ...args);
        if (ms === 80_000 && !hold.expire) hold.expire = () => { clearTimeout(id); fn(...args); };
        return id;
      };
      window.fetch = async (url, init) => {
        const response = await fetch(url, init);
        if (typeof init?.body === 'string' && init.body.includes('q-page-bound')) {
          hold.held++;
          await paused;
        }
        return response;
      };
    });
    await click(...(await choices())[1].at);
    await until(() => ev(() => window.__pageAnswer.held === 1), 5000, 'the page to hold the response');
    before = { pick: await answered(ev), line: await line(ev), locked: await locked(ev), sent: stub.choices.slice(first) };
    const timed = await ev(() => { const fire = window.__pageAnswer.expire; fire?.(); return !!fire; });
    await until(async () => (await choices()).length === 2, 3000, 'the choices to open again');
    back = { timed, line: await line(ev), active: await ev(() => document.querySelectorAll('.ask-choice:enabled').length), sent: stub.choices.length - first };
  } finally {
    await ev(() => window.__pageAnswer?.restore());
  }
  precondition('one slate answer reached the server and the page still shows the locked pick',
    before.locked && !before.line && before.pick === 'Bslate' && before.sent.length === 1 && before.sent[0].request_id === 'q-page-bound' && before.sent[0].answers['Which stone?'] === 'slate', before);
  check('a silent call at 80 s leaves a lost connection line and both choices active, with no automatic retry',
    back.timed && /connection was lost, so your answer may not have reached the bot/.test(back.line) && back.active === 2 && back.sent === 1, back);
  say('control_completed', { native: { operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the page-bound card to go');
}
