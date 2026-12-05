// A bot's question shows its **bold** and `code` as formatting in the card (Cards.tsx Head and
// Choice, through Transcript.tsx Inline), as the same words in a reply do. Before it, the question
// and each choice label went in as plain text, so 'Use `pnpm` or **npm**?' showed its backticks and
// stars. The answer sent stays the plain label. Control: a plain question keeps its exact text and a
// press still answers with the label. Runs in behaviour.mjs's question section, the live page against
// the stand-in Barkpark, with its helpers passed in.

// The waiting card's question: its text, whether it holds a code and a strong element, and its
// first choice's label as shown and whether that label holds a code element.
const head = (ev) => ev(() => {
  const q = document.querySelector('.ask .ask-question .qcard-q'), l = document.querySelector('.ask .ask-choice .ask-label');
  return q ? { text: q.textContent, code: q.querySelector('code')?.textContent ?? null, strong: q.querySelector('strong')?.textContent ?? null, label: l?.textContent ?? null, labelCode: l?.querySelector('code')?.textContent ?? null } : null;
});

export async function askMarks({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const QUESTION = 'Use `pnpm` or **npm**?';
  asks('q-1h', 'AskUserQuestion', { questions: [{ question: QUESTION, multiSelect: false, options: ['`pnpm`', 'npm'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the pnpm or npm card').catch(() => {});
  await wait(300);
  const c = await choices(), h = await head(ev);
  precondition('the pnpm or npm card shows its two choices', c.length === 2, { c });
  check('an ask whose question is Use `pnpm` or **npm**? shows a code and a strong element in .qcard-q with no backtick or star left', h?.text === 'Use pnpm or npm?' && h.code === 'pnpm' && h.strong === 'npm' && h.label === 'pnpm' && h.labelCode === 'pnpm', { h });

  const ch0 = stub.choices.length;
  if (c[0]) { await click(...c[0].at); await until(() => stub.choices.length > ch0, 5000, 'the pnpm answer to reach the stand-in').catch(() => {}); }
  check('a press on a choice shown as code still answers with its plain label', JSON.stringify(stub.choices.at(-1)?.answers) === JSON.stringify({ [QUESTION]: '`pnpm`' }), { sent: stub.choices.slice(ch0) });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the pnpm or npm card to go').catch(() => {});

  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'Which shelf?', multiSelect: false, options: ['top', 'bottom'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the shelf card').catch(() => {});
  await wait(300);
  const c2 = await choices(), h2 = await head(ev), ch1 = stub.choices.length;
  precondition('the shelf card shows its two choices', c2.length === 2, { c2 });
  if (c2[1]) { await click(...c2[1].at); await until(() => stub.choices.length > ch1, 5000, 'the shelf answer to reach the stand-in').catch(() => {}); }
  check('control: a plain question keeps its exact text and a press still answers with the label', h2?.text === 'Which shelf?' && h2.code === null && h2.strong === null && JSON.stringify(stub.choices.at(-1)?.answers) === '{"Which shelf?":"bottom"}', { h2, sent: stub.choices.slice(ch1) });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the shelf card to go').catch(() => {});
}
