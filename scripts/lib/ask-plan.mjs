// A plan the bot asks to start on (claude's ExitPlanMode) reads as a reply does: its ## line a
// heading, its numbered lines a list, its ** bold and its ` code (Transcript.tsx, ask.markdown).
// It was one <pre>, every mark shown as typed. Control: a command (Bash) still shows in a <pre>,
// as sent, its marks kept. Runs in behaviour.mjs's 'the bot asks leave' section, after the Deny
// check, the live page against the stand-in Barkpark, with its helpers passed in.

// Also used by ask-marks. Read each card in place, with no data-text attribute for the default.
export async function checkAskSizes({ check, ev }, expected) {
  const sizes = await ev((selectors) => {
    const root = document.documentElement, before = root.getAttribute('data-text');
    const set = (size) => size === null ? root.removeAttribute('data-text') : root.setAttribute('data-text', size);
    const seen = {};
    try {
      for (const size of ['small', null, 'large']) {
        set(size);
        for (const selector of selectors) {
          const el = document.querySelector(selector);
          const style = el && getComputedStyle(el);
          (seen[selector] ??= []).push(style ? `${parseFloat(style.fontSize)}/${parseFloat(style.lineHeight)}` : 'missing');
        }
      }
    } finally { set(before); }
    return seen;
  }, Object.keys(expected));
  for (const [selector, want] of Object.entries(expected)) {
    check(`${selector} at Small, default and Large reads ${want} px (size/line height)`, sizes[selector].join(' ') === want, { sizes });
  }
}

export async function askPlan({ check, ev, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the denied card to go').catch(() => {});
  const read = () => ev(() => {
    const d = document.querySelector('.ask .ask-detail');
    return { tag: d?.tagName ?? null, text: d?.textContent ?? null, h2: d?.querySelector('h2')?.textContent ?? null, ol: !!d?.querySelector('ol'),
      strong: d?.querySelector('ol strong')?.textContent ?? null, code: d?.querySelector('ol code')?.textContent ?? null };
  });
  asks('ask-plan', 'ExitPlanMode', { plan: '## Plan\n\nCheck the names first.\n\n1. **Read** `a.ts`\n2. Change it' + '\n\nReview the next file.'.repeat(8) });
  await until(async () => /start on this plan/.test((await card()).what ?? ''), 5000, 'the plan card').catch(() => {});
  const plan = await read();
  await checkAskSizes({ check, ev }, {
    '.ask-leave .ask-what': '13/20 15/22 18/25',
    '.ask-plan > p': '13/20 15/22 18/25',
    '.ask-plan > h2': '16/22 18/24 21/27',
  });
  const room = await ev(() => {
    const body = document.querySelector('.ask-plan');
    const buttons = [...document.querySelectorAll('.ask-leave .ask-buttons button')];
    return {
      scrolls: !!body && body.scrollHeight > body.clientHeight && getComputedStyle(body).overflowY === 'auto',
      reachable: buttons.length === 2 && buttons.every((b) => {
        const r = b.getBoundingClientRect();
        return !b.disabled && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    };
  });
  check('a long plan scrolls inside its card and both actions can be reached', room.scrolls && room.reachable, room);
  const COMMAND = 'echo "## **hi**" `pwd`';
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); // the last one is over: a second ask waits behind the first
  asks('ask-cmd', 'Bash', { command: COMMAND });
  await until(async () => /run a command/.test((await card()).what ?? ''), 5000, 'the command card').catch(() => {});
  const cmd = await read();
  await checkAskSizes({ check, ev }, { '.ask-leave pre.ask-detail': '12/18 12/18 15/21' });
  check('an ExitPlanMode ask whose plan holds ## Plan, 1. **Read** `a.ts` shows an h2, an ol with a strong and a code, and no ## or ** in its text; control: a Bash ask still shows its command in a pre as sent',
    plan.tag === 'DIV' && plan.h2 === 'Plan' && plan.ol && plan.strong === 'Read' && plan.code === 'a.ts' && !/##|\*\*|`/.test(plan.text ?? '##')
      && cmd.tag === 'PRE' && cmd.text === COMMAND,
    { plan, cmd });
}
