// The bot's question card shows bold and code in its question and choices as formatting, as a reply
// does (Cards.tsx Head and Choice, through Transcript.tsx Inline). Before it, the question and each
// label were put in as plain text, so 'Use `pnpm` or **npm**?' showed its backticks and stars.
// The answer sent stays the label as the bot wrote it. Control: a plain question keeps its exact
// text, and a press still answers with the label. Runs in behaviour.mjs's question section, the live
// page against the stand-in Barkpark, with its helpers passed in.

import { checkAskSizes } from './ask-plan.mjs';

const Q = 'Use `pnpm` or **npm**?';

export async function askMarks({ check, precondition, wait, until, click, ev, stub, choices, asks, say }) {
  const card = () => ev(() => {
    const q = document.querySelector('.ask .qcard-q');
    const marks = (el) => (el ? [...el.querySelectorAll('code, strong')].map((m) => m.tagName.toLowerCase() + ':' + m.textContent) : null);
    return {
      q: q?.textContent ?? null,
      qMarks: marks(q),
      labels: [...document.querySelectorAll('.ask .ask-label')].map((l) => ({ text: l.textContent, marks: marks(l) })),
    };
  });
  const answer = async (id, label, what) => {
    const c = await choices(), ch0 = stub.choices.length;
    const b = c.find((x) => x.label === label);
    if (b) { await click(...b.at); await until(() => stub.choices.length > ch0, 5000, what).catch(() => {}); }
    const sent = stub.choices.slice(ch0);
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, `${what}: the card to go`).catch(() => {});
    return sent.filter((s) => s.request_id === id);
  };

  asks('q-1m', 'AskUserQuestion', { questions: [{ question: Q, multiSelect: false, options: [
    { label: '`pnpm`', description: 'Reuse the packages already on this computer.' }, { label: '**npm**' },
  ] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the marked question card').catch(() => {});
  await wait(300);
  precondition('the marked question card shows its two choices', (await choices()).length === 2, { c: await choices() });
  const m = await card();
  check('an ask whose question is Use `pnpm` or **npm**? shows a code and a strong element in .qcard-q with no backtick or star left',
    m.q === 'Use pnpm or npm?' && JSON.stringify(m.qMarks) === '["code:pnpm","strong:npm"]', m);
  check('its choices `pnpm` and **npm** show as code and strong, with no backtick or star left',
    JSON.stringify(m.labels) === '[{"text":"pnpm","marks":["code:pnpm"]},{"text":"npm","marks":["strong:npm"]}]', m);
  await checkAskSizes({ check, ev }, {
    '.turn-ask .qcard-q': '13/20 15/22 18/25',
    '.turn-ask .ask-label': '12/18 14/20 17/23',
    '.turn-ask .ask-label code': '12/18 13.02/20 15.81/23',
    '.turn-ask .ask-note': '12/18 13/18 16/21',
  });
  const narrow = await ev(() => {
    const note = document.querySelector('.turn-ask .ask-note'), row = note?.closest('.ask-choice');
    if (!row) return null;
    const before = row.style.width;
    try {
      row.style.width = '200px';
      return { wraps: note.offsetHeight > parseFloat(getComputedStyle(note).lineHeight), fits: row.scrollWidth <= row.clientWidth };
    } finally { row.style.width = before; }
  });
  check('the description wraps inside a narrow choice', narrow?.wraps && narrow.fits, { narrow });
  const sentM = await answer('q-1m', 'npm', 'the marked choice to reach the stand-in');
  check('pressing **npm** answers with the label as the bot wrote it', sentM.length === 1 && JSON.stringify(sentM[0].answers) === JSON.stringify({ [Q]: '**npm**' }), { sentM });

  asks('q-1p', 'AskUserQuestion', { questions: [{ question: 'Which size? (small or large)', multiSelect: false, options: ['small', 'large'] }] });
  await until(async () => (await choices()).length === 2, 5000, 'the plain question card').catch(() => {});
  await wait(300);
  const p = await card();
  const sentP = await answer('q-1p', 'large', 'the plain choice to reach the stand-in');
  check('control: a plain question keeps its exact text and no mark, and a press still answers with the label',
    p.q === 'Which size? (small or large)' && p.qMarks?.length === 0 && p.labels.map((l) => l.text).join() === 'small,large'
      && sentP.length === 1 && JSON.stringify(sentP[0].answers) === '{"Which size? (small or large)":"large"}', { p, sentP });
}
