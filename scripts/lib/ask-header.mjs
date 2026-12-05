// A question the bot sends with a header (AskUserQuestion's short tag, such as "Auth method") shows
// that tag in its card as a chip above the question words (Cards.tsx Head). Before it, the header was
// read (useConversation.ts questionsOf) but never drawn. Control: a question with no header has no
// tag. Runs in behaviour.mjs's question section, the live page against the stand-in Barkpark, with
// its helpers passed in.

export async function askHeader({ check, precondition, ev, wait, until, click, stub, choices, asks, say }) {
  const heads = () => ev(() => [...document.querySelectorAll('.ask .ask-question')].map((f) => {
    const tag = f.querySelector('.qcard-head .qcard-tag'), q = f.querySelector('.qcard-head .qcard-q');
    return {
      q: q?.textContent ?? null,
      tag: tag?.textContent ?? null,
      above: tag && q ? tag.getBoundingClientRect().bottom <= q.getBoundingClientRect().top + 0.5 : null,
    };
  }));

  asks('q-1h', 'AskUserQuestion', { questions: [{ question: 'How should people sign in?', header: 'Auth method', multiSelect: false, options: ['Password', 'Passkey'] }, { question: 'Which plan?', multiSelect: false, options: ['Free', 'Pro'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card with a header').catch(() => {});
  await wait(300);
  const c = await choices();
  precondition('the two-question card shows its four choices', c.length === 4, { c });
  const h = await heads();
  check('a question sent with header Auth method shows that tag in its card above the question words', h.length === 2 && h[0].q === 'How should people sign in?' && h[0].tag === 'Auth method' && h[0].above === true, { h });
  check('control: a question with no header has no tag element', h.length === 2 && h[1].q === 'Which plan?' && h[1].tag === null, { h });

  const ch0 = stub.choices.length;
  if (c[0]) { await click(...c[0].at); await wait(150); }
  if (c[2]) { await click(...c[2].at); await wait(150); }
  const at = await ev(() => { const r = document.querySelector('.ask .ask-allow')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) { await click(...at); await until(() => stub.choices.length > ch0, 5000, 'the two answers to reach the stand-in').catch(() => {}); }
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await choices()).length === 0, 5000, 'the card with a header to go').catch(() => {});
}
