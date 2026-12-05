// A bot's question card draws the marks in its question and choices as a reply does (Cards.tsx Head
// and Choice, through Transcript.tsx Inline): 'Use `pnpm` or **npm**?' shows a code and a strong
// element, no backtick or star left. Before it, both were set as plain text. The answer sent stays
// the plain label, marks and all. Control: a plain question keeps its exact text, and a press still
// answers with its label. Runs in behaviour.mjs's question section, the live page against the
// stand-in Barkpark, with its helpers passed in.

export async function askMarks({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const head = () => ev(() => {
    const q = document.querySelector('.ask .qcard-q');
    const labels = [...document.querySelectorAll('.ask .ask-label')];
    return {
      text: q?.textContent ?? null,
      code: q?.querySelector('code')?.textContent ?? null,
      strong: q?.querySelector('strong')?.textContent ?? null,
      labels: labels.map((l) => ({ text: l.textContent, code: l.querySelector('code')?.textContent ?? null })),
    };
  });
  const answer = async (id, at, what) => {
    const ch0 = stub.choices.length;
    if (at) { await click(...at); await until(() => stub.choices.length > ch0, 5000, what).catch(() => {}); }
    const sent = stub.choices.slice(ch0);
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, `${id} to go`).catch(() => {});
    return sent;
  };

  asks('q-marks', 'AskUserQuestion', { questions: [{ question: 'Use `pnpm` or **npm**?', multiSelect: false, options: ['`pnpm`', 'npm'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the marked question card').catch(() => {});
  await wait(300);
  const c = await choices();
  precondition('the marked question card shows its two choices', c.length === 2, { c });
  const m = await head();
  const sent = await answer('the marked card', c[0]?.at, 'the marked choice to reach the stand-in');
  check('an ask whose question is Use `pnpm` or **npm**? shows a code and a strong element in .qcard-q with no backtick or star left, its `pnpm` choice a code element, and a press answers with the label as sent',
    m.text === 'Use pnpm or npm?' && m.code === 'pnpm' && m.strong === 'npm' && m.labels.length === 2 && m.labels[0].text === 'pnpm' && m.labels[0].code === 'pnpm'
      && sent.length === 1 && JSON.stringify(sent[0].answers) === JSON.stringify({ 'Use `pnpm` or **npm**?': '`pnpm`' }),
    { m, sent });

  asks('q-plain', 'AskUserQuestion', { questions: [{ question: 'Ship it now?', multiSelect: false, options: ['Yes', 'Later'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the plain question card').catch(() => {});
  await wait(300);
  const p = await head(), cp = await choices();
  const plain = await answer('the plain card', cp[1]?.at, 'the plain choice to reach the stand-in');
  check('control: a plain question keeps its exact text with no code or strong, and a press still answers with the label',
    p.text === 'Ship it now?' && p.code === null && p.strong === null && p.labels.map((l) => l.text).join('|') === 'Yes|Later'
      && plain.length === 1 && JSON.stringify(plain[0].answers) === JSON.stringify({ 'Ship it now?': 'Later' }),
    { p, plain });
}
