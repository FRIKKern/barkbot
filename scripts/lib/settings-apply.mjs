// Settings > General's Send with ⌘↵ and Check spelling while typing act on Prompt and are kept for
// the account (app/src/chat/settings.ts, the barkbot.settings pref). Before this both switches only
// flipped: Enter sent whatever they said, and a reload put them back.
// The live page (/) against the stand-in Barkpark: only there does the Composer send (stub.sent).
// The control first: with the switches as they start (off, on), plain Enter sends and Prompt is
// spell checked as the browser does by default (no spellcheck attribute).
const SID = '00000000-0000-4000-8000-0000000005e2';
const WORDS = 'hello settings';
const SEND = 'Send with ⌘↵';
const SPELL = 'Check spelling while typing';

export async function settingsApply({ check, precondition, ev, open, base, page, click, wait, until, stub, key, clearPrompt, host, session, freshStore }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const openSettings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
  };
  const switches = () => ev((labels) => Object.fromEntries(labels.map((l) => [l, document.querySelector(`.overlay [role=switch][aria-label="${l}"]`)?.getAttribute('aria-checked') ?? null])), [SEND, SPELL]);
  const prompt = () => ev(() => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    return b ? { text: b.innerText, chars: b.innerText.replace(/\n/g, '').trim().length, breaks: (b.innerText.trim().match(/\n/g) || []).length, spellcheck: b.getAttribute('spellcheck') } : null;
  });
  const words = async () => {
    await ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]').focus());
    await page.send('Input.insertText', { text: WORDS });
    await wait(200);
  };
  const load = async () => {
    stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  };
  const sentSince = (n) => stub.sent.slice(n).map((m) => m.content);

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  await load();
  const empty = await prompt();
  precondition('the live page has an empty Prompt box in main', !!empty && empty.chars === 0, { empty });

  // Control: the switches as they start; plain Enter sends once.
  await words();
  const c0 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > c0, 8000, 'the Enter send').catch(() => {}); await wait(300);
  const control = { sent: sentSince(c0), prompt: await prompt() };
  check('control: with Send with ⌘↵ off (as it starts), plain Enter sends the words once and clears the box, and Prompt carries no spellcheck="false"', JSON.stringify(control.sent) === JSON.stringify([WORDS]) && control.prompt?.chars === 0 && control.prompt?.spellcheck !== 'false', control);

  // Flip both in Settings > General; each is saved for the account.
  await openSettings();
  const before = await switches();
  precondition('Settings > General is open with Send with ⌘↵ off and Check spelling while typing on', before[SEND] === 'false' && before[SPELL] === 'true', before);
  await clickOn(`.overlay [role=switch][aria-label="${SEND}"]`);
  await clickOn(`.overlay [role=switch][aria-label="${SPELL}"]`);
  const flipped = await switches();
  await until(() => stub.prefs.get('barkbot.settings')?.sendWithCmdEnter === true && stub.prefs.get('barkbot.settings')?.spellCheck === false, 5000, 'the settings to be saved').catch(() => {});
  const saved = stub.prefs.get('barkbot.settings') ?? null;
  await clickOn('.overlay button[aria-label="Close dialog"]');

  // A reload reads them back: the switches stay as flipped and Prompt follows them.
  await load();
  await openSettings();
  const reloaded = await switches();
  await clickOn('.overlay button[aria-label="Close dialog"]');
  await clearPrompt();
  check('the two switches flipped in Settings > General are saved for the account (barkbot.settings) and a reload shows them as flipped: Send with ⌘↵ on, Check spelling while typing off', flipped[SEND] === 'true' && flipped[SPELL] === 'false' && saved?.sendWithCmdEnter === true && saved?.spellCheck === false && reloaded[SEND] === 'true' && reloaded[SPELL] === 'false', { before, flipped, saved, reloaded });
  const spell = await prompt();
  check('with Check spelling while typing off, Prompt is not spell checked (spellcheck="false") after a reload (control: it was not "false" above)', spell?.spellcheck === 'false', spell);

  // Send with ⌘↵ on: Enter adds a line and sends nothing; Command+Enter sends.
  await words();
  const e0 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > e0, 1500, 'a send').catch(() => {}); await wait(300);
  const enter = { sent: sentSince(e0), prompt: await prompt() };
  check('with Send with ⌘↵ on, plain Enter sends nothing, keeps the words and puts in a new line', enter.sent.length === 0 && enter.prompt?.chars === WORDS.replace(/\n/g, '').length && /\n/.test(enter.prompt?.text ?? ''), enter);
  const m0 = stub.sent.length;
  const meta = (type, k, code, vk) => page.send('Input.dispatchKeyEvent', { type, key: k, code, modifiers: 4, windowsVirtualKeyCode: vk });
  await meta('rawKeyDown', 'Meta', 'MetaLeft', 91);
  await meta('rawKeyDown', 'Enter', 'Enter', 13);
  await meta('keyUp', 'Enter', 'Enter', 13);
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', modifiers: 0, windowsVirtualKeyCode: 91 });
  await until(() => stub.sent.length > m0, 8000, 'the Command+Enter send').catch(() => {}); await wait(300);
  const cmd = { sent: sentSince(m0), prompt: await prompt() };
  check('with Send with ⌘↵ on, Command+Enter sends the words once and clears the box', cmd.sent.length === 1 && cmd.sent[0].trim() === WORDS && cmd.prompt?.chars === 0, cmd);

  await clearPrompt();
  stub.sessions = []; freshStore();
}
