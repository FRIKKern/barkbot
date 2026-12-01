// Command+/ opens Keyboard shortcuts (overlays/Shortcuts.tsx; overlays/index.tsx holds the key): a
// modal dialog whose rows include ⌘, and ⌘1; Escape closes it and gives focus back to Prompt.
// Controls: / and ? typed in Prompt go into Prompt and open nothing; an input method's Command+/
// opens nothing.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, Prompt in the composer.

const META = 4;
const SHIFT = 8;
const SLASH = { key: '/', code: 'Slash', windowsVirtualKeyCode: 191 };
const QUESTION = { key: '?', code: 'Slash', windowsVirtualKeyCode: 191 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const PROMPT = '[role=textbox][aria-label="Prompt"]';

export async function shortcutSheet({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev((p) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"]');
    const f = document.activeElement;
    return {
      open: !!d,
      modal: d?.getAttribute('aria-modal') ?? null,
      keys: d ? [...d.querySelectorAll('kbd')].map((k) => k.textContent.trim()) : [],
      inDialog: !!d && d.contains(f),
      onPrompt: !!f && f.matches(p),
      prompt: document.querySelector(p)?.textContent ?? null,
      other: !!document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]') && !d,
    };
  }, PROMPT);
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Keyboard shortcuts').catch(() => {}); await wait(100); return look(); };
  const focusPrompt = () => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, PROMPT);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdSlash = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', SLASH, META); await send('keyUp', SLASH, META); await send('keyUp', CMD, 0); await wait(60); };
  const typeKey = async (k, text, modifiers) => { await send('keyDown', { ...k, text }, modifiers); await send('keyUp', k, modifiers); await wait(60); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await ev((s) => !!document.querySelector(s), PROMPT)), 15000, 'the oracle scene').catch(() => {});
  const onPrompt = await focusPrompt();
  const start = await look();
  precondition('the oracle scene is up with Prompt focused, empty, and nothing open', onPrompt && !start.open && !start.other && !start.prompt, start);

  // Controls: / and ? typed in Prompt go into it and open nothing.
  await typeKey(SLASH, '/', 0);
  await typeKey(QUESTION, '?', SHIFT);
  await wait(300);
  const typed = await look();
  check('control: / and ? typed in Prompt go into Prompt and open nothing', !typed.open && typed.onPrompt && typed.prompt === '/?', typed);
  await ev((s) => { const e = document.querySelector(s); if (e) { e.textContent = ''; e.dispatchEvent(new InputEvent('input', { bubbles: true })); } }, PROMPT);

  // An input method's Command+/ opens nothing (CDP cannot set isComposing; built in the page).
  await focusPrompt();
  await ev(() => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', metaKey: true, isComposing: true, bubbles: true, cancelable: true })));
  await wait(300);
  const composing = await look();
  check("an input method's Command+/ opens no Keyboard shortcuts", !composing.open, composing);

  // Command+/ opens the sheet, a modal with the focus in it, listing ⌘, and ⌘1.
  await focusPrompt();
  await cmdSlash();
  const shown = await settle((l) => l.open);
  check('Command+/ opens a modal dialog named Keyboard shortcuts with the focus in it', shown.open && shown.modal === 'true' && shown.inDialog, shown);
  check('Keyboard shortcuts lists ⌘, and ⌘1', shown.keys.includes('⌘,') && shown.keys.some((k) => k.startsWith('⌘1')), shown.keys);
  await key('Escape');
  const shut = await settle((l) => !l.open);
  check('Escape closes Keyboard shortcuts and gives focus back to Prompt', !shut.open && shut.onPrompt, shut);

  // Close dialog closes it too, focus back to Prompt.
  await focusPrompt();
  await cmdSlash();
  await settle((l) => l.open);
  await ev(() => document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"] button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.open);
  check('Close dialog closes Keyboard shortcuts and gives focus back to Prompt', !closed.open && closed.onPrompt, closed);
}
