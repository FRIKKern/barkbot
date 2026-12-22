// Where the keyboard is, shown: what Tab reaches draws a solid 2 px ring in one blue (base.css --focus; Grok Bot
// 1.11.1's rgb(24, 132, 252), read pixel by pixel 22 December 2026), whole on all four sides, at 3:1 or more on the
// ground it lies on with the control's own dimming counted. 1 outside pills and round buttons, on the edge of a rail
// tile; the panel's edge is a blue line. In the window (Dark, Light, forced colours), Voice with its Speed slider and
// its muted Play buttons, Connect apps, Settings, the waiting pictures, the picture viewer and a picture zoomed in it;
// the text reader is ring-reader.mjs's. Control: a press with the mouse draws none.
// Tab is real (CDP input). The pages are gate scenes.

export const BLUE = 'rgb(24, 132, 252)';
const LIGHT_BLUE = 'rgb(10, 112, 232)'; // base.css, Light's --focus
const VOICE = '.pick-value[aria-haspopup="dialog"]';
// A browser that cannot speak: Voice's Play buttons are off (aria-disabled) and dimmed, still in Tab's way.
const NO_SPEECH = `Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true, writable: true })`;

// Tab, the end of every transition, and what the control the keyboard has reached draws.
export function keyboard({ ev, page, wait }) {
  const press = async (key, vk, modifiers = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: vk, modifiers }); await wait(40); };
  const tab = (back = false) => press('Tab', 9, back ? 8 : 0);
  // Past every transition (an icon's swap, the panel's width): a box read in one holds its scale. A loop is no transition.
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState !== 'finished'));
  });
  const stop = () => ev(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return null;
    const again = !!window.__stops?.has(e); window.__stops?.add(e); // round the window once
    // A slider's thumb carries its ring, a tile its picture's, and the stage a zoomed picture's.
    const t = e.matches('[type=range], .tile-open') ? e.parentElement : e.matches('img') ? (e.closest('.viewer-stage:is(.zoomed, .scaled)') ?? e) : e;
    const cs = getComputedStyle(t), r = t.getBoundingClientRect(), offset = parseFloat(cs.outlineOffset), out = offset + parseFloat(cs.outlineWidth);
    // The sides of the ring the window, or a box that cuts its content, cuts: { box, by: { side: px } }. A fixed
    // box is cut by nothing it stands in.
    const cutBy = (box, [left, top, right, bottom]) => {
      const by = Object.fromEntries(Object.entries({ left: left - (r.left - out), top: top - (r.top - out), right: r.right + out - right, bottom: r.bottom + out - bottom }).filter(([, v]) => v > 0.25).map(([k, v]) => [k, Math.round(v * 100) / 100]));
      return Object.keys(by).length ? { box, by } : null;
    };
    let cut = cutBy('window', [0, 0, innerWidth, innerHeight]);
    for (let p = t; !cut && p !== document.body && getComputedStyle(p).position !== 'fixed';) {
      p = p.parentElement;
      const ps = getComputedStyle(p);
      if (p === document.body || (ps.overflowX === 'visible' && ps.overflowY === 'visible')) continue;
      const b = p.getBoundingClientRect(), x = b.left + p.clientLeft, y = b.top + p.clientTop;
      cut = cutBy(p.className, [x, y, x + p.clientWidth, y + p.clientHeight]);
    }
    // A ring drawn inside, under something laid over the control (a tile's +3): positioned, with a ground, over an edge.
    const edges = [[r.left + 1, r.top + r.height / 2], [r.right - 1, r.top + r.height / 2], [r.left + r.width / 2, r.top + 1], [r.left + r.width / 2, r.bottom - 1]];
    const over = offset < 0 && !cut && [...(t.offsetParent ?? document.body).querySelectorAll('*')].find((x) => {
      const o = getComputedStyle(x), b = x.getBoundingClientRect();
      return o.position !== 'static' && !x.contains(t) && x !== t && !/^(rgba\(.*, 0\)|transparent)$/.test(o.backgroundColor) && x.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && edges.some(([a, c]) => a > b.left && a < b.right && c > b.top && c < b.bottom);
    });
    if (over) cut = { box: over.className, by: 'laid over it' };
    // What the ring lies on: the control itself when it is drawn inside, else what the control stands on.
    const nums = (v) => { const [a, b, c, d = 1] = (v.match(/[\d.]+/g) ?? []).map(Number); return [a, b, c, d]; };
    const layers = [];
    for (let p = offset < 0 ? t : t.parentElement; p; p = p.parentElement) {
      const c = nums(getComputedStyle(p).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    const ground = layers.reduceRight((under, [a, b, c, d]) => [a, b, c].map((v, i) => v * d + under[i] * (1 - d)), [255, 255, 255]);
    const lum = (v) => v.map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
    // The ring as drawn: dimmed with the control, and with whatever holds it.
    let shown = 1;
    for (let p = t; p; p = p.parentElement) shown *= +getComputedStyle(p).opacity;
    const drawn = nums(cs.outlineColor).slice(0, 3).map((v, i) => v * shown + ground[i] * (1 - shown));
    const [hi, lo] = [lum(drawn), lum(ground)].sort((a, b) => b - a);
    // Any other outline drawn at the same time: a second ring.
    const also = [...document.querySelectorAll('*')].filter((x) => { if (x === t) return false; const o = getComputedStyle(x); return o.outlineStyle !== 'none' && parseFloat(o.outlineWidth) > 0 && x.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).map((x) => `${x.tagName.toLowerCase()} ${x.className}`);
    return { again, also, name: (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 40), cls: e.className, field: e.matches('input:not([type=range]), textarea, [contenteditable]'), edge: e.matches('[role=separator]') ? getComputedStyle(e, '::after').backgroundColor : null,
      ring: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, offset, cut, on: t.className, shadow: cs.boxShadow, reads: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100 };
  });
  const walk = async (most = 60) => { const all = []; await ev(() => { window.__stops = new Set(); }); for (let i = 0; i < most; i++) { await tab(); await settled(); const s = await stop(); if (!s || s.again) break; all.push(s); } return all; };
  // What a key could reach in the window and the last walk did not: a walk cut short, or a control Tab passes by.
  const missed = () => ev(() => [...document.querySelectorAll('*')].filter((e) => e.tabIndex >= 0 && !e.disabled && !e.closest('[inert]') && e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length && !window.__stops.has(e)).map((e) => e.getAttribute('aria-label') || e.className || e.tagName));
  return { press, tab, settled, stop, walk, missed };
}
// The stops that do not draw one whole ring in that blue, at 3:1 or more, or draw a second one. Fields and a focused message have their own look.
export const wrong = (all, colour) => all.filter((s) => !s.field && !/(^| )turn( |$)/.test(s.cls) && (s.also.length > 0 || (s.edge !== null ? s.edge !== colour : s.ring !== `solid 2px ${colour}` || !!s.cut || s.reads < 3)));

// The page as the next rule expects it: no overlay, no focus, the pointer off the controls, no emulated media, and
// the two storages as they were.
export async function keyboardRing(tools) {
  const { ev, page, until } = tools;
  const stored = () => ev(() => [localStorage, sessionStorage].map((s) => Object.entries(s)));
  const before = await stored().catch(() => null); // no page yet: nothing to keep
  try { await drive(tools); } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(() => ev(() => !document.querySelector('.overlay')), 5000, 'the overlay to close').catch(() => {});
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    const left = await ev((was) => {
      document.activeElement?.blur?.();
      if ('__theme' in window) { if (window.__theme === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', window.__theme); }
      [localStorage, sessionStorage].forEach((s, i) => { const w = Object.fromEntries(was?.[i] ?? []); for (const k of Object.keys(s)) if (!(k in w)) s.removeItem(k); for (const [k, v] of Object.entries(w)) if (s.getItem(k) !== v) s.setItem(k, v); });
      return { theme: document.documentElement.getAttribute('data-theme') === (localStorage.getItem('barkbot.theme') ?? null), overlay: !!document.querySelector('.overlay'), focus: document.activeElement === document.body, stored: [localStorage, sessionStorage].map((s) => Object.keys(s).length) };
    }, before);
    tools.check('the page is left as it was found: no overlay, no focus, its own theme, nothing new kept in the browser', left.theme && !left.overlay && left.focus && left.stored.every((n, i) => n === (before?.[i].length ?? 0)), { left, before: before?.map((s) => s.map(([k]) => k)) });
  }
}

async function drive({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const { press, tab, settled, stop, walk, missed } = keyboard({ ev, page, wait });
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(200); await settled(); };
  const away = () => move(520, 380);
  // The motion with none asked to be reduced, as recorded: the hosted macOS runner reports reduce (panel-curve.mjs).
  const media = (forced) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: forced ? 'active' : 'none' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const centre = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const scene = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await centre('.share')) && !!(await centre(VOICE)), 15000, 'Share and the Voice value').catch(() => {});
    await ev(() => document.activeElement?.blur?.()); await away();
  };
  await media(false);
  await scene();
  const there = await Promise.all([VOICE, '.share', '.bot-pill', 'button[aria-label="New Bot"]'].map(centre));
  precondition('the oracle scene shows the Voice value, Share, the name pill and New Bot', there.every(Boolean), there);

  // The keyboard: Tab from the top through the whole window, and what each stop draws.
  const offsets = (all) => Object.fromEntries([['rail', '.rail-tile'], ['pill', 'bot-pill'], ['share', 'share'], ['close', 'close'], ['voice', 'round-send'], ['newbot', 'rail-icon']].map(([k, c]) => [k, all.find((s) => ` ${s.cls} `.includes(` ${c.replace('.', '')} `))?.offset ?? null]));
  const dark = await walk(), left = await missed(), at = offsets(dark);
  check('Tab through the window: every control it reaches draws one solid 2 px blue ring, whole, and the panel edge a blue line', dark.length >= 15 && !left.length && !wrong(dark, BLUE).length, { stops: dark.length, missed: left, wrong: wrong(dark, BLUE) });
  check('the ring sits 1 outside the pill, Share, Close, New Bot and the voice button, and on the edge of a rail tile', ['pill', 'share', 'close', 'voice', 'newbot'].every((k) => at[k] === 1) && at.rail === -2, at);
  await scene();
  await click(...(await centre('.bot-pill')));
  const pressed = await stop();
  check('control: a press with the mouse leaves the name pill focused with no ring', pressed?.cls === 'bot-pill' && pressed.ring.startsWith('none'), pressed);

  // Light, and forced colours.
  await scene();
  await ev(() => { window.__theme = document.documentElement.getAttribute('data-theme'); document.documentElement.setAttribute('data-theme', 'light'); });
  const light = await walk();
  check('in Light every control draws one whole solid 2 px ring in Light\'s blue, at 3:1 or more on the ground it lies on', light.length >= 15 && !wrong(light, LIGHT_BLUE).length, { stops: light.length, wrong: wrong(light, LIGHT_BLUE) });
  await scene();
  await media(true);
  const forced = await walk();
  await media(false);
  const bare = forced.filter((s) => !s.field && s.edge === null && (!s.ring.startsWith('solid 2px') || s.cut));
  check('in forced colours every control keeps a solid 2 px ring', forced.length >= 15 && !bare.length, { stops: forced.length, bare });

  // The surfaces that scroll, or lie against an edge that cuts. Voice first: Home goes to its first row, at the
  // grid's top; Tab goes on through the Play buttons, Shift+Tab back to the Speed slider over the grid.
  const openVoice = async () => {
    await scene();
    await click(...(await centre(VOICE)));
    await until(() => ev(() => !!document.activeElement?.matches('.voice-card')), 5000, 'Voice with its picked card focused').catch(() => {});
    await press('Home', 36); await settled();
  };
  await openVoice();
  const first = await stop(), top = await ev(() => document.querySelector('.voice-card') === document.activeElement && document.querySelector('.voice-grid').scrollTop === 0);
  check('Voice: the ring on a card in the first row is whole', top && first?.cls === 'voice-card' && !wrong([first], BLUE).length, { top, first });
  await tab(true); await settled();
  const speed = await stop();
  // The slider's fill is blue as well: the ring stands in a rim of the dialog's ground (rgb 31), 4 wide with the ring 1-3 out.
  check('Voice: the Speed slider\'s thumb carries the ring, whole, in a rim of the ground', speed?.on === 'slider-thumb' && !wrong([speed], BLUE).length && speed.offset === 1 && speed.shadow === 'rgb(31, 31, 31) 0px 0px 0px 4px', speed);
  await openVoice();
  const voice = await walk(30);
  check('Voice: every Play button draws it whole', voice.filter((s) => s.cls === 'play').length >= 20 && !wrong(voice, BLUE).length, { stops: voice.length, wrong: wrong(voice, BLUE) });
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
  await openVoice();
  await ev(() => document.querySelector('.voice-dialog [role=combobox]')?.focus());
  await press('ArrowDown', 40); await settled();
  const top1 = { stop: await stop(), curve: await inCurve() };
  await press('End', 35); await settled();
  const last1 = { stop: await stop(), curve: await inCurve() };
  check('Voice: in the Language list the first and the last row draw the ring whole, inside the list\'s round corners', [[top1, 'Auto-detect'], [last1, 'Vietnamese']].every(([x, row]) => x.curve?.row === row && x.curve.clip > 0 && x.curve.cut <= 0.25 && !!x.stop && !wrong([x.stop], BLUE).length), { first: top1, last: last1 });
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_SPEECH });
  try {
    await openVoice(); await tab(); await settled();
    const muted = await stop(), off = await ev(() => document.activeElement?.getAttribute('aria-disabled') === 'true');
    check('Voice where the browser cannot speak: a dimmed Play button does not dim its ring', off && muted?.cls === 'play' && !wrong([muted], BLUE).length, { off, muted });
  } finally { await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); }
  for (const [name, id, has] of [['Connect apps', 'oracle-connect-apps', 'ca-plugins'], ['Settings', 'oracle-settings', 'set-tab'], ['the waiting pictures', 'oracle-pictures-waiting', 'attach-pic-remove'], ['the picture viewer', 'oracle-picture-viewer', 'viewer-thumb']]) {
    await open(`${base}/gate/${id}`); await windowFocus(true); await settled();
    const all = await walk(), reached = all.some((s) => s.cls.split(' ').includes(has));
    check(`${name}: every control Tab reaches draws one whole blue ring`, reached && !wrong(all, BLUE).length, { stops: all.length, reached: reached || [...new Set(all.map((s) => s.cls))], wrong: wrong(all, BLUE) });
  }
  // Still in the viewer: + makes the picture larger than its stage, which then scrolls and is in Tab's way itself.
  for (let i = 0; i < 6; i++) await press('+', 187);
  await settled();
  const zoomed = (await walk()).filter((s) => /viewer-stage/.test(s.on));
  check('the picture viewer, zoomed in: the stage carries the ring, inside the window\'s edges', zoomed.length === 1 && !wrong(zoomed, BLUE).length, zoomed);
}
