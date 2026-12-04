// A press on the Voice dialog's Speed track moves the thumb under the pointer, and a drag, its
// pointer captured, follows it (VoiceDialog.tsx Slider): a press at the track's right end reads 2.0x
// and the Voice row says Helix 2.0x; a drag from there past the left end reads 0.5x, the row Helix
// 0.5x; once released, a move with no button held leaves it there.
// Control: a press on the Speed label beside the track leaves the speed at 1.0x.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the dialog opened from its
// row by a real click, the presses and moves real CDP mouse input.
const VOICE = 'button[data-picker="voice-picker"]';
const SLIDER = '.overlay input[type=range][aria-label=Speed]';

export async function speedTrack({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const look = () => ev(([v, s]) => ({
    shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    row: document.querySelector(v)?.textContent.trim() ?? null,
    speed: document.querySelector('.overlay .speed-value')?.textContent.trim() ?? null,
    valuetext: document.querySelector(s)?.getAttribute('aria-valuetext') ?? null,
  }), [VOICE, SLIDER]);
  const box = (sel) => ev((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; }, sel);
  const mouse = (type, x, y, held) => page.send('Input.dispatchMouseEvent', {
    type, x, y, button: held || type !== 'mouseMoved' ? 'left' : 'none', buttons: held ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1,
  });
  const press = async (x, y) => { await mouse('mouseMoved', x, y, false); await mouse('mousePressed', x, y, true); await mouse('mouseReleased', x, y, false); await wait(200); };

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await box(VOICE);
  if (at) await click(at.x + at.w / 2, at.y + at.h / 2);
  await until(async () => (await look()).shown === 'voice-picker', 3000, 'the Voice dialog').catch(() => {});
  const start = await look();
  const track = await box('.overlay .slider-track');
  const label = await box('.overlay .speed-label');
  precondition('the Voice dialog is open at 1.0x, the row reading Helix 1.0x, its Speed track and label laid out',
    start.shown === 'voice-picker' && start.speed === '1.0x' && start.row === 'Helix 1.0x' && !!track && track.w > 40 && !!label && label.w > 0, { start, track, label });
  if (!track || !label) return;
  const y = track.y + track.h / 2;

  await press(label.x + label.w / 2, label.y + label.h / 2);
  const ctl = await look();
  check('control: a press on the Speed label leaves the speed at 1.0x (the row Helix 1.0x)',
    ctl.speed === '1.0x' && ctl.row === 'Helix 1.0x' && ctl.shown === 'voice-picker', ctl);

  await press(track.x + track.w - 2, y);
  const high = await look();
  check("a press at the Speed track's right end reads 2.0x and the Voice row says Helix 2.0x; the dialog stays open",
    high.speed === '2.0x' && high.valuetext === '2.0x' && high.row === 'Helix 2.0x' && high.shown === 'voice-picker', high);

  const from = track.x + track.w - 2;
  await mouse('mouseMoved', from, y, false);
  await mouse('mousePressed', from, y, true);
  for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', from - (i / 8) * (track.w + 20), y, true); await wait(30); }
  const held = await look();
  await mouse('mouseReleased', track.x - 18, y, false);
  await wait(100);
  await mouse('mouseMoved', track.x + track.w - 2, y, false);
  await wait(200);
  const low = await look();
  check('a drag from the right end to past the left end reads 0.5x and the row says Helix 0.5x; after the release a move leaves it there',
    held.speed === '0.5x' && low.speed === '0.5x' && low.valuetext === '0.5x' && low.row === 'Helix 0.5x' && low.shown === 'voice-picker', { held, low });

  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
}
