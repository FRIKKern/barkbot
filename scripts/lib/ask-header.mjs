// A question that comes with a header (Claude's AskUserQuestion sends a short tag per question, up
// to 12 characters) shows it as a muted chip above the question words (Cards.tsx Head, .qcard-tag).
// Before it, useConversation.ts read the header and nothing drew it. Control: a question with no
// header has no tag element. Runs in behaviour.mjs's question section, after askMissing, with its
// helpers passed in.

export async function askHeader({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const heads = () => ev(() => [...document.querySelectorAll('.ask .ask-question')].map((f) => {
    const tag = f.querySelector('.qcard-head .qcard-tag'), q = f.querySelector('.qcard-head .qcard-q');
    return { q: q?.textContent ?? null, tag: tag?.textContent ?? null, above: !!(tag && q && tag.getBoundingClientRect().bottom <= q.getBoundingClientRect().top) };
  }));

  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'How should it sign in?', header: 'Auth method', multiSelect: false, options: ['token', 'password'] }, { question: 'Which port?', multiSelect: false, options: ['80', '443'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card with one header').catch(() => {});
  await wait(300);
  const h = await heads();
  precondition('the card shows both its questions', h.length === 2, { h });
  check("an AskUserQuestion with header Auth method shows that tag in its card above the question; control: a question with no header has no tag element",
    h[0]?.q === 'How should it sign in?' && h[0]?.tag === 'Auth method' && h[0]?.above === true && h[1]?.q === 'Which port?' && h[1]?.tag === null, { h });

  // Answer and let it go, so the sections after this one start with no card.
  const c = await choices(), ch0 = stub.choices.length;
  if (c.length === 4) { await click(...c[0].at); await click(...c[2].at); await wait(200); }
  const at = await ev(() => { const b = document.querySelector('.ask .ask-allow'); const r = b?.getBoundingClientRect(); return b && !b.disabled ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) { await click(...at); await until(() => stub.choices.length > ch0, 5000, 'the answers to reach the stand-in').catch(() => {}); }
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the header card to go').catch(() => {});
}
