// Command+/ opens Keyboard shortcuts (overlays/Shortcuts.tsx; overlays/index.tsx holds the key): a
// modal dialog listing the keys BarkBot answers, ⌘, and ⌘1 among them, Send as Settings' switch has it
// (the gate scene has no prefs: Enter sends). Escape or Close dialog closes it and the focus goes back
// to Prompt. Control: a / typed in Prompt goes into Prompt and opens nothing.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell with its Prompt.

const META = 4;
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const SLASH = { key: '/', code: 'Slash', windowsVirtualKeyCode: 191 };
const ESC = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };

export async function shortcutSheet({ check, precondition, ev, open, base, until, wait, page }) {
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"]');
    const p = document.querySelector('.prompt');
    return {
      open: !!d,
      inDialog: !!d && d.contains(document.activeElement),
      onPrompt: !!p && !!document.activeElement?.closest('.prompt'),
      prompt: p ? p.innerText.trim() : null,
      rows: d ? [...d.querySelectorAll('.keys-row')].map((r) => ({ keys: [...r.querySelectorAll('kbd')].map((k) => k.textContent), what: r.querySelector('.keys-what')?.textContent ?? '' })) : [],
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Keyboard shortcuts').catch(() => {}); await wait(100); return look(); };
  const focusPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p?.focus(); return !!p && document.activeElement === p; });
  const clearPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdSlash = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', SLASH, META); await send('keyUp', SLASH, META); await send('keyUp', CMD, 0); await wait(60); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).prompt !== null, 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition('the oracle scene is up with Prompt and no Keyboard shortcuts open', start.prompt !== null && !start.open, start);

  // Control: a / typed in Prompt goes into Prompt and opens nothing.
  await clearPrompt();
  const onPrompt = await focusPrompt();
  await send('keyDown', { ...SLASH, text: '/', unmodifiedText: '/' }, 0);
  await send('keyUp', SLASH, 0);
  await wait(300);
  const typed = await look();
  check('control: / typed in Prompt goes into Prompt and opens no Keyboard shortcuts', onPrompt && typed.prompt === '/' && !typed.open, typed);
  await clearPrompt();

  // Command+/ from Prompt: the sheet, the focus in it, ⌘, and ⌘1 listed, Enter as Send, no / in Prompt.
  await focusPrompt();
  await cmdSlash();
  const shown = await settle((l) => l.open);
  const has = (k) => shown.rows.some((r) => r.keys.includes(k));
  const sendRow = shown.rows.find((r) => r.what.startsWith('Send'));
  check('Command+/ opens a dialog named Keyboard shortcuts with the focus in it, rows for ⌘, and ⌘1, Send on Enter, and no / in Prompt',
    shown.open && shown.inDialog && has('⌘,') && has('⌘1') && JSON.stringify(sendRow?.keys) === '["↵"]' && shown.prompt === '', shown);

  // Escape closes it and the focus goes back to Prompt.
  await send('rawKeyDown', ESC, 0); await send('keyUp', ESC, 0);
  const shut = await settle((l) => !l.open);
  check('Escape closes Keyboard shortcuts and the focus goes back to Prompt', !shut.open && shut.onPrompt, shut);

  // Close dialog closes it too, focus back to Prompt.
  await focusPrompt();
  await cmdSlash();
  await settle((l) => l.open);
  await ev(() => document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"] button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.open);
  check('Close dialog closes Keyboard shortcuts and the focus goes back to Prompt', !closed.open && closed.onPrompt, closed);
}
