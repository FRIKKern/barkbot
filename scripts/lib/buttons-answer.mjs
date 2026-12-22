// Every button answers the pointer and the keyboard as Grok Bot 1.11.1 does (pictures read pixel by pixel,
// 22 December 2026; fixtures/states/oracle-hover-{share,close}.json; traces/2026-11-10-say-hi-2.json):
// - the voice button shows exactly one icon, centred: sound waves at rest, the send arrow with words waiting,
//   the two swapping by opacity and transform in 200 ms;
// - Share, Close, the name pill and the Voice value go from rgb 31 to 43-44 under the pointer, Hide's word turns full ink with
//   no ground, and Share brings up no hint of its own;
// - the place Tab has reached is a solid 2 px ring in one blue: 1 outside pills and round buttons, on the edge
//   of a rail tile; the panel's edge is a blue line. A press with the mouse draws none (control). The ring
//   holds in Light, at 3:1 or more, and in forced colours;
// - Create new Bot's Cancel and Create fade colour and ground in 120 ms ease-out.
// The pointer and Tab are real (CDP input). The page is the oracle scene /gate/oracle-turn-1040.

const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
const BLUE = 'rgb(24, 132, 252)';
const VOICE = '.composer .round-send';

// The page as the next rule expects it: no overlay, no focus, the pointer off the controls, no emulated media, and
// the two storages as they were.
export async function buttonsAnswer(tools) {
  const { ev, page, wait } = tools;
  const stored = () => ev(() => [localStorage, sessionStorage].map((s) => Object.entries(s)));
  const before = await stored().catch(() => null); // no page yet: nothing to keep
  try { await drive(tools); } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(200);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    const left = await ev((was) => {
      document.activeElement?.blur?.();
      [localStorage, sessionStorage].forEach((s, i) => { const w = Object.fromEntries(was?.[i] ?? []); for (const k of Object.keys(s)) if (!(k in w)) s.removeItem(k); for (const [k, v] of Object.entries(w)) if (s.getItem(k) !== v) s.setItem(k, v); });
      return { overlay: !!document.querySelector('.overlay'), focus: document.activeElement === document.body, stored: [localStorage, sessionStorage].map((s) => Object.keys(s).length) };
    }, before);
    tools.check('the page is left as it was found: no overlay, no focus, nothing new kept in the browser', !left.overlay && left.focus && left.stored.every((n, i) => n === (before?.[i].length ?? 0)), { left, before: before?.map((s) => s.map(([k]) => k)) });
  }
}

async function drive({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // Past every transition (an icon's swap, the panel's width): a box read in one holds its scale. A loop is no transition.
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState !== 'finished'));
  });
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(200); await settled(); };
  const away = () => move(520, 380);
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(40); };
  const media = (forced) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: forced ? 'active' : 'none' }] });
  const centre = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  // A control's ground as seen: its colour with a flat layer over it, on what it stands on, down to the first solid
  // ground; whether it draws a ground of its own; its ink, and any tooltip up.
  const look = (sel) => ev((s) => {
    const e = document.querySelector(s), nums = (v) => { const [r, g, b, a = 1] = (v.match(/[\d.]+/g) ?? []).map(Number); return [r, g, b, a]; };
    const layers = [];
    let own = 0;
    for (let x = e; x; x = x.parentElement) {
      const cs = getComputedStyle(x), flat = /rgba?\([^)]*\)/.exec(cs.backgroundImage)?.[0];
      for (const c of [flat, cs.backgroundColor]) if (c && nums(c)[3] > 0) layers.push(nums(c));
      if (x === e) own = layers.length;
      if (layers.at(-1)?.[3] === 1) break;
    }
    const seen = layers.reduceRight((under, [r, g, b, a]) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a)), [0, 0, 0]).map(Math.round);
    return { ground: seen[0], flat: seen[0] === seen[1] && seen[1] === seen[2], own: own > 0, ink: getComputedStyle(e).color, tips: [...document.querySelectorAll('.tip')].map((t) => t.textContent) };
  }, sel);
  // The icons in the voice button that can be seen, and how far each sits from the button's middle.
  const icons = () => ev((s) => {
    const b = document.querySelector(s), m = b.getBoundingClientRect();
    const seen = [...b.querySelectorAll('svg')].filter((i) => { let o = 1; for (let e = i; e !== b; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o > 0.01 && i.checkVisibility({ visibilityProperty: true }); });
    return { label: b.getAttribute('aria-label'), drawn: b.querySelectorAll('svg').length, seen: seen.map((i) => { const r = i.getBoundingClientRect(); return { d: i.querySelector('path').getAttribute('d'), off: [r.x + r.width / 2 - m.x - m.width / 2, r.y + r.height / 2 - m.y - m.height / 2].map((v) => Math.round(v * 100) / 100) }; }) };
  }, VOICE);
  const one = (v) => v.seen.length === 1 && v.seen[0].off.every((o) => Math.abs(o) <= 0.5);
  const scene = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await centre('.share')) && !!(await centre(VOICE)), 15000, 'Share and the voice button').catch(() => {});
    await ev(() => document.activeElement?.blur?.()); await away();
  };
  await media(false);
  await scene();
  precondition('the oracle scene shows the voice button, Share, Close, the name pill and Hide', (await Promise.all([VOICE, '.share', 'button.close[aria-label="Close"]', '.bot-pill', '.section-hide'].map(centre))).every(Boolean), {});

  // The voice button, before, during and after the words.
  const rest = await icons();
  await ev((s) => { const seen = (window.__swap = []); document.querySelector(s).addEventListener('transitionrun', (e) => { const t = e.target.getAnimations().find((a) => a.transitionProperty === e.propertyName)?.effect.getTiming(); seen.push(`${e.propertyName} ${t?.duration} ${t?.easing}`); }); }, VOICE);
  await click(...(await centre('.prompt')));
  await page.send('Input.insertText', { text: 'hi' });
  await until(async () => (await icons()).label === 'Send message', 5000, 'Send message').catch(() => {});
  await settled();
  const words = await icons(), ran = await ev(() => [...new Set(window.__swap)].sort());
  check('the voice button shows exactly one icon, in its middle: one at rest, another with words waiting', rest.label === 'Start voice chat' && words.label === 'Send message' && one(rest) && one(words) && rest.seen[0].d !== words.seen[0].d, { rest, words });
  const curve = '200 cubic-bezier(0.22, 1, 0.36, 1)';
  check('its icons swap by opacity and transform, 200 ms', ran.length === 2 && ran[0] === `opacity ${curve}` && ran[1] === `transform ${curve}`, ran);

  // The pointer: at rest, on it, and off it again.
  await scene();
  for (const [name, sel] of [['Share', '.share'], ['Close', 'button.close[aria-label="Close"]'], ['the name pill', '.bot-pill'], ['the Voice value', '.pick-value[aria-haspopup="dialog"]']]) {
    const before = await look(sel);
    await move(...(await centre(sel))); await wait(300);
    await settled();
    const on = await look(sel);
    await away();
    const off = await look(sel);
    check(`${name} lights up under the pointer, 31 to 43-44, with no hint, and goes back`, before.ground === 31 && on.flat && on.ground >= 43 && on.ground <= 44 && off.ground === 31 && on.tips.length === 0, { before, on, off });
  }
  const dim = await look('.section-hide');
  await move(...(await centre('.section-hide')));
  const lit = await look('.section-hide');
  await away();
  check('Hide: the word turns full ink under the pointer, with no ground', dim.ink === 'rgba(245, 245, 245, 0.66)' && lit.ink === 'rgb(245, 245, 245)' && !lit.own, { dim, lit });

  // The keyboard: Tab from the top through the whole window, and what each stop draws.
  const stop = () => ev(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return null;
    const again = !!window.__stops?.has(e); window.__stops?.add(e); // round the window once
    const cs = getComputedStyle(e), edge = getComputedStyle(e, '::after');
    // Whether a box that cuts its content cuts the ring.
    const r = e.getBoundingClientRect(), out = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
    let cut = null;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowX === 'visible' && getComputedStyle(p).overflowY === 'visible') continue;
      const b = p.getBoundingClientRect();
      if (r.left - out < b.left - 0.5 || r.right + out > b.right + 0.5) cut = p.className;
    }
    return { again, name: e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40), cls: e.className, field: e.matches('input, textarea, [contenteditable]'), edge: e.matches('[role=separator]') ? edge.backgroundColor : null,
      ring: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, offset: parseFloat(cs.outlineOffset), cut };
  });
  const walk = async () => { const all = []; await ev(() => { window.__stops = new Set(); }); for (let i = 0; i < 60; i++) { await tab(); await settled(); const s = await stop(); if (!s || s.again) break; all.push(s); } return all; };
  const wrong = (all, ring, colour) => all.filter((s) => !s.field && (s.edge !== null ? s.edge !== colour : s.ring !== ring || s.cut));
  const offsets = (all) => Object.fromEntries([['rail', '.rail-tile'], ['pill', 'bot-pill'], ['share', 'share'], ['close', 'close'], ['voice', 'round-send'], ['newbot', 'rail-icon']].map(([k, c]) => [k, all.find((s) => ` ${s.cls} `.includes(` ${c.replace('.', '')} `))?.offset ?? null]));
  const dark = await walk(), at = offsets(dark);
  check('Tab through the window: every control it reaches draws one solid 2 px blue ring, whole, and the panel edge a blue line', dark.length >= 15 && !wrong(dark, `solid 2px ${BLUE}`, BLUE).length, { stops: dark.length, wrong: wrong(dark, `solid 2px ${BLUE}`, BLUE) });
  check('the ring sits 1 outside the pill, Share, Close, New Bot and the voice button, and on the edge of a rail tile', ['pill', 'share', 'close', 'voice', 'newbot'].every((k) => at[k] === 1) && at.rail === -2, at);
  await scene();
  await click(...(await centre('.bot-pill')));
  const pressed = await stop();
  check('control: a press with the mouse leaves the name pill focused with no ring', pressed?.cls === 'bot-pill' && pressed.ring.startsWith('none'), pressed);

  // Light, and forced colours.
  await scene();
  await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
  const light = await walk();
  const colour = light.find((s) => s.cls === 'share')?.ring.replace(/^solid 2px /, '') ?? '';
  const lum = (v) => v.map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
  const reads = Math.round((lum([255, 255, 255]) + 0.05) / (lum((colour.match(/[\d.]+/g) ?? [255, 255, 255]).slice(0, 3).map(Number)) + 0.05) * 100) / 100;
  check('in Light every control draws the same solid 2 px ring in one blue, at 3:1 or more on the page', light.length >= 15 && reads >= 3 && !wrong(light, `solid 2px ${colour}`, colour).length, { colour, reads, wrong: wrong(light, `solid 2px ${colour}`, colour) });
  await scene();
  await media(true);
  const forced = await walk();
  await media(false);
  const bare = forced.filter((s) => !s.field && s.edge === null && !s.ring.startsWith('solid 2px'));
  check('in forced colours every control keeps a solid 2 px ring', forced.length >= 15 && !bare.length, { stops: forced.length, bare });

  // Create new Bot's two buttons.
  await scene();
  await click(...(await centre('button[aria-label="New Bot"]')));
  await until(async () => !!(await centre('.dialog-foot .pill')), 5000, 'Create new Bot').catch(() => {});
  const fades = await ev(() => [...document.querySelectorAll('.dialog-foot .pill')].map((b) => { const cs = getComputedStyle(b), d = cs.transitionDuration.split(', '), t = cs.transitionTimingFunction.split(', '); return `${b.textContent.trim()}: ${cs.transitionProperty.split(', ').map((p, i) => `${p} ${d[i % d.length]} ${t[i % t.length]}`).sort().join(', ')}`; }));
  check('Cancel and Create fade colour and ground in 120 ms ease-out', fades.length === 2 && fades.every((f) => f.endsWith(': background-color 0.12s ease-out, color 0.12s ease-out')), fades);
}
