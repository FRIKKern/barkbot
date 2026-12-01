// Keyboard shortcuts opens from Command+/ (overlays/index.tsx's keyed map; Shortcuts.tsx is the
// sheet) and from ? outside a text field. It is a dialog named Keyboard shortcuts whose rows name
// the app's keys (⌘, and ⌘1 among them); Escape or Close dialog closes it and focus goes back.
// Control: / typed in Prompt goes into Prompt and opens nothing; so does ? (Prompt is a text field).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the Composer's Prompt.

const META = 4;
const SLASH = { key: '/', code: 'Slash', windowsVirtualKeyCode: 191 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const PROMPT = 'main [role=textbox][aria-label="Prompt"]';
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function shortcutSheet({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev((p) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"]');
    const f = document.activeElement;
    return {
      open: !!d,
      keys: d ? [...d.querySelectorAll('kbd')].map((k) => k.textContent.trim()) : [],
      inDialog: !!d && d.contains(f),
      onPrompt: f === document.querySelector(p),
      prompt: document.querySelector(p)?.textContent ?? null,
      focus: f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.className}`.trim() : null,
    };
  }, PROMPT);
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Keyboard shortcuts').catch(() => {}); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdSlash = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', SLASH, META); await send('keyUp', SLASH, META); await send('keyUp', CMD, 0); await wait(60); };
  const typed = async (k, text, modifiers = 0) => { await send('keyDown', { ...k, text }, modifiers); await send('keyUp', k, modifiers); await wait(60); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev((p) => !!document.querySelector(p), PROMPT), 15000, 'the oracle scene').catch(() => {});
  const onPrompt = await focus(PROMPT);
  const start = await look();
  precondition('the oracle scene is up with Prompt focused and no Keyboard shortcuts open', onPrompt && !start.open, start);

  // Control: / and ? typed in Prompt go into Prompt and open nothing.
  await typed(SLASH, '/');
  await typed({ ...SLASH, key: '?' }, '?', 8);
  await wait(300);
  const plain = await look();
  check('control: / and ? typed in Prompt go into Prompt and open no Keyboard shortcuts', !plain.open && plain.onPrompt && /\/\?$/.test(plain.prompt ?? ''), plain);

  // Command+/ from Prompt: the sheet, focus in it, its rows naming ⌘, and ⌘1; Escape gives focus back.
  await cmdSlash();
  const byKey = await settle((l) => l.open);
  check('Command+/ opens a dialog named Keyboard shortcuts, the focus in it, whose rows include ⌘, and ⌘1', byKey.open && byKey.inDialog && byKey.keys.includes('⌘,') && byKey.keys.some((k) => k.startsWith('⌘1')), byKey);
  await key('Escape');
  const shut = await settle((l) => !l.open);
  check('Escape closes Keyboard shortcuts and gives focus back to Prompt', !shut.open && shut.onPrompt, shut);

  // ? outside a text field (the transcript) opens it too; Close dialog closes it, focus back there.
  const onLog = await focus(LOG);
  await typed({ ...SLASH, key: '?' }, '?', 8);
  const byQ = await settle((l) => l.open);
  check('? on the transcript opens Keyboard shortcuts', onLog && byQ.open && byQ.inDialog, byQ);
  await ev(() => document.querySelector('.overlay [role=dialog][aria-label="Keyboard shortcuts"] button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.open);
  check('Close dialog closes Keyboard shortcuts and gives focus back to the transcript', !closed.open && closed.focus === 'div Conversation transcript', closed);
}
