// The buttons under the pointer, held to Grok Bot 1.11.1 (pictures read pixel by pixel, 22 December 2026;
// fixtures/states/oracle-hover-{share,close}.json; traces/2026-11-10-say-hi-2.json, 2026-11-08-create-oracle.json):
// - the voice button shows exactly one icon, centred: sound waves at rest, the send arrow with words waiting, the
//   two swapping by opacity and transform in 200 ms;
// - Share, Close, the name pill and the Voice value go from rgb 31 to 43-44 under the pointer and back, and none
//   brings up a hint; in Light each gets darker, not lighter; Hide's word turns full ink with no ground;
// - Create new Bot's Cancel and Create fade colour and ground in 120 ms ease-out, at once with reduced motion.
// The pointer is real (CDP input). The page is the oracle scene /gate/oracle-turn-1040.
const VOICE = '.composer .round-send';
const LIT = [['Share', '.share'], ['Close', 'button.close[aria-label="Close"]'], ['the name pill', '.bot-pill'], ['the Voice value', '.pick-value[aria-haspopup="dialog"]']];

// The page as the next rule expects it: no overlay, no focus, the pointer off the controls, its own theme, no
// emulated media, and the two storages as they were.
export async function buttonsAnswer(tools) {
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
      return { theme: document.documentElement.getAttribute('data-theme') === localStorage.getItem('barkbot.theme'), overlay: !!document.querySelector('.overlay'), focus: document.activeElement === document.body, stored: [localStorage, sessionStorage].map((s) => Object.keys(s).length) };
    }, before);
    tools.check('the page is left as it was found: no overlay, no focus, its own theme, nothing new kept in the browser', left.theme && !left.overlay && left.focus && left.stored.every((n, i) => n === (before?.[i].length ?? 0)), { left, before: before?.map((s) => s.map(([k]) => k)) });
  }
}

async function drive({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // Past every transition (the icons' swap, the panel's width): a box read in one holds its scale. A loop is no transition.
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState !== 'finished'));
  });
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(200); await settled(); };
  const away = () => move(520, 380);
  // The recorded motion is the one with none asked to be reduced: the hosted macOS runner reports reduce (panel-curve.mjs).
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value }] });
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
  // A control at rest, under the pointer (long enough for a hint to come), and with the pointer off it again.
  const lit = async (sel) => { const rest = await look(sel); await move(...(await centre(sel))); await wait(400); const on = await look(sel); await away(); return { rest, on, off: await look(sel) }; };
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
  await motion('no-preference');
  await scene();
  const there = await Promise.all([VOICE, '.section-hide', ...LIT.map(([, sel]) => sel)].map(centre));
  precondition('the oracle scene shows the voice button, Hide, Share, Close, the name pill and the Voice value', there.every(Boolean), there);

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

  // Under the pointer, in Dark and in Light.
  await scene();
  for (const [name, sel] of LIT) {
    const { rest: was, on, off } = await lit(sel);
    check(`${name} lights up under the pointer, 31 to 43-44, with no hint, and goes back`, was.ground === 31 && on.flat && on.ground >= 43 && on.ground <= 44 && off.ground === 31 && on.tips.length === 0, { was, on, off });
  }
  const dark = await lit('.section-hide');
  check('Hide: the word turns full ink under the pointer, with no ground', dark.rest.ink === 'rgba(245, 245, 245, 0.66)' && dark.on.ink === 'rgb(245, 245, 245)' && !dark.on.own, dark);
  await ev(() => { window.__theme = document.documentElement.getAttribute('data-theme'); document.documentElement.setAttribute('data-theme', 'light'); });
  await settled();
  for (const [name, sel] of LIT) {
    const { rest: was, on, off } = await lit(sel);
    check(`in Light ${name} gets darker under the pointer, by 10 or more, and goes back`, was.ground >= 200 && on.flat && was.ground - on.ground >= 10 && off.ground === was.ground, { was, on, off });
  }
  const light = await lit('.section-hide');
  check('in Light Hide turns full ink, with no ground', light.rest.ink === 'rgba(17, 17, 17, 0.66)' && light.on.ink === 'rgb(17, 17, 17)' && !light.on.own, light);

  // Create new Bot's two buttons.
  await scene();
  await click(...(await centre('button[aria-label="New Bot"]')));
  await until(async () => !!(await centre('.dialog-foot .pill')), 5000, 'Create new Bot').catch(() => {});
  const fades = () => ev(() => [...document.querySelectorAll('.dialog-foot .pill')].map((b) => { const cs = getComputedStyle(b), d = cs.transitionDuration.split(', '), t = cs.transitionTimingFunction.split(', '); return cs.transitionProperty.split(', ').map((p, i) => [p, d[i % d.length], t[i % t.length]]).filter(([, ms]) => ms !== '0s').map((x) => x.join(' ')).sort().join(', '); }));
  const full = await fades();
  await motion('reduce');
  const still = await fades();
  check('Cancel and Create fade colour and ground in 120 ms ease-out; with reduced motion they change at once', full.length === 2 && full.every((f) => f === 'background-color 0.12s ease-out, color 0.12s ease-out') && still.length === 2 && still.every((f) => f === ''), { full, still });
}
