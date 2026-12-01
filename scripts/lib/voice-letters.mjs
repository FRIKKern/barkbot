// Letters, Home and End on a voice in the Voice dialog move to and pick one (VoiceDialog.tsx), as
// the menus' and Language list's letters already do: letters typed within 500 ms make one prefix
// ("li" from Helix is Liora), Home picks the first voice and End the last, each focused, in view
// and picked as a click picks (the row reads it, the dialog stays open). Before this only the
// arrows moved, one or two voices at a time through 28. Control: a letter typed with the focus on
// the Speed slider picks nothing. The page is the oracle scene (/gate/oracle-turn-1040).
const VOICE = 'button[data-picker="voice-picker"]';

export async function voiceLetters({ check, precondition, ev, open, base, click, key, page, wait, until, windowFocus }) {
  const letter = async (c) => {
    const k = { key: c, code: `Key${c.toUpperCase()}`, windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0) };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: c });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  };
  const look = () => ev((v) => {
    const radios = [...document.querySelectorAll('.overlay [role=radio]')];
    const name = (r) => r?.querySelector('.voice-name')?.textContent.trim() ?? null;
    const f = document.activeElement;
    const g = document.querySelector('.overlay .voice-grid')?.getBoundingClientRect();
    const r = f?.getAttribute('role') === 'radio' ? f.getBoundingClientRect() : null;
    return {
      shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      row: document.querySelector(v)?.textContent.trim() ?? null,
      checked: radios.filter((x) => x.getAttribute('aria-checked') === 'true').map(name),
      focus: f?.getAttribute('role') === 'radio' ? name(f) : f?.getAttribute('aria-label') ?? null,
      inView: !!(g && r && r.top >= g.top - 1 && r.bottom <= g.bottom + 1),
      speed: document.querySelector('.overlay .speed-value')?.textContent.trim() ?? null,
    };
  }, VOICE);
  const picked = (s, n) => s.focus === n && JSON.stringify(s.checked) === JSON.stringify([n]) && s.row === `${n} 1.0x` && s.shown === 'voice-picker';

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).focus === 'Helix', 3000, 'the dialog open on Helix').catch(() => {});
  const start = await look();
  precondition('the Voice dialog is open with the focus on Helix, the row reading Helix 1.0x', start.shown === 'voice-picker' && start.focus === 'Helix' && start.row === 'Helix 1.0x', start);

  await letter('l'); await letter('i'); await wait(150);
  const li = await look();
  check('l then i typed on Helix picks and focuses Liora; the row reads Liora 1.0x and the dialog stays open', picked(li, 'Liora'), li);

  await wait(600);
  await key('End'); await wait(150);
  const end = await look();
  await key('Home'); await wait(150);
  const home = await look();
  check('End picks and focuses Zenith and Home picks and focuses Altair, each scrolled into view; the row reads each',
    picked(end, 'Zenith') && end.inView && picked(home, 'Altair') && home.inView, { end, home });

  await ev(() => document.querySelector('.overlay input[aria-label="Speed"]')?.focus());
  await wait(600);
  await letter('z'); await wait(150);
  const slid = await look();
  check('control: z typed on the Speed slider picks nothing; Altair stays picked and the speed 1.0x', slid.focus === 'Speed' && JSON.stringify(slid.checked) === '["Altair"]' && slid.row === 'Altair 1.0x' && slid.speed === '1.0x', slid);
  await key('Escape');
}
