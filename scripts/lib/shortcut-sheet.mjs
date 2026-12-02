// Command+/ opens a Keyboard shortcuts sheet (overlays/Shortcuts.tsx; the key is in overlays/index.tsx)
// listing the keys BarkBot answers, as a modal: the rest of the window inert, the focus in the sheet.
// Escape or Close dialog closes it and gives the focus back to what had it. Shift+/ (a ?) opens it too
// when the focus is off a text field. Controls: / and ? typed in Prompt go into Prompt and open
// nothing; Command+/ with Settings open opens nothing. ⌘ and / are sent as macOS sends them: a key
// down with no text, ⌘ held. The page is the oracle scene (/gate/oracle-turn-1040): no saved prefs,
// so Send with ⌘↵ is off and the sheet's send key is ↵.

const SLASH = { key: '/', code: 'Slash', windowsVirtualKeyCode: 191 };
const QUESTION = { key: '?', code: 'Slash', windowsVirtualKeyCode: 191 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function shortcutSheet({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev(() => {
    const d = [...document.querySelectorAll('.overlay [role=dialog]')].find((x) => x.getAttribute('aria-labelledby') && document.getElementById(x.getAttribute('aria-labelledby'))?.textContent.trim() === 'Keyboard shortcuts');
    const f = document.activeElement;
    const rows = d ? [...d.querySelectorAll('.keys-row')].map((r) => [r.querySelector('kbd')?.textContent.trim() ?? '', r.querySelector('dd')?.textContent.trim() ?? '']) : [];
    return {
      open: !!d,
      rows,
      groups: d ? [...d.querySelectorAll('h3')].map((h) => h.textContent.trim()) : [],
      inDialog: !!d && d.contains(f),
      promptInert: !!document.querySelector('.prompt')?.closest('[inert]'),
      settings: !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'),
      onPrompt: f === document.querySelector('.prompt'),
      onLog: f === document.querySelector('[role=log][aria-label="Conversation transcript"]'),
      prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Keyboard shortcuts').catch(() => {}); await wait(100); return look(); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const clearPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmd = async (k) => { await send('rawKeyDown', CMD, 4); await send('rawKeyDown', k, 4); await send('keyUp', k, 4); await send('keyUp', CMD, 0); await wait(60); };
  const typeSlash = async () => { await send('keyDown', { ...SLASH, text: '/', unmodifiedText: '/' }, 0); await send('keyUp', SLASH, 0); await wait(60); };
  const typeQuestion = async () => { await send('keyDown', { ...QUESTION, text: '?', unmodifiedText: '/' }, 8); await send('keyUp', QUESTION, 8); await wait(60); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).prompt !== null, 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition('the oracle scene is up with Prompt and no Keyboard shortcuts open', start.prompt !== null && !start.open, start);

  // Controls: / and ? in Prompt are typed there and open nothing.
  await clearPrompt();
  const typedIn = await focus('.prompt');
  await typeSlash();
  await wait(300);
  const slash = await look();
  check('control: / typed in Prompt goes into Prompt and opens nothing', typedIn && slash.prompt === '/' && !slash.open, slash);
  await typeQuestion();
  await wait(300);
  const question = await look();
  check('control: Shift+/ typed in Prompt puts ? in Prompt and opens nothing', question.prompt === '/?' && !question.open, question);
  await clearPrompt();

  // Command+/ from Prompt: the sheet, modal, the focus in it, its rows the app's keys.
  await focus('.prompt');
  await cmd(SLASH);
  const shown = await settle((l) => l.open);
  const keys = shown.rows.map(([k]) => k);
  check('Command+/ opens a dialog named Keyboard shortcuts with the focus in it and the rest of the window inert', shown.open && shown.inDialog && shown.promptInert && shown.prompt === '', shown);
  check('its rows include ⌘, (Settings) and ⌘1 (a bot), grouped Anywhere, In Prompt, In lists and dialogs',
    shown.rows.some(([k, w]) => k === '⌘,' && w === 'Settings') && keys.some((k) => k.startsWith('⌘1')) && shown.groups.join('|') === 'Anywhere|In Prompt|In lists and dialogs', shown.rows);
  check('with Send with ⌘↵ off its send row is ↵ and says so', shown.rows.some(([k, w]) => k === '↵' && /^Send\b.*off/.test(w)), shown.rows);
  await key('Escape');
  const shut = await settle((l) => !l.open);
  check('Escape closes it and the focus goes back to Prompt', !shut.open && shut.onPrompt && !shut.promptInert, shut);

  // Shift+/ with the focus on the transcript opens it; Close dialog gives the focus back there.
  const onLog = await focus(LOG);
  await typeQuestion();
  const byQ = await settle((l) => l.open);
  check('Shift+/ with the focus on the transcript opens Keyboard shortcuts', onLog && byQ.open && byQ.inDialog, byQ);
  await ev(() => document.querySelector('.overlay .keys button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.open);
  check('Close dialog closes it and the focus goes back to the transcript', !closed.open && closed.onLog, closed);

  // Control: Command+/ with Settings open leaves Settings and opens no sheet.
  await focus(LOG);
  await cmd(COMMA);
  await settle((l) => l.settings);
  await cmd(SLASH);
  await wait(300);
  const over = await look();
  check('control: Command+/ with Settings open opens no Keyboard shortcuts and Settings stays', over.settings && !over.open, over);
  await key('Escape');
  await settle((l) => !l.settings);
}
