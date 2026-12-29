// Command+\ opens and closes the details panel as a press on the bot's name pill does (Shell.tsx),
// wherever the focus is: Escape could close it from anywhere, but nothing on the keyboard opened it
// again. A close from inside the panel puts the focus on the pill; one from Prompt leaves it there.
// Control: \ without Command types into Prompt and the panel stays. ⌘ and \ are sent as macOS sends
// them: a key down with no text, ⌘ held. The page is the oracle scene, the panel open.
// On a Norwegian, Swedish, Danish or German Mac keyboard \ is Option+Shift+7: ⌘ with that is the same key, and the bot's own
// page (BotPage.tsx) holds it back too, whichever of that key's characters the browser gives
// with ⌘ held. Those keydowns are made in the page, so each says whether anything took it, and none says that a browser hands the
// press over: Safari keeps it for its tab overview on a Norwegian keyboard.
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

  // Keyboards where the character needs Option and Shift. `press`: what stood before, and whether anything took the key (the
  // app calls preventDefault on a key it acts on), known when the event is over. `comes`: false when the wait runs out, a red.
  const US = { key: '\\', code: 'Backslash', metaKey: true };
  const NORDIC = { key: '\\', code: 'Digit7', metaKey: true, altKey: true, shiftKey: true };
  // What a browser may give for that key with Command held: its \, its 7 (no modifier counted), its | (Shift not counted).
  const READ = ['\\', '7', '|'];
  const press = async (k) => ({ before: await look(), taken: await ev((k) => !(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...k })), k) });
  const comes = (want, what) => until(async () => want(await look()), 5000, what).then(() => true, () => false);
  const turns = async (k, from, to) => { const p = await press(k), came = await comes(to, 'the panel to turn'); return { ...p, came, ok: from(p.before) && p.taken && came }; };

  // Controls, the same before and after: the US key and Ctrl+\ work, so the listener is there for what follows.
  const inPrompt = await focus('.prompt');
  const us = [await turns(US, isShut, isOpen), await turns({ ...US, metaKey: false, ctrlKey: true }, isOpen, isShut), await turns(US, isShut, isOpen)];
  check('control: from Prompt Command+\\ opens the panel, Ctrl+\\ closes it, Command+\\ opens it', inPrompt && us.every((s) => s.ok), { inPrompt, us });
  const others = {
    'US, with Shift': { ...US, shiftKey: true }, 'US, with Shift, read as |': { ...US, key: '|', shiftKey: true },
    'US, with Option': { ...US, altKey: true }, 'US, with Option and Shift': { ...US, altKey: true, shiftKey: true },
    'Ctrl and Shift': { ...US, metaKey: false, ctrlKey: true, shiftKey: true },
    'Nordic, \\ typed with no Command': { ...NORDIC, metaKey: false }, 'Nordic, a | with Command': { ...NORDIC, key: '|', shiftKey: false },
    'read as 7, no Shift': { ...NORDIC, key: '7', shiftKey: false }, 'read as 7, no Command': { ...NORDIC, key: '7', metaKey: false }, 'read as 7, with Ctrl': { ...NORDIC, key: '7', ctrlKey: true },
    'the 7 of the number pad': { ...NORDIC, key: '7', code: 'Numpad7' }, 'the 8': { ...NORDIC, key: '8', code: 'Digit8' },
    'AltGr on Windows types \\': { key: '\\', code: 'Minus', ctrlKey: true, altKey: true }, 'the same with Shift': { key: '\\', code: 'Minus', ctrlKey: true, altKey: true, shiftKey: true },
    'an input method': { ...NORDIC, isComposing: true },
  };
  const wrong = [];
  for (const [name, k] of Object.entries(others)) {
    const p = await press(k), after = await look();
    if (!isOpen(p.before) || !p.before.onPrompt || p.taken || !isOpen(after)) wrong.push({ name, ...p, after });
  }
  check('control: \\ with Option or Shift on a US keyboard, with AltGr, with no Command or from an input method, and the 7 with one modifier missing or one too many, is taken by nothing, and the panel stays open', wrong.length === 0, wrong);

  for (const read of READ) {
    const k = { ...NORDIC, key: read }, closes = await turns(k, isOpen, isShut), opens = await turns(k, isShut, isOpen);
    const last = await look(), list = await ev(() => !!document.querySelector('[role=dialog]:not(.preview)'));
    check(`Command with Option+Shift+7, the \\ of a Norwegian Mac keyboard, handed to the page and read as ${read}, closes the panel and opens it again, Prompt keeping the focus and no list of shortcuts opening`, closes.ok && opens.ok && closes.before.onPrompt && last.onPrompt && !list, { closes, opens, last, list });
  }

  // The bot's own page over the panel holds the key back: it is taken, and the panel under it stays. When the page is closed it works.
  const PAGE = '.bot-page';
  const under = () => ev((p) => ({ page: !!document.querySelector(p), onPage: !!document.activeElement?.matches(p), panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null }), PAGE);
  const stands = (want, what) => until(async () => want(await under()), 5000, what).then(() => true, () => false);
  const pressUnder = async (k) => { const before = await under(), { taken } = await press(k); return { before, taken, after: await under() }; };
  const held = (s) => s.before.page && s.before.panel === 'open' && s.taken && s.after.page && s.after.panel === 'open';
  await ev(() => document.querySelector('aside.details button[aria-label="Bot settings"]')?.click());
  const up = await stands((l) => l.page && l.onPage && l.panel === 'open', "the bot's page");
  const usHeld = await pressUnder(US), usShift = await pressUnder({ ...US, shiftKey: true });
  check("control: the bot's page holds back Command+\\ and lets the US key with Shift by, as before", up && held(usHeld) && usShift.before.page && !usShift.taken && usShift.after.panel === 'open', { up, usHeld, usShift });
  for (const read of READ) {
    const nordicHeld = await pressUnder({ ...NORDIC, key: read });
    check(`the bot's page holds back the Norwegian keyboard's Command+\\ too, handed to the page and read as ${read}: the key is taken and the panel under the page stays open`, up && held(nordicHeld), { up, nordicHeld });
  }
  await ev((p) => document.querySelector(`${p} button[aria-label="Close"]`)?.click(), PAGE);
  const gone = await stands((l) => !l.page && l.panel === 'open', "the bot's page to close");
  const free = await turns(NORDIC, isOpen, isShut);
  check("with the bot's page closed again the same key, handed to the page, closes the panel", up && gone && free.ok, { up, gone, free });
}
