// The keyboard's ring in the Voice window (keyboard-ring.mjs says what a whole ring is): a card in the first row, at the
// edge the grid cuts, also in forced colours; the Speed slider's thumb, on a fill as blue as the ring; Play, also dimmed
// where the browser cannot speak; and every row of the Language list, inside its round corners.
import { BLUE, VOICE, clean, wrong } from './keyboard-ring.mjs';

// A browser that cannot speak: Voice's Play buttons are off (aria-disabled) and dimmed, still in Tab's way.
const NO_SPEECH = `Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true, writable: true })`;

export const ringVoice = (tools) => clean(tools, drive);

async function drive({ check, ev, click, until, page, press, tab, settled, stop, walk, media, centre, scene }) {
  // Home goes to the first row of voices, at the
  // grid's top; Tab goes on through the Play buttons, Shift+Tab back to the Speed slider over the grid.
  const openVoice = async () => {
    await scene();
    await ev((q) => document.querySelector(q)?.focus(), VOICE); // in a short window the row lies under the edge: the focus brings it in
    await click(...(await centre(VOICE)));
    await until(() => ev(() => !!document.activeElement?.matches('.voice-card')), 5000, 'Voice with its picked card focused').catch(() => {});
    await press('Home', 36); await settled();
  };
  await media(true); // a picked card's ring is 4 wide in forced colours
  await openVoice();
  const picked = await stop();
  await media(false);
  check('in forced colours the picked voice card in the first row keeps its ring whole', picked?.cls === 'voice-card' && picked.ring.startsWith('solid 4px') && picked.cut === null, picked);
  await openVoice();
  const first = await stop(), top = await ev(() => document.querySelector('.voice-card') === document.activeElement && document.querySelector('.voice-grid').scrollTop === 0);
  check('Voice: the ring on a card in the first row is whole', top && first?.cls === 'voice-card' && !wrong([first], BLUE).length, { top, first });
  await tab(true); await settled();
  const speed = await stop();
  // The slider's fill is blue as well: the ring stands in a rim of the dialog's ground (rgb 31), 4 wide with the ring 1-3 out.
  check('Voice: the Speed slider\'s thumb carries the ring, whole, in a rim of the ground', speed?.on === 'slider-thumb' && !wrong([speed], BLUE).length && speed.offset === 1 && speed.shadow === 'rgb(31, 31, 31) 0px 0px 0px 4px', speed);
  await openVoice();
  const voice = await walk(6); // the 28 Play buttons are one control
  check('Voice: Play buttons draw it whole', voice.filter((s) => s.cls === 'play').length >= 5 && !wrong(voice, BLUE).length, { stops: voice.length, wrong: wrong(voice, BLUE) });
  // The Language list over the window: its corners are round, and its first and last rows lie in them. A straight cut is
  // stop()'s; here each point of the ring's outer corners must lie inside the round corner of the box that clips it.
  const inCurve = () => ev(() => {
    const e = document.activeElement, box = e?.closest('.picker-scroll');
    if (!box) return null;
    const r = e.getBoundingClientRect(), b = box.getBoundingClientRect(), ring = parseFloat(getComputedStyle(e).borderTopLeftRadius), clip = parseFloat(getComputedStyle(box).borderTopLeftRadius);
    let most = 0;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i <= 18; i++) {
      const a = (i * Math.PI) / 36, x = (sx < 0 ? r.left + ring : r.right - ring) + sx * ring * Math.cos(a), y = (sy < 0 ? r.top + ring : r.bottom - ring) + sy * ring * Math.sin(a);
      const cx = sx < 0 ? b.left + clip : b.right - clip, cy = sy < 0 ? b.top + clip : b.bottom - clip;
      if ((x - cx) * sx > 0 && (y - cy) * sy > 0) most = Math.max(most, Math.hypot(x - cx, y - cy) - clip);
    }
    return { row: e.textContent.trim(), ring, clip, cut: Math.round(most * 100) / 100 };
  });
  // Flush with the edge a row is 16 round's to cut; 6 in, its ring is whole. So on every row the focus can stop at: the
  // ends by End and Home, the edges by ten arrows each way, and an arrow after the list was scrolled half a row by hand.
  // In the usual window, then in a short one.
  const listed = async () => {
    const seen = [], at = async (how) => { await settled(); seen.push({ how, curve: await inCurve(), stop: await stop() }); };
    await ev(() => document.querySelector('.voice-dialog [role=combobox]')?.focus());
    await press('ArrowDown', 40); await at('opened');
    if (!seen[0].curve) return seen; // no list: a red, with what had the focus instead
    await press('End', 35); await at('End');
    for (let i = 1; i <= 10; i++) { await press('ArrowUp', 38); await at(`up ${i}`); }
    await ev(() => { document.querySelector('.picker-scroll').scrollTop -= 17; });
    await press('ArrowUp', 38); await at('up, after half a row by hand');
    await press('Home', 36); await at('Home');
    for (let i = 1; i <= 10; i++) { await press('ArrowDown', 40); await at(`down ${i}`); }
    await ev(() => { document.querySelector('.picker-scroll').scrollTop += 17; });
    await press('ArrowDown', 40); await at('down, after half a row by hand');
    return seen;
  };
  const cutRows = (seen) => seen.filter((x) => !(x.curve?.clip > 0 && x.curve.cut <= 0.25) || !x.stop || wrong([x.stop], BLUE).length);
  const rowOf = (seen, how) => seen.find((x) => x.how === how)?.curve?.row;
  await openVoice();
  const rows = await listed();
  check('Voice: in the Language list every row the focus stops at draws the ring whole, inside the list\'s round corners: End, Home, ten arrows each way, and an arrow after a scroll by hand', rows.length === 25 && rowOf(rows, 'End') === 'Vietnamese' && rowOf(rows, 'Home') === 'Auto-detect' && !cutRows(rows).length, { rows: rows.length, cut: cutRows(rows) });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 420, deviceScaleFactor: 0, mobile: false });
    await openVoice();
    const short = await listed();
    check('Voice: and so in a window 420 high', short.length === 25 && rowOf(short, 'End') === 'Vietnamese' && !cutRows(short).length, { rows: short.length, cut: cutRows(short) });
  } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_SPEECH });
  try {
    await openVoice(); await tab(); await settled();
    const muted = await stop(), off = await ev(() => document.activeElement?.getAttribute('aria-disabled') === 'true');
    check('Voice where the browser cannot speak: a dimmed Play button does not dim its ring', off && muted?.cls === 'play' && !wrong([muted], BLUE).length, { off, muted });
  } finally { await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); }
}
