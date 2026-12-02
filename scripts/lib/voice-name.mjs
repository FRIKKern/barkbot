// The Voice chat card's Voice button is named by its row and its value, "Voice Helix 1.0x", as the
// Language row's combobox is named by its label (parts.tsx VoicePick, aria-labelledby). Before this
// the button had no name of its own and was read from its text alone, "Helix 1.0x", without saying
// it sets the voice. The name is read through the Accessibility domain, the browser's own reading,
// not from an attribute. Control: the Language combobox reads "Language" the same way, so the read
// works; and a real click on the button still opens the Voice dialog (the data-picker trigger,
// overlays/index.tsx, never reads the label).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the click real CDP input.
const VOICE = 'button[data-picker="voice-picker"]';
const LANGUAGE = '[role=combobox][aria-label="Language"]';

export async function voiceName({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // The accessible name the browser gives the element `sel`, or null when there is none to read.
  const nameOf = async (sel) => {
    const r = await page.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)})` });
    const objectId = r.result?.objectId;
    if (!objectId) return null;
    const ax = await page.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false });
    await page.send('Runtime.releaseObject', { objectId }).catch(() => {});
    return ax.nodes?.[0]?.name?.value ?? null;
  };
  const look = () => ev((v) => ({
    row: document.querySelector(v)?.textContent.trim() ?? null,
    shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
  }), VOICE);

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  await page.send('Accessibility.enable').catch(() => {});
  const start = await look();
  precondition('the oracle scene shows the Voice row reading Helix 1.0x and no overlay open', start.row === 'Helix 1.0x' && start.shown === null, start);

  const names = { voice: await nameOf(VOICE), language: await nameOf(LANGUAGE) };
  check('the Voice row\'s button\'s accessible name is "Voice Helix 1.0x", its row and its value (control: the Language combobox reads "Language" the same way; before, the button read "Helix 1.0x")',
    names.voice === 'Voice Helix 1.0x' && names.language === 'Language', names);

  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).shown === 'voice-picker', 3000, 'the Voice dialog').catch(() => {});
  const pressed = await look();
  check('a press on the named Voice button still opens the Voice dialog (control: no overlay before)', !!at && pressed.shown === 'voice-picker', { at, pressed });
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait(150);
}
