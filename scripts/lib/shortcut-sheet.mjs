// Command+/ opens Keyboard shortcuts (overlays/Shortcuts.tsx; the key in overlays/index.tsx): a modal
// dialog listing the keys BarkBot answers, ⌘, and ⌘1 among them. Escape closes it and gives the focus
// back to Prompt. Shift+/ (a ?) opens it too when the focus is not in a text field.
// Controls: a / or a ? typed in Prompt goes into Prompt and opens nothing; an input method's
// Command+/ opens nothing. Keys are sent as macOS sends them (panel-toggle-key.mjs): ⌘ held, a key
// down with no text. The page is the oracle scene (/gate/oracle-turn-1040).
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
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Keyboard shortcuts').catch(() => {}); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdSlash = async () => { await send('rawKeyDown', CMD, META); await send('rawKeyDown', SLASH, META); await send('keyUp', SLASH, META); await send('keyUp', CMD, 0); await wait(60); };
  const typed = async (k) => { await send('keyDown', { ...k, text: k.key, unmodifiedText: '/' }, k === QUESTION ? SHIFT : 0); await send('keyUp', k, k === QUESTION ? SHIFT : 0); await wait(60); };
  const emptyPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).prompt !== null, 15000, 'the oracle scene').catch(() => {});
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
  await focus('.prompt');
  await cmdSlash();
  const byKey = await settle((l) => l.open);
  check('Command+/ opens a modal dialog named Keyboard shortcuts with the focus in it, listing ⌘, and ⌘1', byKey.open && byKey.modal === 'true' && byKey.inDialog && byKey.keys.includes('⌘,') && byKey.keys.includes('⌘1'), byKey);
  await key('Escape');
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
}
