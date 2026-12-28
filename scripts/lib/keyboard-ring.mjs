// Where the keyboard is, shown: what Tab reaches draws a solid 2 px ring in one blue (base.css --focus; Grok Bot
// 1.11.1's rgb(24, 132, 252), read pixel by pixel 22 December 2026), whole on all four sides, at 3:1 or more on the
// ground on each side of it with the control's own dimming counted; a picture beside it counts as 1:1. 1 outside pills
// and round buttons, on the edge of a rail tile; the panel's edge and the conversation's sides are blue lines. In the
// window here (Dark, Light, forced colours), with what floats over the conversation; Voice is ring-voice.mjs's, the other
// surfaces ring-surfaces.mjs's, a live conversation and the text reader ring-reader.mjs's, a plan card ring-plan.mjs's.
// Control: a mouse press draws none.
// Tab is real (CDP input). The pages are gate scenes.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const BLUE = 'rgb(24, 132, 252)';
export const LIGHT_BLUE = 'rgb(10, 112, 232)'; // base.css, Light's --focus
export const VOICE = '.pick-value[aria-haspopup="dialog"]';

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
    // A slider's thumb carries its ring, a tile its picture's, and a layer over the viewer's stage the picture's.
    const stage = e.closest('.viewer-stage');
    const t = e.matches('[type=range], .tile-open') ? e.parentElement : stage ?? e, layer = stage ? '::after' : null;
    const cs = getComputedStyle(t, layer), r = t.getBoundingClientRect(), offset = parseFloat(cs.outlineOffset), out = offset + parseFloat(cs.outlineWidth);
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
    // The layer is the stage's own size, or its ring is not where the stage's edges are.
    if (layer && (cs.content === 'none' || Math.abs(parseFloat(cs.width) - t.clientWidth) > 0.5 || Math.abs(parseFloat(cs.height) - t.clientHeight) > 0.5)) cut = { box: 'the layer', by: `${cs.width} x ${cs.height} on ${t.clientWidth} x ${t.clientHeight}` };
    // What lies on each side of the ring, read point by point from the top down to the first solid ground: 0.75 out from it
    // and 0.75 in, at the middle of each side and where its corners begin. A picture, a film or a drawing there may be any
    // colour, the ring's own too: it counts as 1:1. A solid shadow round the control (a rim) is ground.
    const nums = (v) => { const [a, b, c, d = 1] = (v.match(/[\d.]+/g) ?? []).map(Number), k = v.startsWith('color(srgb') ? 255 : 1; return [a * k, b * k, c * k, d]; };
    const lum = (v) => v.map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
    const shadows = cs.boxShadow.split(/, (?=rgb|color)/), rim = shadows.map((l) => /^((?:rgb|color)\([^)/]*\)) 0px 0px 0px ([\d.]+)px$/.exec(l)).find((m) => m && +m[2] >= out + 1);
    // A rim inside lies under what the control holds, so it is ground only on a layer over it.
    const within = layer && shadows.map((l) => /^((?:rgb|color)\([^)/]*\)) 0px 0px 0px ([\d.]+)px inset$/.exec(l)).find((m) => m && +m[2] >= 1 - offset);
    const under = (x, y) => {
      if (rim && (x < r.left || x > r.right || y < r.top || y > r.bottom || offset > 0)) return nums(rim[1]);
      if (within && x > r.left && x < r.right && y > r.top && y < r.bottom) return nums(within[1]);
      const layers = [];
      for (const p of document.elementsFromPoint(x, y)) {
        const ps = getComputedStyle(p);
        if (p.matches('img, video, canvas, picture, iframe') || /url\(/.test(ps.backgroundImage)) return 'a picture';
        const c = nums(ps.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      return layers.length ? layers.reduceRight((below, [a, b, c, d]) => [a, b, c].map((v, i) => v * d + below[i] * (1 - d)), [255, 255, 255]) : null;
    };
    const round = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2), points = [];
    for (const d of [out + 0.75, offset - 0.75]) {
      const xs = [r.left + round, r.left + r.width / 2, r.right - round], ys = [r.top + round, r.top + r.height / 2, r.bottom - round];
      for (const x of xs) points.push([x, r.top - d], [x, r.bottom + d]);
      for (const y of ys) points.push([r.left - d, y], [r.right + d, y]);
    }
    // The ring as drawn: dimmed with the control, and with whatever holds it.
    let shown = 1;
    for (let p = t; p; p = p.parentElement) shown *= +getComputedStyle(p).opacity;
    let reads = Infinity, lies = null;
    for (const [x, y] of points) {
      const g = x < 0 || y < 0 || x >= innerWidth || y >= innerHeight ? null : under(x, y);
      if (!g) continue;
      const [hi, lo] = g === 'a picture' ? [0, 0] : [lum(nums(cs.outlineColor).slice(0, 3).map((v, i) => v * shown + g[i] * (1 - shown))), lum(g.slice(0, 3))].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < reads) { reads = ratio; lies = g === 'a picture' ? g : `rgb(${g.slice(0, 3).map(Math.round).join(', ')})`; }
    }
    // Any other outline drawn at the same time: a second ring.
    const also = [...document.querySelectorAll('*')].filter((x) => { if (x === t) return false; const o = getComputedStyle(x); return o.outlineStyle !== 'none' && parseFloat(o.outlineWidth) > 0 && x.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).map((x) => `${x.tagName.toLowerCase()} ${x.className}`);
    return { again, also, message: e.matches('.turn[data-key]'), name: (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 40), cls: e.className, field: e.matches('input:not([type=range]), textarea, [contenteditable]'), tag: e.tagName, lies,
      // Two controls show lines: the panel's edge, and the conversation at its column's sides.
      edge: e.matches('[role=separator]') ? getComputedStyle(e, '::after').backgroundColor : e.matches('.transcript') ? [getComputedStyle(e.parentElement, '::after')].map((l) => (l.content === 'none' ? 'no lines' : l.borderLeftWidth === '2px' && l.borderRightWidth === '2px' ? l.borderLeftColor : `${l.borderLeftWidth} ${l.borderRightWidth}`))[0] : null,
      adjust: e.matches('[role=separator]') ? getComputedStyle(e, '::after').forcedColorAdjust : null,
      ring: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, offset, cut, on: t.className, shadow: cs.boxShadow, reads: Number.isFinite(reads) ? Math.round(reads * 100) / 100 : 0 };
  });
  const walk = async (most = 60) => { const all = []; await ev(() => { window.__stops = new Set(); }); for (let i = 0; i < most; i++) { await tab(); await settled(); const s = await stop(); if (!s || s.again) break; all.push(s); } return all; };
  // What a key could reach in the window and the last walk did not: a walk cut short, or a control Tab passes by.
  const missed = () => ev(() => [...document.querySelectorAll('*')].filter((e) => e.tabIndex >= 0 && !e.disabled && !e.closest('[inert]') && e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length && !window.__stops.has(e)).map((e) => e.getAttribute('aria-label') || e.className || e.tagName));
  return { press, tab, settled, stop, walk, missed };
}
// The stops that do not draw one whole ring in that blue, at 3:1 or more, or draw a second one. Fields and a focused message have their own look.
export const wrong = (all, colour) => all.filter((s) => !s.field && !s.message && (s.also.length > 0 || (s.edge !== null ? s.edge !== colour : s.ring !== `solid 2px ${colour}` || !!s.cut || s.reads < 3)));

// The page as the next rule expects it: no overlay, no focus, the pointer off the controls, no emulated media, and
// the two storages as they were.
export async function clean(tools, drive) {
  const { ev, page, until } = tools;
  const stored = () => ev(() => [localStorage, sessionStorage].map((s) => Object.entries(s)));
  const before = await stored().catch(() => null); // no page yet: nothing to keep
  try { await drive({ ...tools, ...scenes(tools) }); } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    // The scene afresh: no viewer or window left to close, and no focus still on its way back from one.
    await tools.open(`${tools.base}/gate/oracle-turn-1040`);
    await until(() => ev(() => !document.querySelector('.overlay, .viewer') && !!document.querySelector('.share')), 15000, 'the scene afresh').catch(() => {});
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    const left = await ev((was) => {
      document.activeElement?.blur?.();
      if ('__theme' in window) { if (window.__theme === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', window.__theme); }
      [localStorage, sessionStorage].forEach((s, i) => { const w = Object.fromEntries(was?.[i] ?? []); for (const k of Object.keys(s)) if (!(k in w)) s.removeItem(k); for (const [k, v] of Object.entries(w)) if (s.getItem(k) !== v) s.setItem(k, v); });
      return { theme: document.documentElement.getAttribute('data-theme') === (localStorage.getItem('barkbot.theme') ?? null), overlay: !!document.querySelector('.overlay, .viewer'), focus: document.activeElement === document.body, stored: [localStorage, sessionStorage].map((s) => Object.keys(s).length) };
    }, before);
    tools.check('the page is left as it was found: no window, no focus, its own theme, nothing new kept in the browser', left.theme && !left.overlay && left.focus && left.stored.every((n, i) => n === (before?.[i].length ?? 0)), { left, before: before?.map((s) => s.map(([k]) => k)) });
  }
}

// What the three gate-scene rules share: this one, ring-voice.mjs and ring-surfaces.mjs, apart so workers can share them.
function scenes({ ev, open, base, wait, until, windowFocus, page }) {
  const keys = keyboard({ ev, page, wait }), { settled } = keys;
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
  // Every picture on the page in the ring's own blue, at its own size.
  const blue = (colour = BLUE) => ev(async (colour) => {
    for (const i of [...document.querySelectorAll('img')].filter((x) => x.naturalWidth)) { const c = Object.assign(document.createElement('canvas'), { width: i.naturalWidth, height: i.naturalHeight }), g = c.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, c.width, c.height); i.src = c.toDataURL(); await i.decode(); }
    return document.querySelectorAll('img').length;
  }, colour);
  // Light, put back by clean().
  const light = () => ev(() => { window.__theme = document.documentElement.getAttribute('data-theme'); document.documentElement.setAttribute('data-theme', 'light'); });
  return { ...keys, media, centre, scene, blue, light };
}

export const keyboardRing = (tools) => clean(tools, drive);

async function drive({ check, precondition, ev, page, click, tab, settled, stop, walk, missed, media, centre, scene, blue, light }) {
  await media(false);
  await scene();
  const there = await Promise.all([VOICE, '.share', '.bot-pill', 'button[aria-label="New Bot"]'].map(centre));
  precondition('the oracle scene shows the Voice value, Share, the name pill and New Bot', there.every(Boolean), there);

  // The keyboard: Tab from the top through the whole window, and what each stop draws.
  const offsets = (all) => Object.fromEntries([['rail', '.rail-tile'], ['pill', 'bot-pill'], ['share', 'share'], ['close', 'close'], ['voice', 'round-send'], ['newbot', 'rail-icon']].map(([k, c]) => [k, all.find((s) => ` ${s.cls} `.includes(` ${c.replace('.', '')} `))?.offset ?? null]));
  const dark = await walk(), left = await missed(), at = offsets(dark);
  check('Tab through the window: every control it reaches draws one solid 2 px blue ring, whole, and the panel edge a blue line', dark.length >= 15 && !left.length && !wrong(dark, BLUE).length, { stops: dark.length, missed: left, wrong: wrong(dark, BLUE) });
  // A field is left out of wrong(): it may have a look of its own. The bot's name has none, and showed nothing at all.
  const named = dark.find((s) => s.name === 'Bot name');
  check("the bot's name in the panel draws that ring too, 1 outside it and whole (1.11.1, films/tabs)", !!named && named.ring === `solid 2px ${BLUE}` && named.offset === 1 && !named.cut && named.reads >= 3, named);
  check('the ring sits 1 outside the pill, Share, Close, New Bot and the voice button, and on the edge of a rail tile', ['pill', 'share', 'close', 'voice', 'newbot'].every((k) => at[k] === 1) && at.rail === -2, at);
  await scene();
  await click(...(await centre('.bot-pill')));
  const pressed = await stop();
  check('control: a press with the mouse leaves the name pill focused with no ring', pressed?.cls === 'bot-pill' && pressed.ring.startsWith('none'), pressed);

  // BARKBOT_SHOTS=<folder> also saves name-ring.png there (for a person, no check reads it).
  if (process.env.BARKBOT_SHOTS) {
    await scene();
    await ev(() => document.querySelector('.who-face').focus());
    await tab(); await settled();
    writeFileSync(join(process.env.BARKBOT_SHOTS, 'name-ring.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  }
  await scene();
  await click(...(await centre('.who-name')));
  const typing = await stop();
  check("control: a press with the mouse puts the text cursor in the bot's name, with no ring", typing?.name === 'Bot name' && typing.ring.startsWith('none'), typing);

  // Light, and forced colours.
  await scene();
  await light();
  const pale = await walk();
  check('in Light every control draws one whole solid 2 px ring in Light\'s blue, at 3:1 or more on the ground it lies on', pale.length >= 15 && !wrong(pale, LIGHT_BLUE).length, { stops: pale.length, wrong: wrong(pale, LIGHT_BLUE) });
  await scene();
  await media(true);
  const forced = await walk(), page0 = await ev(() => getComputedStyle(document.body).backgroundColor);
  const bare = forced.filter((s) => !s.field && (s.edge !== null ? s.edge === page0 || !/^rgb/.test(s.edge) || (s.adjust !== null && s.adjust !== 'none') : !s.ring.startsWith('solid 2px') || s.cut));
  check('in forced colours every control keeps a solid 2 px ring, and the panel edge its line', forced.length >= 15 && forced.some((s) => s.adjust !== null) && !bare.length, { stops: forced.length, page: page0, bare });
  await media(false);

  // What floats over the conversation, in both themes, with pictures under Share and the pill: the conversation is moved up
  // by a transform, so nothing scrolls it back. Jump to latest is drawn in a live conversation only: ring-reader.mjs has it.
  for (const [theme, colour] of [['dark', BLUE], ['light', LIGHT_BLUE]]) {
    await scene();
    if (theme === 'light') await light();
    const blues = await blue(colour);
    await ev(() => { const c = document.querySelector('.transcript .column'); c.style.transform = `translateY(${4 - document.querySelector('.tile').getBoundingClientRect().top}px)`; });
    await settled();
    const over = (await walk(6)).filter((s) => ['share', 'bot-pill'].includes(s.cls));
    const under = await ev(() => ['.share', '.bot-pill'].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left - 2, b.right + 2].some((x) => document.elementsFromPoint(x, b.top + b.height / 2).some((e) => e.matches('img'))); }));
    check(`${theme}: a picture in the ring's own blue under Share and the name pill: each ring stands clear of it, on its rim`, blues >= 3 && under.every(Boolean) && over.length === 2 && !wrong(over, colour).length && over.every((s) => / 0px 0px 0px 4px$/.test(s.shadow)), { blues, under, over });
  }
}
