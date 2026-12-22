// A double-click on the Voice dialog's Speed slider (track or thumb), or 0 with the slider focused,
// puts the speed back to 1.0x (VoiceDialog.tsx Slider): the value reads 1.0x, as any speed change,
// and the Voice row keeps the voice's name (1.11.1, decision 0014: the speed is in the window alone). Before this, normal speed meant stepping or dragging to exactly 1.0x by eye.
// Control: a single click on the thumb leaves the speed as it was (a press moves the thumb under the
// pointer, and under the thumb's middle that is where it already is).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the dialog opened from its
// row by a real click, the clicks and keys real CDP input.
const VOICE = 'button[data-picker="voice-picker"]';
const SLIDER = '.overlay input[type=range][aria-label=Speed]';

export async function speedReset({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const press = async (k, code, vk, text = '') => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
    await wait(100);
  };
  const right = async (n) => { for (let i = 0; i < n; i++) await press('ArrowRight', 'ArrowRight', 39); };
  const look = () => ev(([v, s]) => ({
    shown: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    row: document.querySelector(v)?.textContent.trim() ?? null,
    speed: document.querySelector('.overlay .speed-value')?.textContent.trim() ?? null,
    valuetext: document.querySelector(s)?.getAttribute('aria-valuetext') ?? null,
    focus: document.activeElement?.getAttribute('aria-label') ?? null,
  }), [VOICE, SLIDER]);
  const thumb = () => ev(() => { const r = document.querySelector('.overlay .slider-thumb')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  const mouse = (type, x, y, clickCount) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount });
  const dblclick = async (x, y) => {
    await mouse('mouseMoved', x, y, 0);
    await mouse('mousePressed', x, y, 1); await mouse('mouseReleased', x, y, 1);
    await mouse('mousePressed', x, y, 2); await mouse('mouseReleased', x, y, 2);
    await wait(200);
  };
  const focusSlider = () => ev((s) => document.querySelector(s)?.focus(), SLIDER);

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, VOICE);
  if (at) await click(...at);
  await until(async () => (await look()).shown === 'voice-picker', 3000, 'the Voice dialog').catch(() => {});
  await focusSlider(); await right(5);
  const fast = await look();
  precondition('the Voice dialog is open and Speed stepped to 1.5x, the row reading Helix', fast.shown === 'voice-picker' && fast.speed === '1.5x' && fast.row === 'Helix', fast);

  const t = await thumb();
  if (t) await dblclick(...t);
  const dbl = await look();
  check('with the Speed at 1.5x, a double-click on the slider reads 1.0x and the Voice row says Helix; the dialog stays open',
    !!t && dbl.speed === '1.0x' && dbl.valuetext === '1.0x' && dbl.row === 'Helix' && dbl.shown === 'voice-picker', { t, dbl });

  await focusSlider(); await right(3);
  const mid = await look();
  await press('0', 'Digit0', 48, '0');
  const zero = await look();
  check('at 1.3x, 0 on the focused slider reads 1.0x and the Voice row says Helix; focus stays on Speed',
    mid.speed === '1.3x' && mid.row === 'Helix' && zero.speed === '1.0x' && zero.row === 'Helix' && zero.focus === 'Speed', { mid, zero });

  await focusSlider(); await right(5);
  const t2 = await thumb();
  if (t2) await click(...t2);
  await wait(200);
  const one = await look();
  check('control: a single click on the thumb leaves the speed as it was (1.5x, the row Helix)',
    !!t2 && one.speed === '1.5x' && one.row === 'Helix' && one.shown === 'voice-picker', { t2, one });
  await press('Escape', 'Escape', 27);
}
