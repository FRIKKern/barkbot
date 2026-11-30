// ⌘1 to ⌘9 pick the bot whose hint they are (Rail.tsx useCommandDigit): the rail's hints promised
// the keys, and until this rule the keys did nothing. Read on the live page with three bots, the
// Main Bot first, then `second` and `third` (ids); the page starts on `third`. ⌘ and a digit are
// sent as macOS sends them: a key down with no text, ⌘ held.
export async function cmdSwitch({ check, precondition, ev, open, base, until, wait, page, second, third }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
  }));
  const focusPrompt = () => ev(() => document.querySelector('.prompt')?.focus());
  const clearPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const digit = (d) => ({ key: d, code: `Digit${d}`, windowsVirtualKeyCode: 48 + Number(d) });
  const cmd = async (d) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...digit(d), modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...digit(d), modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const bare = async (d) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...digit(d), text: d, unmodifiedText: d });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...digit(d) });
  };

  await open(`${base}/?bot=${third}`);
  await until(async () => (await state()).bot === third && (await state()).tiles === 3, 15000, "the third bot's page").catch(() => {});
  await wait(300);
  const start = await state();
  precondition('the live page is on the third of three bots, its tile current, and Prompt is empty', start.bot === third && start.tiles === 3 && start.current?.startsWith(start.header ?? '\0') && start.prompt === '', start);

  // Control: a bare 2 in Prompt is a 2 in Prompt, and the page stays.
  await focusPrompt(); await bare('2'); await wait(500);
  const typed = await state();
  check('control: a bare 2 in Prompt types 2 and changes no bot (the page, its ?bot= and the current tile stay)',
    typed.prompt === '2' && typed.bot === third && typed.current === start.current && typed.header === start.header, typed);
  await clearPrompt();

  // Control: ⌘5 with three bots names no bot.
  await focusPrompt(); await cmd('5'); await wait(500);
  const past = await state();
  check('control: ⌘5 with three bots changes nothing (same page, ?bot=, current tile, and Prompt stays empty)',
    past.bot === third && past.current === start.current && past.header === start.header && past.prompt === '', past);

  // ⌘2 from Prompt: the second bot opens, as a press on its tile would.
  await focusPrompt(); await cmd('2');
  await until(async () => (await state()).bot === second, 10000, '⌘2 to open the second bot').catch(() => {});
  await wait(500);
  const went = await state();
  check('⌘2 opens the second bot: the page is on its ?bot=, its tile is current, the header names it, and no 2 lands in Prompt',
    went.bot === second && !!went.header && went.header !== start.header && went.current?.startsWith(went.header) && went.prompt === '', { start, went });
}
