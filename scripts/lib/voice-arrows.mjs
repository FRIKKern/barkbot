// Arrow keys walk the Voice dialog's voices and pick one, as a radio group's do (VoiceDialog.tsx):
// Right and Left the next and previous voice, Down and Up a row (two to a row). A pick by key is a
// pick by click: the Voice row reads it at once and the dialog stays open. Only the checked voice is
// a Tab stop. Before this the 28 cards were 28 Tab stops and arrows did nothing.
// Control: arrows on the Speed slider change the speed, not the voice.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the dialog opened from its row.
const VOICE = 'button[data-picker="voice-picker"]';

export async function voiceArrows({ check, precondition, ev, open, base, click, key, wait, until, windowFocus }) {
  const look = () => ev((v) => {
    const radios = [...document.querySelectorAll('.overlay [role=radio]')];
    const name = (r) => r?.querySelector('.voice-name')?.textContent.trim() ?? null;
    const f = document.activeElement;
    return {
      shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      row: document.querySelector(v)?.textContent.trim() ?? null,
      checked: radios.filter((r) => r.getAttribute('aria-checked') === 'true').map(name),
      focus: f?.getAttribute('role') === 'radio' ? name(f) : f?.getAttribute('aria-label') ?? null,
      stops: radios.filter((r) => r.tabIndex === 0).map(name),
      speed: document.querySelector('.overlay .speed-value')?.textContent.trim() ?? null,
    };
  }, VOICE);

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).focus === 'Helix', 3000, 'the dialog open on Helix').catch(() => {});
  const start = await look();
  precondition('the Voice dialog is open with the focus on Helix, the row reading Helix', start.shown === 'voice-picker' && start.focus === 'Helix' && start.row === 'Helix', start);
  check('only the checked voice (Helix) is a Tab stop', JSON.stringify(start.stops) === '["Helix"]', start);

  await key('ArrowRight'); await wait(150);
  const right = await look();
  await key('ArrowDown'); await wait(150);
  const down = await look();
  check('Right on Helix picks and focuses Iris and Down from Iris picks and focuses Leo; the row reads each at once and the dialog stays open, Leo the only Tab stop',
    right.focus === 'Iris' && JSON.stringify(right.checked) === '["Iris"]' && right.row === 'Iris' && right.speed === '1.0x' && right.shown === 'voice-picker' &&
    down.focus === 'Leo' && JSON.stringify(down.checked) === '["Leo"]' && down.row === 'Leo' && down.speed === '1.0x' && down.shown === 'voice-picker' && JSON.stringify(down.stops) === '["Leo"]', { right, down });

  await key('ArrowLeft'); await wait(150);
  const left = await look();
  check('Left from Leo picks and focuses Kepler, the voice before it; the row reads Kepler', left.focus === 'Kepler' && JSON.stringify(left.checked) === '["Kepler"]' && left.row === 'Kepler' && left.speed === '1.0x' && left.shown === 'voice-picker', left);

  await ev(() => document.querySelector('.overlay input[aria-label="Speed"]')?.focus());
  await key('ArrowRight'); await wait(150);
  const slid = await look();
  check('control: Right on the Speed slider changes the speed, not the voice', slid.focus === 'Speed' && slid.speed === '1.1x' && JSON.stringify(slid.checked) === '["Kepler"]' && slid.row === 'Kepler', slid);
  await key('Escape');
}
