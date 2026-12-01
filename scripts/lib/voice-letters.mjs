// Letters, Home and End pick voices in the Voice dialog (VoiceDialog.tsx), as the menus and the
// Language list answer them: letters typed within 500 ms make one prefix, Home goes to the first
// voice and End to the last, each picking as a click does. Before this they did nothing there.
// Control: a letter typed with the focus on the Speed slider picks nothing.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the dialog opened from its row.
const VOICE = 'button[data-picker="voice-picker"]';

export async function voiceLetters({ check, precondition, page, ev, open, base, click, key, wait, until, windowFocus }) {
  const letter = async (c) => {
    const k = { key: c, code: `Key${c.toUpperCase()}`, windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0) };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: c });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  };
  const look = () => ev((v) => {
    const radios = [...document.querySelectorAll('.overlay [role=radio]')];
    const name = (r) => r?.querySelector('.voice-name')?.textContent.trim() ?? null;
    const f = document.activeElement;
    return {
      shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      row: document.querySelector(v)?.textContent.trim() ?? null,
      checked: radios.filter((r) => r.getAttribute('aria-checked') === 'true').map(name),
      focus: f?.getAttribute('role') === 'radio' ? name(f) : f?.getAttribute('aria-label') ?? null,
    };
  }, VOICE);
  const is = (s, voice) => s.focus === voice && JSON.stringify(s.checked) === JSON.stringify([voice]) && s.row === `${voice} 1.0x` && s.shown === 'voice-picker';

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).focus === 'Helix', 3000, 'the dialog open on Helix').catch(() => {});
  const start = await look();
  precondition('the Voice dialog is open with the focus on Helix, the row reading Helix 1.0x', is(start, 'Helix'), start);

  await letter('l'); await wait(50);
  const l = await look();
  await letter('i'); await wait(150);
  const li = await look();
  check('with the focus on Helix, l picks and focuses Leo and i within half a second Liora; the row reads Liora 1.0x and the dialog stays open',
    is(l, 'Leo') && is(li, 'Liora'), { l, li });

  await wait(600);
  await letter('l'); await wait(150);
  const again = await look();
  check('l again after a pause picks the next L voice, Lumen', is(again, 'Lumen'), again);

  await key('End'); await wait(150);
  const end = await look();
  await key('Home'); await wait(150);
  const home = await look();
  check('End picks and focuses Zenith and Home Altair; the row reads each', is(end, 'Zenith') && is(home, 'Altair'), { end, home });

  await ev(() => document.querySelector('.overlay input[aria-label="Speed"]')?.focus());
  await wait(600);
  await letter('z'); await wait(150);
  const slid = await look();
  check('control: a letter typed with the focus on the Speed slider picks nothing', slid.focus === 'Speed' && JSON.stringify(slid.checked) === '["Altair"]' && slid.row === 'Altair 1.0x', slid);
  await key('Escape');
}
