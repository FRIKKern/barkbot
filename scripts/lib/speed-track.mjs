// A press on the Voice dialog's Speed track moves the thumb under the pointer, and a drag that began
// on it follows the pointer, captured, from 0.5x to 2.0x (VoiceDialog.tsx Slider): the value reads
// the new speed and the Voice row keeps the voice's name (1.11.1, decision 0014). speed-reset.mjs only double-clicks the thumb and picker-pick.mjs steps
// with ArrowRight, so nothing held the pointer path before this.
// Control: a press on the Speed label, left of the track, leaves 1.0x (were the track to hear it, the
// press would read 0.5x).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the dialog opened from its
// row by a real click, the presses and the drag real CDP mouse input.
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
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await box(VOICE);
  if (at) await click(at.x + at.w / 2, at.y + at.h / 2);
  await until(async () => (await look()).shown === 'voice-picker', 3000, 'the Voice dialog').catch(() => {});
  const start = await look();
  const track = await box('.overlay .slider-track');
  const label = await box('.overlay .speed-label');
  precondition('the Voice dialog is open at 1.0x, the row reading Helix, its Speed track and label on screen',
    start.shown === 'voice-picker' && start.speed === '1.0x' && start.row === 'Helix' && !!track && track.w > 40 && !!label && label.x + label.w <= track.x, { start, track, label });

  // Control first, while the speed is 1.0x: a press on the label is not a press on the track.
  if (label) await click(label.x + label.w / 2, label.y + label.h / 2);
  await wait(200);
  const still = await look();
  check('control: a press on the Speed label leaves 1.0x and the row Helix; the dialog stays open',
    still.speed === '1.0x' && still.row === 'Helix' && still.shown === 'voice-picker', still);

  const y = track ? track.y + track.h / 2 : 0;
  if (track) await click(track.x + track.w - 2, y);
  await wait(200);
  const end = await look();
  check("a press at the Speed track's right end reads 2.0x and the Voice row says Helix",
    !!track && end.speed === '2.0x' && end.valuetext === '2.0x' && end.row === 'Helix' && end.shown === 'voice-picker', end);

  // A drag from the thumb (now at the right end) to the track's left end, in steps, the button held.
  const thumb = await box('.overlay .slider-thumb');
  let mid = null;
  if (track && thumb) {
    const from = thumb.x + thumb.w / 2, to = track.x + 2;
    await mouse('mouseMoved', from, y, 0);
    await mouse('mousePressed', from, y, 1);
    for (let i = 1; i <= 8; i++) {
      await mouse('mouseMoved', from + (to - from) * i / 8, y + (i === 8 ? 30 : 0), 1);
      await wait(40);
      if (i === 4) mid = await look();
    }
    await mouse('mouseReleased', to, y + 30, 0);
    await wait(200);
  }
  const left = await look();
  check("a drag from the thumb to the Speed track's left end follows the pointer and reads 0.5x, the row Helix, even with the pointer off the track",
    !!track && !!thumb && !!mid && mid.speed !== '2.0x' && mid.speed !== '0.5x' && left.speed === '0.5x' && left.valuetext === '0.5x' && left.row === 'Helix' && left.shown === 'voice-picker', { thumb, mid, left });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
}
