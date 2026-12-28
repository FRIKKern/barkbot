// A plan the bot asks to start on scrolls in its own box (transcript.css .ask-detail), so a ring drawn outside a link, a
// wide table or a wide code block at that box's edge was cut. Tab through a plan that holds one of each, all against the
// left edge: each draws one whole blue ring (base.css), and the box's words stand where the card's own do.
// Runs in behaviour.mjs's 'the bot asks leave' section, after ask-plan, with its helpers passed in.
import { BLUE, keyboard, wrong } from './keyboard-ring.mjs';

const WIDE = 'a_long_word_'.repeat(14);
const PLAN = `[The page](https://example.com/) first.\n\n| ${WIDE} | b |\n|---|---|\n| 1 | 2 |\n\n\`\`\`js\nconst x = '${WIDE}'\n\`\`\``;

export async function ringPlan({ check, ev, until, wait, asks, say, card, page }) {
  const { tab, settled, stop } = keyboard({ ev, page, wait });
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); // the last one is over: a second ask waits behind the first
  asks('ask-ring', 'ExitPlanMode', { plan: PLAN });
  await until(async () => /start on this plan/.test((await card()).what ?? '') && await ev(() => !!document.querySelector('.ask .ask-detail pre[tabindex]') && !!document.querySelector('.ask .ask-detail .table-box[tabindex]')), 5000, 'the plan with its wide table and code').catch(() => {});
  await ev(() => document.querySelector('.transcript')?.focus());
  const all = [];
  for (let i = 0; i < 60 && !all.some((s) => s.cls.includes('ask-deny') || s.cls.includes('ask-allow')); i++) { await tab(); await settled(); const s = await stop(); if (!s) break; all.push({ ...s, plan: await ev(() => !!document.activeElement?.closest('.ask-detail')) }); }
  const inside = all.filter((s) => s.plan), left = await ev(() => ['.ask .ask-what', '.ask .ask-detail a'].map((q) => document.querySelector(q)?.getBoundingClientRect().left ?? null));
  check('Tab through a plan: its link, wide table, Copy and wide code each draw one whole blue ring, and its words stand under the card\'s', ['The page', 'Table', 'Copy code'].every((n) => inside.some((s) => s.name.startsWith(n) || (n === 'Table' && s.cls === 'table-box'))) && inside.some((s) => s.tag === 'PRE') && !wrong(inside, BLUE).length && left[0] !== null && Math.abs(left[0] - left[1]) <= 0.5, { inside: inside.map((s) => s.name || s.tag), left, wrong: wrong(inside, BLUE) });
  await ev(() => document.activeElement?.blur?.());
}
