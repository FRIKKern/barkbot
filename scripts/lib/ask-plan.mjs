// A plan the bot asks to start on (claude's ExitPlanMode) reads as a reply does: its ## line a
// heading, its numbered lines a list, its ** bold and its ` code (Transcript.tsx, ask.markdown).
// It was one <pre>, every mark shown as typed. Control: a command (Bash) still shows in a <pre>,
// as sent, its marks kept. Runs in behaviour.mjs's 'the bot asks leave' section, after the Deny
// check, the live page against the stand-in Barkpark, with its helpers passed in.

export async function askPlan({ check, ev, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the denied card to go').catch(() => {});
  const read = () => ev(() => {
    const d = document.querySelector('.ask .ask-detail');
    return { tag: d?.tagName ?? null, text: d?.textContent ?? null, h2: d?.querySelector('h2')?.textContent ?? null, ol: !!d?.querySelector('ol'),
      strong: d?.querySelector('ol strong')?.textContent ?? null, code: d?.querySelector('ol code')?.textContent ?? null };
  });
  asks('ask-plan', 'ExitPlanMode', { plan: '## Plan\n\n1. **Read** `a.ts`\n2. Change it' });
  await until(async () => /start on this plan/.test((await card()).what ?? ''), 5000, 'the plan card').catch(() => {});
  const plan = await read();
  const COMMAND = 'echo "## **hi**" `pwd`';
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); // the last one is over: a second ask waits behind the first
  asks('ask-cmd', 'Bash', { command: COMMAND });
  await until(async () => /run a command/.test((await card()).what ?? ''), 5000, 'the command card').catch(() => {});
  const cmd = await read();
  check('an ExitPlanMode ask whose plan holds ## Plan, 1. **Read** `a.ts` shows an h2, an ol with a strong and a code, and no ## or ** in its text; control: a Bash ask still shows its command in a pre as sent',
    plan.tag === 'DIV' && plan.h2 === 'Plan' && plan.ol && plan.strong === 'Read' && plan.code === 'a.ts' && !/##|\*\*|`/.test(plan.text ?? '##')
      && cmd.tag === 'PRE' && cmd.text === COMMAND,
    { plan, cmd });
}
