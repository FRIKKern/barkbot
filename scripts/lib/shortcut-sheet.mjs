// Command+/ opens Keyboard shortcuts (overlays/Shortcuts.tsx; the key in overlays/index.tsx): a modal
// dialog listing the keys BarkBot answers, ⌘, and ⌘1 among them. Escape closes it and gives the focus
// back to Prompt. Shift+/ (a ?) opens it too when the focus is not in a text field.
// Controls: a / or a ? typed in Prompt goes into Prompt and opens nothing; an input method's
// Command+/ opens nothing. Keys are sent as macOS sends them (panel-toggle-key.mjs): ⌘ held, a key
// down with no text. The page is the oracle scene (/gate/oracle-turn-1040).
// On a Norwegian, Swedish, Danish or German keyboard / is Shift+7, so ⌘ with that opens the sheet too, whether the browser gives the
// / or the 7 with ⌘ held. Those keydowns are made in the page, so each says whether anything took it, and none says that a browser
// hands the press over: Safari keeps it for its tab overview on a German keyboard. So the sheet has a way in with no key as well,
// Keyboard shortcuts under Support in the account menu (overlays/Menus.tsx), pressed here with the pointer.
const META = 4, SHIFT = 8;
const SLASH = { key: '/', code: 'Slash', windowsVirtualKeyCode: 191 };
const QUESTION = { key: '?', code: 'Slash', windowsVirtualKeyCode: 191 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function shortcutSheet({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"]');
    const f = document.activeElement;
    return {
      open: !!d,
      modal: d?.getAttribute('aria-modal') ?? null,
      keys: d ? [...d.querySelectorAll('kbd')].map((k) => k.textContent.trim()) : [],
      inDialog: !!d && d.contains(f),
      onPrompt: f === document.querySelector('.prompt'),
      prompt: document.querySelector('.prompt')?.innerText ?? null,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 5000, 'Keyboard shortcuts'); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdSlash = async () => {
    try {
      await send('rawKeyDown', CMD, META);
      try { await send('rawKeyDown', SLASH, META); }
      finally { await send('keyUp', SLASH, META); }
    } finally { await send('keyUp', CMD, 0); }
  };
  const typed = async (k) => { await send('keyDown', { ...k, text: k.key, unmodifiedText: '/' }, k === QUESTION ? SHIFT : 0); await send('keyUp', k, k === QUESTION ? SHIFT : 0); await wait(60); };
  const emptyPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).prompt !== null, 15000, 'the oracle scene');
  const start = await look();
  precondition('the oracle scene is up with Prompt and no Keyboard shortcuts open', start.prompt !== null && !start.open, start);

  // Control: / and ? typed in Prompt go into Prompt and open nothing.
  await emptyPrompt();
  const inPrompt = await focus('.prompt');
  await typed(SLASH);
  await typed(QUESTION);
  await wait(300);
  const plain = await look();
  check('control: / and ? typed in Prompt go into Prompt and open nothing', inPrompt && !plain.open && plain.prompt?.trim() === '/?' && plain.onPrompt, { inPrompt, plain });
  await emptyPrompt();

  // An input method's Command+/ opens nothing (CDP cannot set isComposing; built in the page).
  await focus('.prompt');
  await ev(() => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', metaKey: true, isComposing: true, bubbles: true, cancelable: true })));
  await wait(300);
  const composing = await look();
  check("an input method's Command+/ opens nothing", !composing.open, composing);

  // Command+/ from Prompt: the sheet, modal, focus in it, ⌘, and ⌘1 among its keys.
  const readGuide = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"]');
    const body = d.querySelector('.shortcuts-body'), first = body.firstElementChild;
    const section = body.querySelector('section'), box = first.getBoundingClientRect(), area = body.getBoundingClientRect();
    return {
      described: !!first.id && d.getAttribute('aria-describedby') === first.id && document.getElementById(first.id) === first,
      visible: first.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box.height > 0 && box.top >= area.top && box.bottom <= area.bottom,
      text: first.innerText.trim(), group: section.querySelector('h3').innerText, label: section.getAttribute('aria-label'),
      rows: section.querySelectorAll('.shortcuts-row').length,
    };
  });
  await focus('.prompt');
  const beforeSheet = await look();
  precondition('Prompt has focus and the list is closed before Command+/', beforeSheet.onPrompt && !beforeSheet.open, beforeSheet);
  try {
    await cmdSlash();
    const byKey = await settle((l) => l.open && l.inDialog);
    check('Command+/ opens a modal dialog named Keyboard shortcuts with the focus in it, listing ⌘, and ⌘1', byKey.open && byKey.modal === 'true' && byKey.inDialog && byKey.keys.includes('⌘,') && byKey.keys.includes('⌘1'), byKey);
    const guide = await readGuide();
    check('the dialog describes how to close the list before trying a shortcut, above the first group',
      guide.described && guide.visible && guide.text === 'Press Esc to close this list, then try a shortcut.' && guide.rows > 0, guide);
    check('the first group is General, without promising the keys everywhere', guide.group === 'General' && guide.label === 'General' && guide.rows > 0, guide);
  } finally {
    const beforeEscape = await look();
    check('the list still has focus before Escape', beforeEscape.open && beforeEscape.inDialog, beforeEscape);
    if (beforeEscape.open) await key('Escape');
  }
  const shut = await settle((l) => !l.open);
  check('Escape closes Keyboard shortcuts and gives focus back to Prompt', !shut.open && shut.onPrompt, shut);

  // Shift+/ outside a text field opens it too; Close dialog closes it, focus back to the transcript.
  const onLog = await focus(LOG);
  await typed(QUESTION);
  const byQ = await settle((l) => l.open);
  check('Shift+/ with the focus on the transcript opens Keyboard shortcuts', onLog && byQ.open && byQ.inDialog, { onLog, byQ });
  await ev(() => document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"] button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.open);
  const back = await ev((s) => document.activeElement === document.querySelector(s), LOG);
  check('Close dialog closes Keyboard shortcuts and gives focus back to the transcript', !closed.open && back, { closed, back });

  // Keyboards where the character needs Shift. `press`: what stood before, and whether anything took the key (the app calls
  // preventDefault on a key it acts on), known when the event is over. `comes`: false when the wait runs out, a red.
  const US = { key: '/', code: 'Slash', metaKey: true }, NORDIC = { key: '/', code: 'Digit7', metaKey: true, shiftKey: true };
  const press = async (k) => ({ before: await look(), taken: await ev((k) => !(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...k })), k) });
  const comes = (want, what) => until(async () => want(await look()), 5000, what).then(() => true, () => false);
  const opensIt = async (k) => {
    const p = await press(k), came = await comes((l) => l.open && l.inDialog, 'Keyboard shortcuts');
    if (came) await key('Escape');
    const gone = await comes((l) => !l.open && l.onPrompt, 'Prompt again');
    const { panel } = await look();
    return { ...p, came, gone, panel, ok: !p.before.open && p.before.onPrompt && p.taken && came && gone && panel !== null && panel === p.before.panel };
  };
  const fromPrompt = await focus('.prompt');
  const us = await opensIt(US);
  check('control: the US Command+/ opens Keyboard shortcuts from Prompt, and Escape gives Prompt the focus back', fromPrompt && us.ok, { fromPrompt, us });
  const others = {
    'US, with Shift': { ...US, shiftKey: true }, 'US, with Shift, read as ?': { ...US, key: '?', shiftKey: true }, 'US, with Option': { ...US, altKey: true },
    'the number pad, with Shift': { ...US, code: 'NumpadDivide', shiftKey: true }, "the full stop's key, which is Quote": { ...NORDIC, code: 'Period' },
    'Nordic, / typed with no Command': { ...NORDIC, metaKey: false }, 'Nordic, with Ctrl': { ...NORDIC, ctrlKey: true },
    'Ctrl, no Command': { ...NORDIC, metaKey: false, ctrlKey: true }, 'an input method': { ...NORDIC, isComposing: true },
    'read as 7, no Shift (a seventh bot, and there are two)': { ...NORDIC, key: '7', shiftKey: false }, 'read as 7, no Command': { ...NORDIC, key: '7', metaKey: false }, 'read as 7, with Ctrl': { ...NORDIC, key: '7', ctrlKey: true },
    'the 7 of the number pad': { ...NORDIC, key: '7', code: 'Numpad7' }, 'the 8': { ...NORDIC, key: '8', code: 'Digit8' },
  };
  const wrong = [];
  for (const [name, k] of Object.entries(others)) {
    const p = await press(k), after = await look();
    if (p.before.open || !p.before.onPrompt || p.taken || after.open) wrong.push({ name, ...p, after });
  }
  check('control: / with Shift on a US keyboard or its number pad, with Option or Ctrl, with no Command or from an input method, and the 7 with one modifier missing or one too many, is taken by nothing and opens nothing', wrong.length === 0, wrong);
  for (const read of ['/', '7']) {
    const nordic = await opensIt({ ...NORDIC, key: read });
    check(`Command with Shift+7, the / of a Norwegian keyboard, handed to the page and read as ${read}, opens Keyboard shortcuts from Prompt and leaves the panel, and Escape gives Prompt the focus back`, nordic.ok, nordic);
  }

  // With the pointer alone: the account menu, Support, Keyboard shortcuts. `point` is false when there is nothing to press.
  const ROW = '.overlay[data-overlay="account-menu"] [role=menuitem]';
  const menus = () => ev((s) => {
    const rows = [...document.querySelectorAll(s)].map((r) => ({ name: r.textContent.trim(), expanded: r.getAttribute('aria-expanded') }));
    return { rows: rows.map((r) => r.name), support: rows.find((r) => r.name === 'Support')?.expanded ?? null };
  }, ROW);
  const shows = (want, what) => until(async () => want(await menus()), 5000, what).then(() => true, () => false);
  const point = async (sel, name) => {
    const at = await ev(([s, n]) => {
      const e = [...document.querySelectorAll(s)].find((x) => (x.getAttribute('aria-label') ?? x.textContent).trim().startsWith(n));
      const r = e?.getBoundingClientRect();
      return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
    }, [sel, name]);
    if (!at) return false;
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
    return true;
  };
  try {
    const onPrompt = await focus('.prompt'), shut = { ...(await look()), ...(await menus()) };
    const account = (await point('button', 'Open account menu')) && await shows((m) => m.support === 'false', 'the account menu');
    const support = account && (await point(ROW, 'Support')) && await shows((m) => m.support === 'true' && m.rows.includes('Copy version'), "Support's menu");
    const at = { ...(await look()), ...(await menus()) };
    check("control: the pointer opens the account menu and Support's menu in it, and no list of shortcuts", onPrompt && !shut.open && shut.rows.length === 0 && support && !at.open, { onPrompt, shut, account, support, at });
    const pressed = support && !at.open && await point(ROW, 'Keyboard shortcuts');
    const came = pressed && await comes((l) => l.open && l.modal === 'true' && l.inDialog, 'Keyboard shortcuts');
    const closed = came && await point('.shortcuts button', 'Close dialog');
    const gone = closed && await comes((l) => !l.open && l.onPrompt, 'Prompt again');
    check('with no key: Keyboard shortcuts under Support in the account menu opens the list with the focus in it, and Close dialog gives Prompt the focus back', gone, { at, pressed, came, closed, gone });
  } finally {
    // What a red left open: Escape closes Support's menu, then the account menu.
    for (let i = 0; i < 3 && await ev(() => !!document.querySelector('.overlay')); i++) await key('Escape');
  }
}
