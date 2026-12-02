// With reduced motion asked for, the details panel opens and closes at once (details.css's reduce
// block): its computed transition-duration is 0s and a press on the bot's name pill closes it by
// the first frame after the press. Control: without the emulation the duration is the trace's 0.3s
// and the first frame still shows the panel near 320 (panel-curve.mjs holds the curve itself).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, panel open, 1040x760.
// The control emulates no-preference: an empty value only drops the emulation, and the hosted macOS
// runner itself reports reduce (run 46767472137: reduce true, 0s, on the control).
const PILL = 'button[aria-label="View conversation details"]';

export async function panelStill({ check, precondition, ev, open, base, until, page }) {
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const emulate = (reduce) => motion(reduce ? 'reduce' : 'no-preference');
  // Press the pill (a real click() through React), then read the panel's width on the next frame.
  // The document's bubbling listener runs after React's root handler has flushed the new state.
  const press = () => ev((sel) => new Promise((done) => {
    const el = document.querySelector('aside.details');
    const duration = getComputedStyle(el).transitionDuration;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.addEventListener('click', () => requestAnimationFrame(() => done({
      reduce, duration, panel: document.querySelector('.app').dataset.panel,
      width: Math.round(el.getBoundingClientRect().width * 10) / 10, visibility: getComputedStyle(el).visibility,
    })), { once: true });
    const pill = document.querySelector(sel);
    if (!pill) done({ reduce, duration, pill: false }); else pill.click();
  }), PILL);
  const run = async (reduce) => {
    await emulate(reduce);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await ev(() => document.querySelector('.app')?.dataset.panel === 'open' && Math.abs(document.querySelector('aside.details').getBoundingClientRect().width - 320) <= 0.5)), 15000, 'the oracle scene').catch(() => {});
    const start = await ev(() => ({ panel: document.querySelector('.app')?.dataset.panel, width: document.querySelector('aside.details')?.getBoundingClientRect().width }));
    precondition('the oracle scene is up with the details panel open at 320', start.panel === 'open' && Math.abs(start.width - 320) <= 0.5, start);
    return press();
  };

  try {
    const still = await run(true);
    check('with prefers-reduced-motion emulated, the details panel has no width transition (0s) and a press on the pill closes it by the next frame: width 0, hidden',
      still.reduce && still.duration === '0s' && still.panel === 'closed' && still.width === 0 && still.visibility === 'hidden', still);
    const moving = await run(false);
    check('control: without reduced motion the panel keeps its 0.3s transition, and on the first frame after the press it is still near 320',
      !moving.reduce && moving.duration.split(', ').includes('0.3s') && moving.panel === 'closed' && moving.width > 160, moving);
  } finally {
    await motion('').catch(() => {});
  }
}
