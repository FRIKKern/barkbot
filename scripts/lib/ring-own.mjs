// Where the keyboard is in your own messages: their bubble is lighter than the page, so a link, Copy and wide code there
// ring in a blue a little lighter than the one everywhere else (transcript.css .bubble-user), 3:1 or more on both sides.
// Before, the page's own blue read 2.98:1 on the bubble and less on code. Control: the bot's reply beside it keeps the
// page's blue. Dark; Light's own blue is held by scripts/contrast.test.mjs. Run in the stand-in's open conversation.
import { BLUE, keyboard, wrong } from './keyboard-ring.mjs';

const OWN = 'rgb(56, 150, 255)';

export async function ringOwn({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page }) {
  const { walk } = keyboard({ ev, page, wait });
  const said = (who) => `See [${who} page](https://example.com/${who}).\n\n\`\`\`js\nconst wide = '${'x'.repeat(200)}'\n\`\`\``;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: said('own') }, { seq: 2, role: 'assistant', source_markdown: said('their') }];
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(() => ev(() => document.querySelectorAll('.transcript .code-copy').length === 2), 30000, 'both messages with their code').catch(() => {});
    const there = await ev(() => ({ own: document.querySelectorAll('.bubble-user a, .bubble-user .code-copy, .bubble-user pre').length, theirs: document.querySelectorAll('.bubble-assistant a, .bubble-assistant .code-copy, .bubble-assistant pre').length }));
    precondition('a message of yours and a reply each show a link, Copy and wide code', there.own === 3 && there.theirs === 3, there);
    await ev(() => document.activeElement?.blur?.());
    // Which message each stop is in, told by what the walk reads of it: the window's order is yours, then the reply.
    const all = await walk(), inside = all.filter((s) => s.tag === 'PRE' || /(^| )code-copy( |$)/.test(s.cls) || /^(own|their) page$/.test(s.name));
    const own = inside.slice(0, 3), theirs = inside.slice(3);
    check('Tab through your own message: its link, Copy and wide code each draw one whole ring at 3:1 or more on both sides', own.length === 3 && own.some((s) => s.name === 'own page') && !wrong(own, OWN).length, own);
    check('control: the reply\'s link, Copy and code keep the blue of every other control', theirs.length === 3 && theirs.some((s) => s.name === 'their page') && !wrong(theirs, BLUE).length, theirs);
  } finally {
    await ev(() => document.activeElement?.blur?.()).catch(() => {});
    stub.rows = [];
  }
}
