// The Voice dialog stays inside a short window (styles/voice.css): its foot, 4 above its row at 760 tall, stops
// 8 inside the window's bottom, and its voice grid takes what is left (322 at most), still scrolling.
// Before, the foot stayed at that place whatever the window, so under about 480 tall the lower voices lay
// below the window's edge. Read on the oracle scene (/gate/oracle-turn-1040), the dialog opened from
// its row. Control: at 1040 x 760 the grid is 322 tall, as measured, and the foot 4 above the row.
const VOICE = 'button[data-picker="voice-picker"]';

export async function voiceShort({ check, precondition, ev, open, base, wait, until, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev((row) => {
    const box = document.querySelector('.voice-picker')?.getBoundingClientRect();
    const grid = document.querySelector('.voice-grid');
    const g = grid?.getBoundingClientRect();
    return box && g ? { row: document.querySelector(row)?.getBoundingClientRect().top ?? null, top: box.top, bottom: box.bottom, grid: g.height, gridTop: g.top, gridBottom: g.bottom, scrolls: grid.scrollHeight > grid.clientHeight + 1, innerHeight } : null;
  }, VOICE);
  const openAt = async (width, height) => {
    await size(width, height);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
    await wait(200);
    await ev((s) => document.querySelector(s)?.click(), VOICE);
    await until(async () => !!(await look()), 3000, 'the Voice dialog').catch(() => {});
    await wait(200);
    return look();
  };

  try {
    const tall = await openAt(1040, 760);
    precondition('control: at 1040 x 760 the open Voice dialog\'s grid is 322 tall and its foot 4 above its row', !!tall && tall.row !== null && Math.abs(tall.grid - 322) <= 0.5 && Math.abs(tall.bottom - (tall.row - 4)) <= 0.5, tall);

    const short = await openAt(1040, 420);
    // Scroll the grid to its end: Zenith, the last voice, must then lie inside the grid and the window.
    const zenith = await ev(() => {
      const grid = document.querySelector('.voice-grid');
      if (!grid) return null;
      grid.scrollTop = grid.scrollHeight;
      const g = grid.getBoundingClientRect();
      const card = [...grid.querySelectorAll('[role=radio]')].find((r) => r.querySelector('.voice-name')?.textContent.trim() === 'Zenith');
      const r = card?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom, gridTop: g.top, gridBottom: g.bottom, innerHeight } : null;
    });
    check('at a 1040 x 420 window the open Voice dialog\'s box ends inside the window and its grid scrolls to Zenith',
      !!short && short.top >= -0.5 && short.bottom <= short.innerHeight + 0.5 && short.scrolls && short.grid > 0 && short.grid <= 322.5
        && !!zenith && zenith.top >= zenith.gridTop - 0.5 && zenith.bottom <= zenith.gridBottom + 0.5 && zenith.bottom <= zenith.innerHeight + 0.5,
      { short, zenith });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
