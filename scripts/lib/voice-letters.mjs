// Letters, Home and End in the Voice dialog move to and pick a voice (VoiceDialog.tsx), as the menus
// and the Language list already answer letters. Letters typed within 500 ms make one prefix: from
// Helix, l picks Leo and li Liora; a lone l later the next L voice (Lumen). End picks Zenith and Home
// Altair, each focused, the row taking the pick as a click does. Before this the 28 voices answered
// only the arrows. Control: a letter typed on the Speed slider picks nothing.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the dialog opened from its row.
const VOICE = 'button[data-picker="voice-picker"]';
const LETTERS = { l: { code: 'KeyL', windowsVirtualKeyCode: 76 }, i: { code: 'KeyI', windowsVirtualKeyCode: 73 } };

export async function voiceLetters({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, page }) {
  const letter = async (c) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: c, ...LETTERS[c], text: c });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: c, ...LETTERS[c] });
  };
  const look = () => ev((v) => {
    const radios = [...document.querySelectorAll('.overlay [role=radio]')];
    const name = (r) => r?.querySelector('.voice-name')?.textContent.trim() ?? null;
    const f = document.activeElement;
    const g = document.querySelector('.overlay [role=radiogroup]')?.getBoundingClientRect();
    const r = f?.getAttribute('role') === 'radio' ? f.getBoundingClientRect() : null;
    return {
      shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      row: document.querySelector(v)?.textContent.trim() ?? null,
      checked: radios.filter((x) => x.getAttribute('aria-checked') === 'true').map(name),
      speed: document.querySelector('.overlay .speed-value')?.textContent.trim() ?? null,
      focus: f?.getAttribute('role') === 'radio' ? name(f) : f?.getAttribute('aria-label') ?? null,
      inView: !!(g && r && r.top >= g.top - 1 && r.bottom <= g.bottom + 1),
    };
  }, VOICE);
  const on = (s, v) => s.focus === v && JSON.stringify(s.checked) === JSON.stringify([v]) && s.row === v && s.speed === '1.0x' && s.shown === 'voice-picker' && s.inView;

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).focus === 'Helix', 3000, 'the dialog open on Helix').catch(() => {});
  const start = await look();
  precondition('the Voice dialog is open with the focus on Helix, the row reading Helix', start.shown === 'voice-picker' && start.focus === 'Helix' && start.row === 'Helix' && start.speed === '1.0x', start);

  await letter('l'); await wait(30);
  const l = await look();
  await letter('i'); await wait(150);
  const li = await look();
  check('with the focus on Helix, l picks and focuses Leo and li typed together Liora; the row reads each at once and the dialog stays open', on(l, 'Leo') && on(li, 'Liora'), { l, li });

  await wait(600);
  await letter('l'); await wait(150);
  const again = await look();
  check('a lone l later, from Liora, picks the next L voice, Lumen', on(again, 'Lumen'), again);

  await key('End'); await wait(150);
  const end = await look();
  await key('Home'); await wait(150);
  const home = await look();
  check('End picks and focuses Zenith and Home Altair, each scrolled into view; the row reads each', on(end, 'Zenith') && on(home, 'Altair'), { end, home });

  await ev(() => document.querySelector('.overlay input[aria-label="Speed"]')?.focus());
  await wait(600);
  await letter('l'); await wait(150);
  const slid = await look();
  check('control: l typed on the Speed slider picks nothing; Altair stays picked', slid.focus === 'Speed' && JSON.stringify(slid.checked) === '["Altair"]' && slid.row === 'Altair' && slid.speed === '1.0x', slid);
  await key('Escape');
}
