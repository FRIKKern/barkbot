// A bot's question card shows **bold** and `code` in its question and its choices as formatting, as a
// reply does (Cards.tsx Head and Choice, through Transcript.tsx Inline). Before, both went in as plain
// text, so 'Use `pnpm` or **npm**?' showed its backticks and stars. The answer sent stays the plain
// label. Control: a plain question keeps its exact text and a press still answers with the label.
// Runs in behaviour.mjs's question section, the live page against the stand-in Barkpark, with its
// helpers passed in.

const card = (ev) => ev(() => {
  const q = document.querySelector('.ask .qcard-q');
  const label = document.querySelector('.ask .ask-choice .ask-label');
  return q ? {
    text: q.textContent,
    code: [...q.querySelectorAll('code')].map((e) => e.textContent),
    strong: [...q.querySelectorAll('strong')].map((e) => e.textContent),
    label: label?.textContent ?? null,
    labelCode: label ? [...label.querySelectorAll('code')].map((e) => e.textContent) : [],
  } : null;
});

export async function askMarks({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const marked = 'Use `pnpm` or **npm**?';
  asks('q-marks', 'AskUserQuestion', { questions: [{ question: marked, multiSelect: false, options: ['`pnpm`', 'npm'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the marked question card').catch(() => {});
  await wait(300);
  const c = await choices();
  precondition('the marked question shows its two lettered choices', c.length === 2, { c });
  const m = await card(ev);
  check('an ask whose question is Use `pnpm` or **npm**? shows a code and a strong element in .qcard-q with no backtick or star left', !!m && m.text === 'Use pnpm or npm?' && m.code.join() === 'pnpm' && m.strong.join() === 'npm' && !/[`*]/.test(m.text), { m });
  check('a choice labelled `pnpm` shows a code element and no backtick', !!m && m.label === 'pnpm' && m.labelCode.join() === 'pnpm', { m });
  const ch0 = stub.choices.length;
  if (c[0]) { await click(...c[0].at); await until(() => stub.choices.length > ch0, 5000, 'the marked answer to reach the stand-in').catch(() => {}); }
  check('pressing the marked choice answers with its plain label, backticks and all', stub.choices.length === ch0 + 1 && JSON.stringify(stub.choices.at(-1)?.answers) === JSON.stringify({ [marked]: '`pnpm`' }), { sent: stub.choices.slice(ch0) });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the marked card to go').catch(() => {});

  asks('q-marks-plain', 'AskUserQuestion', { questions: [{ question: 'Which shell?', multiSelect: false, options: ['zsh', 'bash'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the plain question card').catch(() => {});
  await wait(300);
  const p = await card(ev), cp = await choices(), ch1 = stub.choices.length;
  check('control: a plain question keeps its exact text, with no code or strong element', !!p && p.text === 'Which shell?' && p.code.length === 0 && p.strong.length === 0 && p.label === 'zsh', { p });
  if (cp[1]) { await click(...cp[1].at); await until(() => stub.choices.length > ch1, 5000, 'the plain answer to reach the stand-in').catch(() => {}); }
  check('control: a press on a plain question still answers with the label', stub.choices.length === ch1 + 1 && JSON.stringify(stub.choices.at(-1)?.answers) === '{"Which shell?":"bash"}', { sent: stub.choices.slice(ch1) });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the plain card to go').catch(() => {});
}
