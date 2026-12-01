// A question that comes with the bot's short tag (AskUserQuestion's header, such as "Auth method")
// shows it on the question card as a chip above the question words (Cards.tsx Head, .qcard-tag).
// Before it, useConversation.ts read the header and nothing drew it. Control: a question with no
// header has no tag element. Runs in behaviour.mjs's question section, the live page against the
// stand-in Barkpark, with its helpers passed in.

export async function askHeader({ check, precondition, ev, wait, until, choices, asks, say }) {
  const heads = () => ev(() => [...document.querySelectorAll('.ask .ask-question')].map((f) => {
    const tag = f.querySelector('.qcard-head .qcard-tag'), q = f.querySelector('.qcard-head .qcard-q');
    return { q: q?.textContent ?? null, tag: tag?.textContent ?? null, tags: f.querySelectorAll('.qcard-tag').length, above: tag && q ? tag.getBoundingClientRect().bottom <= q.getBoundingClientRect().top + 0.5 : null };
  }));
  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'How do you sign in?', header: 'Auth method', multiSelect: false, options: ['password', 'key'] }, { question: 'Keep me signed in?', multiSelect: false, options: ['yes', 'no'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the card with a tagged question').catch(() => {});
  await wait(300);
  const h = await heads();
  precondition('the card shows its two questions', h.length === 2, { h });
  check('an AskUserQuestion with header Auth method shows that tag in its card above the question; control: a question with no header has no tag element', h.length === 2 && h[0].q === 'How do you sign in?' && h[0].tag === 'Auth method' && h[0].tags === 1 && h[0].above === true && h[1].q === 'Keep me signed in?' && h[1].tags === 0, { h });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the tagged card to go').catch(() => {});
}
