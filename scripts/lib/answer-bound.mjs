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
  const q = [...document.querySelectorAll('.qcard')].find((c) => c.querySelector('.qcard-q')?.textContent === 'Which stone?' && c.querySelector('[aria-label="Your answer"]'));
  return q ? q.querySelector('[aria-label="Your answer"] .ask-letter')?.textContent + q.querySelector('[aria-label="Your answer"] .ask-label')?.textContent : null;
});
const line = (ev) => ev(() => document.querySelector('.chat-error')?.textContent ?? null);

export async function answerBound({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'Which stone?', multiSelect: false, options: ['flint', 'slate'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the stone question card').catch(() => {});
  await wait(300);
  const c = await choices(), ch0 = stub.choices.length;
  precondition('the stone question shows its two lettered choices', c.map((x) => x.letter + x.label).join() === 'Aflint,Bslate', { c });

  stub.holdAnswer = true;
  const t0 = Date.now();
  if (c[1]) { await click(...c[1].at); await until(() => stub.heldAnswers.length > 0, 5000, 'the choice to reach the stand-in').catch(() => {}); }
  await wait(1000);
  const held = { line: await line(ev), locked: await locked(ev), answered: await answered(ev), choices: (await choices()).length, heldAnswers: stub.heldAnswers.length };
  check('control: while Barkpark holds a choice\'s answer, the card is locked and no line is shown', held.heldAnswers === 1 && held.locked && held.answered === 'Bslate' && held.choices === 0 && !held.line, held);

  await until(async () => /may have reached the bot/.test((await line(ev)) ?? ''), 17000, 'the may-have-reached line').catch(() => {});
  const after = { line: await line(ev), locked: await locked(ev), ms: Date.now() - t0, choices: (await choices()).length };
  check('with Barkpark holding a choice\'s answer, the card shows the may-have-reached line within 17 s and its choices can be pressed again', /may have reached the bot/.test(after.line ?? '') && /15 s/.test(after.line ?? '') && after.ms < 17000 && after.ms >= 14000 && !after.locked && after.choices === 2, after);

  stub.holdAnswer = false; stub.heldAnswers.splice(0).forEach((done) => done());
  await wait(800);
  const released = { line: await line(ev), locked: await locked(ev), choices: (await choices()).length, sent: stub.choices.slice(ch0) };
  check('released after the bound, nothing more is shown: the same line, the card still open, one answer sent', released.line === after.line && !released.locked && released.choices === 2 && released.sent.length === 1 && JSON.stringify(released.sent[0].answers) === '{"Which stone?":"slate"}', released);

  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the stone card to go').catch(() => {});
}
