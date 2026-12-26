// The Voice chat card's Voice button is named by its row and its value, "Voice Helix", as the
// Language combobox in its window is named by its label (parts.tsx VoicePick, aria-labelledby). Before this
// the button had no name of its own and was read from its text alone, "Helix", without saying
// it sets the voice. The name is read through the Accessibility domain, the browser's own reading,
// not from an attribute. Control: the Language combobox reads "Language" the same way, so the read
// works; and a real click on the button still opens the Voice dialog (the data-picker trigger,
// overlays/index.tsx, never reads the label).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the click real CDP input.
// The voice's name, and the panel's Close, also have the system's own small label (title), as 1.11.1 has: a screen reader hears each once.
const VOICE = 'button[data-picker="voice-picker"]';
const LANGUAGE = '.voice-dialog [role=combobox][aria-label="Language"]';

export async function voiceName({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // The accessible name the browser gives the element `sel`, or null when there is none to read. `whole`: all it says of it.
  const nameOf = async (sel, whole = false) => {
    const r = await page.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)})` });
    const objectId = r.result?.objectId;
    if (!objectId) return null;
    const ax = await page.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false });
    await page.send('Runtime.releaseObject', { objectId }).catch(() => {});
    const node = ax.nodes?.[0];
    return whole ? { ignored: node?.ignored ?? null, name: node?.name?.value ?? null, description: node?.description?.value ?? '' } : node?.name?.value ?? null;
  };
  const look = () => ev((v) => ({
    row: document.querySelector(v)?.textContent.trim() ?? null,
    shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
  }), VOICE);

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  await page.send('Accessibility.enable').catch(() => {});
  const start = await look();
  precondition('the oracle scene shows the Voice row reading Helix and no overlay open', start.row === 'Helix' && start.shown === null, start);

  const voice = await nameOf(VOICE);
  const CLOSE = 'aside.details button[aria-label="Close"]';
  const labels = await ev(([close, v]) => {
    // What the pointer rests on, in the middle and near the edges, and the label the system draws for it.
    const label = (sel, x, y) => { const r = document.querySelector(sel).getBoundingClientRect(); return document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)?.closest('[title]')?.title ?? null; };
    return { close: [label(close, 0.5, 0.5), label(close, 0.5, 0.1), label(close, 0.1, 0.5)], voice: label(`${v} .pick-line`, 0.5, 0.5) };
  }, [CLOSE, VOICE]);
  check('the pointer on Close, in its middle or near its edge, has the label "Close", and on the voice\'s name "Helix"', labels.close.every((l) => l === 'Close') && labels.voice === 'Helix', labels);
  const heard = { close: await nameOf(CLOSE, true), mark: await nameOf(`${CLOSE} .close-mark`, true), voice: await nameOf(VOICE, true) };
  check('and a screen reader hears each once: the buttons are named "Close" and "Voice Helix" with nothing said after, and what carries the label inside Close is not there for it',
    heard.close.name === 'Close' && heard.close.description === '' && heard.mark.ignored === true && heard.voice.name === 'Voice Helix' && heard.voice.description === '', heard);
  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).shown === 'voice-picker', 3000, 'the Voice dialog').catch(() => {});
  const pressed = await look();
  check('a press on the named Voice button still opens the Voice dialog (control: no overlay before)', !!at && pressed.shown === 'voice-picker', { at, pressed });
  // Language is in the window (1.11.1, decision 0014), so the control is read once it is open.
  const names = { voice, language: await nameOf(LANGUAGE) };
  check('the Voice row\'s button\'s accessible name is "Voice Helix", its row and its value (control: the Language combobox in the window reads "Language" the same way)',
    names.voice === 'Voice Helix' && names.language === 'Language', names);
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait(150);
}
