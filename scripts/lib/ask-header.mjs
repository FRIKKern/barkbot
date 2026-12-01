// A question the bot sends with a header (AskUserQuestion's short tag, such as "Auth method") shows
// it as a chip above the question words (Cards.tsx Head, .qcard-tag). Before it, Question.header was
// read and never drawn. Control: a question with no header on the same card has no tag element.
// Runs in behaviour.mjs's question section, beside askMissing, with its helpers passed in.

export async function askHeader({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'How do you sign in?', header: 'Auth method', multiSelect: false, options: ['token', 'password'] }, { question: 'Which port?', multiSelect: false, options: ['80', '443'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the tagged card').catch(() => {});
  await wait(300);
  const c = await choices();
  precondition('the two-question card shows its four choices', c.length === 4, { c });
  const read = await ev(() => [...document.querySelectorAll('.ask .ask-question')].map((f) => {
    const tag = f.querySelector('.qcard-tag');
    const q = f.querySelector('.qcard-q');
    return { q: q?.textContent ?? null, tag: tag?.textContent ?? null, above: tag && q ? tag.getBoundingClientRect().bottom <= q.getBoundingClientRect().top : null };
  }));
  check('an AskUserQuestion with header Auth method shows that tag in its card above the question', read.length === 2 && read[0].q === 'How do you sign in?' && read[0].tag === 'Auth method' && read[0].above === true, { read });
  check('control: a question with no header has no tag element', read.length === 2 && read[1].q === 'Which port?' && read[1].tag === null, { read });

  // Answer both and let the card go, so the next rule starts clean.
  if (c[0]) { await click(...c[0].at); await wait(200); }
  if (c[2]) { await click(...c[2].at); await wait(200); }
  const ch0 = stub.choices.length;
  const at = await ev(() => { const r = document.querySelector('.ask .ask-allow')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) { await click(...at); await until(() => stub.choices.length > ch0, 5000, 'the two answers to reach the stand-in').catch(() => {}); }
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the tagged card to go').catch(() => {});
}
