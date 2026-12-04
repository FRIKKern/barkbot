// Command+\ opens and closes the details panel as a press on the bot's name pill does (Shell.tsx),
// wherever the focus is: Escape could close it from anywhere, but nothing on the keyboard opened it
// again. A close from inside the panel puts the focus on the pill; one from Prompt leaves it there.
// Control: \ without Command types into Prompt and the panel stays. ⌘ and \ are sent as macOS sends
// them: a key down with no text, ⌘ held. The page is the oracle scene, the panel open.
export async function panelToggleKey({ check, precondition, ev, open, base, until, wait, page }) {
  const PILL = 'button[aria-label="View conversation details"]';
  const look = () => ev((pill) => ({
    expanded: document.querySelector(pill)?.getAttribute('aria-expanded') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    onPill: document.activeElement === document.querySelector(pill),
    onPrompt: document.activeElement === document.querySelector('.prompt'),
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
  }), PILL);
  const isOpen = (l) => l.expanded === 'true' && l.panel === 'open';
  const isShut = (l) => l.expanded === 'false' && l.panel === 'closed';
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const SLASH = { key: '\\', code: 'Backslash', windowsVirtualKeyCode: 220 };
  const cmdSlash = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...SLASH, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...SLASH, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
    await wait(30);
  };
  const bareSlash = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...SLASH, text: '\\', unmodifiedText: '\\' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...SLASH });
    await wait(30);
  };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => isOpen(await look()), 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition('the oracle scene is up with the details panel open', isOpen(start), start);

  // Control: a bare \ in Prompt is a \ in Prompt, and the panel stays open.
  const typedIn = await focus('.prompt');
  const before = (await look()).prompt ?? '';
  await bareSlash();
  await wait(300);
  const typed = await look();
  check('control: \\ without Command types into Prompt and the panel stays open', typedIn && typed.prompt === `${before}\\` && isOpen(typed), { typedIn, before, typed });
  await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });

  // From Prompt: Command+\ closes, Prompt keeps the focus; Command+\ again opens it.
  const onPrompt = await focus('.prompt');
  await cmdSlash();
  const shut = await settle(isShut);
  check('with Prompt focused and the panel open, Command+\\ closes it and Prompt keeps the focus', onPrompt && isShut(shut) && shut.onPrompt, { onPrompt, shut });
  await cmdSlash();
  const back = await settle(isOpen);
  check('Command+\\ again opens the panel and Prompt still has the focus', isOpen(back) && back.onPrompt, back);

  // From inside the panel: the focus goes to the pill.
  const onName = await focus('aside.details .who-name');
  await cmdSlash();
  const nameShut = await settle((l) => isShut(l) && l.onPill);
  check('with the focus in Bot name, Command+\\ closes the panel and the focus is on View conversation details', onName && isShut(nameShut) && nameShut.onPill, { onName, nameShut });
}
