// ⌘K opens Go to bot (Switcher.tsx): every bot in rail order, typing narrows it by name, Enter opens
// the highlighted bot as a tile press does. Read on the live page with three bots, the Main Bot
// (`mainName`) first, then `first` and `second` ({name, id}); the page starts on `first`. Keys are
// sent as macOS sends them: ⌘ held, a key down with no text.
export async function botSwitcher({ check, precondition, ev, open, base, until, wait, page, mainName, first, second }) {
  const state = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
      box: !!box,
      rows: box ? [...box.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [],
      lit: box?.querySelector('[role=option][aria-selected=true]')?.textContent.trim() ?? null,
      inBox: !!box && box.contains(document.activeElement),
      onPrompt: !!document.activeElement?.closest('.prompt'),
    };
  });
  const focusPrompt = () => ev(() => document.querySelector('.prompt')?.focus());
  const clearPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const K = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
  const cmdK = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const press = async (key, code, vk) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${first.name}, no Go to bot box is open, and Prompt is empty`, start.bot === first.id && !start.box && start.prompt === '', start);

  // Control: a bare k in Prompt is a k in Prompt, and no box opens.
  await focusPrompt();
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...K, text: 'k', unmodifiedText: 'k' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...K });
  await wait(400);
  const typed = await state();
  check('control: k without ⌘ types k into Prompt and opens no Go to bot box', typed.prompt === 'k' && !typed.box && typed.bot === first.id, typed);
  await clearPrompt();

  // ⌘K from Prompt: the box lists every bot in rail order, the field has the focus.
  await focusPrompt(); await cmdK();
  await until(async () => (await state()).box, 5000, 'the Go to bot box').catch(() => {});
  const listed = await state();
  check(`⌘K opens Go to bot listing ${mainName}, ${first.name}, ${second.name} in rail order, the first highlighted, its field focused, and no k in Prompt`,
    JSON.stringify(listed.rows) === JSON.stringify([mainName, first.name, second.name]) && listed.lit === mainName && listed.inBox && listed.prompt === '', listed);

  // Control: Escape closes it, opens nothing, and gives the focus back to Prompt.
  await press('Escape', 'Escape', 27); await wait(400);
  const shut = await state();
  check('control: Escape closes the box with no pick: the same page and ?bot=, and the focus back on Prompt', !shut.box && shut.bot === first.id && shut.header === first.name && shut.onPrompt, shut);

  // Typing narrows the list; Enter opens the one left.
  await focusPrompt(); await cmdK();
  await until(async () => (await state()).inBox, 5000, 'the Go to bot field').catch(() => {});
  const part = second.name.slice(0, 2).toLowerCase();
  await page.send('Input.insertText', { text: part });
  await wait(300);
  const narrowed = await state();
  check(`typing ${part} leaves ${second.name} alone, highlighted`, JSON.stringify(narrowed.rows) === JSON.stringify([second.name]) && narrowed.lit === second.name, narrowed);
  await press('Enter', 'Enter', 13);
  await until(async () => (await state()).bot === second.id, 10000, `Enter to open ${second.name}`).catch(() => {});
  await until(async () => (await state()).header === second.name, 10000, `${second.name}'s header`).catch(() => {});
  const went = await state();
  check(`Enter opens ${second.name}: the box is gone, the page is on its ?bot= and the header names it`, !went.box && went.bot === second.id && went.header === second.name, went);
}
