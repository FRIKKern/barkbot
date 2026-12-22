// The keyboard's ring on what opens over the window (keyboard-ring.mjs says what a whole ring is), each place showing its
// kinds of control once: the bot's own page (also at 390 px), Connect apps, Settings, the waiting pictures, Get mobile and
// the picture viewer. Every picture there, and the page's band, is in the ring's own blue.
import { BLUE, clean, wrong } from './keyboard-ring.mjs';

export const ringSurfaces = (tools) => clean(tools, drive);

async function drive({ check, ev, open, base, click, until, windowFocus, page, press, tab, settled, stop, walk, media, centre, scene, blue }) {
  await media(false);
  // The bot's own page, behind the panel's gear: Share and X stand on a band in the bot's colour, here the ring's blue.
  for (const w of [1040, 390]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: 760, deviceScaleFactor: 0, mobile: false });
    try {
      // On a phone the panel is a sheet the name pill opens, so scene()'s wait for its Voice row would not end.
      if (w > 600) await scene(); else { await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true); await click(...(await centre('.bot-pill'))); }
      await settled();
      const gear = 'aside.details button[aria-label="Bot settings"]';
      await until(async () => !!(await centre(gear)), 10000, 'the gear in the panel').catch(() => {});
      const at = await centre(gear);
      if (at) await click(...at);
      await until(() => ev(() => !!document.querySelector('.bot-page')), 5000, "the bot's page").catch(() => {});
      await ev((c) => document.querySelector('.bot-page')?.style.setProperty('--bot', c), BLUE);
      const all = await walk(), has = ['bot-page-share', 'bot-page-close', 'tab', 'bot-page-apps'];
      check(`the bot's page at ${w}, its band in the ring's blue: every control Tab reaches draws one whole ring, clear of the band`, has.every((c) => all.some((s) => s.cls === c)) && !wrong(all, BLUE).length, { stops: all.map((s) => s.name), wrong: wrong(all, BLUE) });
    } finally { await page.send('Emulation.clearDeviceMetricsOverride', {}); }
  }
  // As many stops as show each kind of control once; `from`: the stop before the first.
  for (const [name, id, has, most, from] of [['Connect apps', 'oracle-connect-apps', 'ca-connect', 12], ['Settings', 'oracle-settings', 'set-tab', 20], ['the waiting pictures', 'oracle-pictures-waiting', 'attach-pic-remove', 6, '.transcript'], ['Get mobile', 'oracle-get-mobile', 'mobile-pill', 6], ['the picture viewer', 'oracle-picture-viewer', 'viewer-thumb', 20]]) {
    await open(`${base}/gate/${id}`); await windowFocus(true); await blue(); await settled();
    if (from) await ev((q) => document.querySelector(q)?.focus(), from);
    const all = await walk(most), reached = all.some((s) => s.cls.split(' ').includes(has));
    check(`${name}, its pictures in the ring's blue: every control Tab reaches draws one whole ring, clear of them`, reached && !wrong(all, BLUE).length, { stops: all.length, reached: reached || [...new Set(all.map((s) => s.cls))], wrong: wrong(all, BLUE) });
  }
  // The picture itself is a control when it is larger than its stage (Viewer.tsx zoomable); the scene's is small, so it is
  // made one here, as large as its stage lets it be.
  const full = await ev(() => {
    const i = document.querySelector('.viewer-stage img'); if (!i) return false;
    i.setAttribute('role', 'button'); i.tabIndex = 0; i.style.width = '100%'; i.style.height = '100%'; return true;
  });
  const fitted = await (async () => { await ev(() => document.activeElement?.blur()); for (let i = 0; i < 30; i++) { await tab(); await settled(); const s = await stop(); if (s?.tag === 'IMG') return s; } return null; })();
  check('the picture viewer: a blue picture that fills the stage has its ring whole, clear of the picture', full && !!fitted && !wrong([fitted], BLUE).length, fitted);
  await ev(() => { const i = document.querySelector('.viewer-stage img'); i.removeAttribute('role'); i.removeAttribute('tabindex'); i.style.width = ''; i.style.height = ''; });
  // Still in the viewer: + makes the picture larger than its stage, which then scrolls and is in Tab's way itself.
  for (let i = 0; i < 6; i++) await press('+', 187);
  await settled();
  const zoomed = (await walk()).filter((s) => /viewer-stage/.test(s.on));
  const place = () => ev(() => { const i = document.querySelector('.viewer-stage img').getBoundingClientRect(), s = document.querySelector('.viewer-stage'); return [i.x, i.y, i.width, i.height, s.scrollWidth, s.scrollHeight].map((v) => Math.round(v * 10) / 10); });
  const focused = await (async () => { for (let i = 0; i < 20; i++) { if (await ev(() => !!document.activeElement?.closest('.viewer-stage'))) return place(); await tab(); } return null; })();
  await ev(() => document.activeElement?.blur()); await settled();
  const rest = await place();
  check('the picture viewer, zoomed in: the ring lies on a layer over the picture, whole and clear of it, and moves nothing', zoomed.length === 1 && !wrong(zoomed, BLUE).length && !!focused && JSON.stringify(focused) === JSON.stringify(rest), { zoomed, focused, rest });
}
