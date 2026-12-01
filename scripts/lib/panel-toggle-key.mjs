// Command+\ opens and closes the details panel as a press on the bot's name pill does, wherever the
// focus is (Shell.tsx). With Prompt focused it closes the panel and Prompt keeps the focus; again,
// it opens the panel, focus still in Prompt. From the Bot name field it closes the panel and the
// focus is on the pill (closePanel), where the panel opens again.
// Control: \ without Command types into Prompt and the panel stays as it was.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelToggleKey({ check, precondition, ev, open, base, until, wait, page }) {
  const PILL = 'button[aria-label="View conversation details"]';
  const look = () => ev((pill) => ({
    expanded: document.querySelector(pill)?.getAttribute('aria-expanded') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    onPill: document.activeElement === document.querySelector(pill),
    onPrompt: document.activeElement?.matches('.prompt') ?? false,
    prompt: document.querySelector('.prompt')?.textContent ?? null,
  }), PILL);
  const isOpen = (l) => l.expanded === 'true' && l.panel === 'open';
  const isShut = (l) => l.expanded === 'false' && l.panel === 'closed';
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const META = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
  const BACKSLASH = { key: '\\', code: 'Backslash', windowsVirtualKeyCode: 220 };
  const cmdBackslash = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...META, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...BACKSLASH, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...BACKSLASH, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...META, modifiers: 0 });
    await wait(30);
  };
  const backslash = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...BACKSLASH, text: '\\' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...BACKSLASH });
    await wait(30);
  };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => isOpen(await look()), 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition('the oracle scene is up with the details panel open', isOpen(start), start);

  // Control: \ alone types into Prompt; the panel stays open.
  const typed = await focus('.prompt');
  await backslash();
  await wait(200);
  const plain = await look();
  check('control: \\ without Command types into Prompt and the panel stays open (Prompt had the focus)',
    typed && isOpen(plain) && plain.onPrompt && (plain.prompt ?? '').endsWith('\\') && plain.prompt !== start.prompt, { typed, start, plain });

  // Command+\ in Prompt closes, then opens; Prompt keeps the focus and gets no backslash.
  await cmdBackslash();
  const shut = await settle(isShut);
  check('with Prompt focused and the panel open, Command+\\ closes the panel and Prompt keeps the focus (and nothing is typed)',
    isShut(shut) && shut.onPrompt && shut.prompt === plain.prompt, { plain, shut });
  await cmdBackslash();
  const back = await settle(isOpen);
  check('Command+\\ again opens the panel and Prompt keeps the focus',
    isOpen(back) && back.onPrompt && back.prompt === plain.prompt, { back });

  // From inside the panel: the Bot name field.
  const inName = await focus('aside.details input[aria-label="Bot name"]');
  await cmdBackslash();
  const fromName = await settle((l) => isShut(l) && l.onPill);
  check('with the focus in Bot name, Command+\\ closes the panel and the focus is on View conversation details (control: Bot name had the focus)',
    inName && isShut(fromName) && fromName.onPill, { inName, fromName });
  await cmdBackslash();
  const reopened = await settle(isOpen);
  check('Command+\\ from the pill opens the panel again and the focus stays on the pill', isOpen(reopened) && reopened.onPill, { reopened });
}
