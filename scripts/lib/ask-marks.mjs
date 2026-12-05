// A bot's question and its choices show **bold** and `code` as marks, as a reply does (Cards.tsx Head
// and Choice through Transcript.tsx Inline). Before it, 'Use `pnpm` or **npm**?' showed its backticks
// and stars. The answer sent stays the label as the bot wrote it. Control: a plain question keeps its
// exact words and a press answers with its label. Runs in behaviour.mjs's question section, the live
// page against the stand-in Barkpark, with its helpers passed in.

let runs = 0; // fresh ask ids when retry() runs the rule a second time

export async function askMarks({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const run = ++runs, id0 = `q-mk0-${run}`, id1 = `q-mk1-${run}`;
  const head = () => ev(() => {
    const q = document.querySelector('.ask .qcard-q');
    const label = document.querySelector('.ask .ask-choice .ask-label');
    return {
      q: q?.textContent ?? null,
      code: [...(q?.querySelectorAll('code') ?? [])].map((e) => e.textContent),
      strong: [...(q?.querySelectorAll('strong') ?? [])].map((e) => e.textContent),
      labelCode: [...(label?.querySelectorAll('code') ?? [])].map((e) => e.textContent),
    };
  });
  const answer = async (id, at, what) => {
    const n = stub.choices.length;
    if (at) { await click(...at); await until(() => stub.choices.length > n, 5000, what).catch(() => {}); }
    const sent = stub.choices.length > n ? stub.choices.at(-1) : null;
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, 'the card to go').catch(() => {});
    return sent?.request_id === id ? JSON.stringify(sent.answers) : null;
  };

  // Control: a plain question.
  asks(id0, 'AskUserQuestion', { questions: [{ question: 'Which tool, npm or pnpm?', multiSelect: false, options: ['npm', 'pnpm'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the plain question card').catch(() => {});
  await wait(300);
  const c0 = await choices();
  precondition('the plain question card shows its two choices', c0.length === 2, { c0 });
  const h0 = await head();
  const a0 = await answer(id0, c0[1]?.at, 'the plain answer to reach the stand-in');
  check('control: a plain question keeps its exact text, with no code or strong, and pressing B answers with its label', h0.q === 'Which tool, npm or pnpm?' && h0.code.length === 0 && h0.strong.length === 0 && c0.map((x) => x.label).join() === 'npm,pnpm' && a0 === '{"Which tool, npm or pnpm?":"pnpm"}', { h0, c0, a0 });

  // A question and choices with marks.
  asks(id1, 'AskUserQuestion', { questions: [{ question: 'Use `pnpm` or **npm**?', multiSelect: false, options: ['`pnpm`', '**npm**'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the marked question card').catch(() => {});
  await wait(300);
  const c1 = await choices();
  precondition('the marked question card shows its two choices', c1.length === 2, { c1 });
  const h1 = await head();
  const a1 = await answer(id1, c1[0]?.at, 'the marked answer to reach the stand-in');
  check('an ask whose question is Use `pnpm` or **npm**? shows a code and a strong element in .qcard-q with no backtick or star left', h1.q === 'Use pnpm or npm?' && h1.code.join() === 'pnpm' && h1.strong.join() === 'npm', { h1 });
  check('its choices show their marks too (`pnpm` as code, no backtick or star in a label), and pressing A still answers with the label as the bot wrote it', c1.map((x) => x.label).join() === 'pnpm,npm' && h1.labelCode.join() === 'pnpm' && a1 === JSON.stringify({ 'Use `pnpm` or **npm**?': '`pnpm`' }), { c1, h1, a1 });
}
