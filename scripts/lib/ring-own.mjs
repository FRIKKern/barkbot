// Where the keyboard is in your own messages: their bubble is lighter than the page, so a link, Copy and wide code there
// ring in a blue a little lighter than the one everywhere else (transcript.css .bubble-user), 3:1 or more on both sides.
// Before, the page's own blue read 2.98:1 on the bubble and less on code. Control: the bot's reply beside it keeps the
// page's blue. Dark; Light's own blue is held by scripts/contrast.test.mjs. Run in the stand-in's open conversation.
import { BLUE, keyboard, wrong } from './keyboard-ring.mjs';

const OWN = 'rgb(56, 150, 255)';

export async function ringOwn({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page }) {
  const { tab, settled, stop } = keyboard({ ev, page, wait });
  const said = (who) => `See [${who} page](https://example.com/${who}).\n\n\`\`\`js\nconst wide = '${'x'.repeat(200)}'\n\`\`\``;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: said('own') }, { seq: 2, role: 'assistant', source_markdown: said('their') }];
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(() => ev(() => document.querySelectorAll('.transcript .code-copy').length === 2), 30000, 'both messages with their code').catch(() => {});
    const there = await ev(() => ({ own: document.querySelectorAll('.bubble-user a, .bubble-user .code-copy, .bubble-user pre').length, theirs: document.querySelectorAll('.bubble-assistant a, .bubble-assistant .code-copy, .bubble-assistant pre').length }));
    precondition('a message of yours and a reply each show a link, Copy and wide code', there.own === 3 && there.theirs === 3, there);
    // Each stop with the message it is in, 'own', 'theirs' or neither, and what it is there: at most `most`, once round.
    const walk = async (most) => {
      const all = [];
      await ev(() => { window.__stops = new Set(); });
      for (let i = 0; i < most; i++) {
        await tab(); await settled();
        const s = await stop();
        if (!s || s.again) break;
        const at = await ev(() => { const e = document.activeElement; return { in: e.closest('.bubble-user') ? 'own' : e.closest('.bubble-assistant') ? 'theirs' : null, is: e.matches('a') ? 'link' : e.matches('.code-copy') ? 'copy' : e.matches('pre') ? 'code' : e.tagName }; });
        all.push({ ...s, ...at });
      }
      return all;
    };
    // One message at a time is in Tab's way (one-message.mjs): the newest, the reply, once round the window; then yours,
    // reached by Alt+Home as a person does.
    await ev(() => document.activeElement?.blur?.());
    const newest = await walk(60);
    await ev(() => document.querySelector('.transcript')?.focus());
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Home', code: 'Home', windowsVirtualKeyCode: 36, modifiers: 1 });
    await settled();
    const all = [...newest.filter((s) => s.in !== 'own'), ...(await walk(8)).filter((s) => s.in !== 'theirs')];
    const [own, theirs] = ['own', 'theirs'].map((m) => all.filter((s) => s.in === m)), whole = (l) => ['link', 'copy', 'code'].every((k) => l.filter((s) => s.is === k).length === 1) && l.length === 3;
    check('Tab through your own message: its link, Copy and wide code each draw one whole ring at 3:1 or more on both sides', whole(own) && !wrong(own, OWN).length, own);
    check('control: the reply\'s link, Copy and code keep the blue of every other control', whole(theirs) && !wrong(theirs, BLUE).length, theirs);
  } finally {
    await ev(() => document.activeElement?.blur?.()).catch(() => {});
    stub.rows = [];
  }
}
