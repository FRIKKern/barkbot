// Hints wait, and the name pill opens up with the panel closed (components/tips.tsx useHover, styles/convo.css
// .bot-pill::after). Read from screen films of the oracle 1.11.1, 2026-12-22, one frame per 77 ms: a hint comes about
// 300 ms after the pointer lands (Edit avatar 250 to 300) and is all there a frame later; the pill opens in about 150.
//   a pointer that only passes shows no hint; one that stays gets it no sooner than recorded, faded in; the
//   keyboard gets it as the focus arrives; reduced motion fades and moves nothing.
//   Share, Close and the name pill have no hint there: none has come 700 ms after the pointer landed.
//   the pill widens to a › and stays centred, goes back on leave, does neither with the panel open or by keyboard,
//   and with a long name still ends in an ellipsis clear of Share.
// Times are one-sided (too soon is red, late is a slow runner) and read on the page's own clock.
const NONE_THERE = ['Share', 'Close', 'View conversation details'];
const HINTS = ['New Bot', 'Connect apps', 'Edit Bot avatar', 'Start voice input', 'Start voice chat'];
const SOONEST = 220; // 300 as filmed, less a frame
const PILL = 'View conversation details';

export async function hints({ check, precondition, ev, open, base, wait, until, windowFocus, page }) {
  const mouse = (type, [x, y]) => page.send('Input.dispatchMouseEvent', { type, x, y });
  const tab = async () => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); };
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const AWAY = [520, 380];
  const middle = (label) => ev((l) => { const r = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === l)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, label);
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await middle('New Bot')) && !!(await middle(PILL)), 15000, 'the oracle scene').catch(() => {});
    await mouse('mouseMoved', AWAY); await ev(() => document.activeElement?.blur()); await wait(150);
  };
  // The next pointer visit to a control: when it came and went, and when a hint first was in the page, and its fade.
  const watch = (label) => ev((l) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === l);
    const w = window.__hint = { in: null, out: null, shown: null, words: null, fade: null };
    window.__hintSeen?.disconnect();
    const on = (type, k) => b.addEventListener(type, () => { w[k] ??= performance.now(); }, { once: true });
    on('mouseenter', 'in'); on('mouseleave', 'out');
    (window.__hintSeen = new MutationObserver(() => {
      const t = document.querySelector('[role=tooltip]');
      if (!t || w.shown !== null) return;
      w.shown = performance.now(); w.words = t.textContent.trim();
      const a = t.closest('.tip-wrap').getAnimations({ subtree: true })[0];
      w.fade = a ? { ms: a.effect.getTiming().duration, from: a.effect.getKeyframes()[0].opacity } : null;
    })).observe(document.body, { childList: true, subtree: true });
  }, label);
  const seen = () => ev(() => window.__hint);

  await motion('no-preference'); // hosted macos-15 asks for reduced motion
  try {
    await fresh();
    const passes = {}, stays = {};
    for (const label of HINTS) {
      const at = await middle(label);
      if (!at) { passes[label] = stays[label] = 'not on the page'; continue; }
      // In and out sent together. A runner that held the pointer there as long as a hint takes did not pass: again.
      let pass;
      for (let n = 0; n < 5; n++) {
        await watch(label);
        await Promise.all([mouse('mouseMoved', at), mouse('mouseMoved', AWAY)]);
        await wait(600);
        pass = await seen();
        if (pass.in !== null && pass.out !== null && pass.out - pass.in < SOONEST) break;
      }
      passes[label] = { over: pass.out - pass.in, came: pass.in !== null && pass.out !== null, hint: pass.words };
      await watch(label);
      await mouse('mouseMoved', at);
      await until(async () => (await seen()).shown !== null, 3000, `${label}'s hint`).catch(() => {});
      const stay = await seen();
      stays[label] = { after: stay.shown === null ? null : Math.round(stay.shown - stay.in), words: stay.words, fade: stay.fade };
      await mouse('mouseMoved', AWAY); await wait(100);
    }
    precondition('the pointer came to and left each control with a hint in less than a hint takes', Object.values(passes).every((p) => p.came && p.over < SOONEST), passes);
    check('A pointer that only passes New Bot, Connect apps, the avatar, the microphone or voice chat shows no hint, though each has one', HINTS.every((l) => passes[l].came && passes[l].hint === null && stays[l].words), { passes, stays });
    check(`control: one that stays gets each hint, ${SOONEST} ms or more after it landed, fading in over 100 ms`, Object.values(stays).every((s) => s.words && s.after >= SOONEST && s.fade?.ms === 100 && Number(s.fade.from) === 0), stays);

    const none = {};
    for (const label of NONE_THERE) {
      await watch(label); await mouse('mouseMoved', await middle(label));
      await until(() => ev(() => window.__hint.in !== null && performance.now() - window.__hint.in >= 700), 5000, 'the wait').catch(() => {});
      const n = await seen(); none[label] = { came: n.in !== null, hint: n.words };
      await mouse('mouseMoved', AWAY); await wait(100);
    }
    check('Share, Close and the name pill show no hint, 700 ms after the pointer landed; the same watch saw the others', Object.values(none).every((n) => n.came && n.hint === null) && HINTS.every((l) => stays[l].words), { none, stays });

    // By keyboard: in the page by the second frame after the focus arrived, whatever a frame costs.
    await ev(() => {
      window.__byKey = {};
      document.addEventListener('focusin', (e) => { const l = e.target.getAttribute('aria-label'); requestAnimationFrame(() => requestAnimationFrame(() => { window.__byKey[l] ??= document.querySelector('[role=tooltip]')?.textContent.trim() ?? null; })); });
      const first = document.querySelector('button'); first?.focus(); first?.blur();
    });
    let byKey = {};
    for (let n = 0; n < 150 && !HINTS.every((l) => l in byKey); n++) { await tab(); await wait(60); byKey = await ev(() => window.__byKey); }
    const keyed = Object.fromEntries(HINTS.map((l) => [l, byKey[l] ?? null]));
    check('By keyboard each hint is there as the focus arrives, with no wait', HINTS.every((l) => keyed[l] !== null), keyed);

    // The pill. Its look a moment after the pointer came or went: past the 150 ms, its own transitions done.
    const pill = () => ev(async (l) => {
      const end = performance.now() + 8000, frame = () => new Promise((ok) => requestAnimationFrame(ok));
      const moving = () => document.getAnimations().some((a) => a instanceof CSSTransition && (a.pending || a.playState === 'running'));
      do { await frame(); await frame(); } while (performance.now() < end && moving());
      if (moving()) throw new Error('hints: still moving after 8 s, so nothing is measured');
      const p = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === l), r = p.getBoundingClientRect(), h = p.querySelector('[role=heading]'), m = getComputedStyle(p, '::after');
      const share = document.querySelector('button.share').getBoundingClientRect();
      return { panel: document.querySelector('.app').dataset.panel, focused: p.matches(':focus-visible'), width: r.width, mid: r.x + r.width / 2, left: r.x, mark: m.content === 'none' ? 0 : Number(m.opacity), moves: getComputedStyle(p, '::after').transitionDuration.split(', ').map(parseFloat), cut: h.scrollWidth > h.clientWidth, toShare: share.x - r.right };
    }, PILL);
    const over = async () => { await mouse('mouseMoved', await middle(PILL)); return pill(); };
    const off = async () => { await mouse('mouseMoved', AWAY); return pill(); };
    const same = (a, b) => Math.abs(a.width - b.width) < 0.5 && a.mark === 0 && b.mark === 0;
    const opensUp = (a, b) => b.width - a.width >= 12 && b.width - a.width <= 20 && Math.abs(a.mid - b.mid) <= 0.5 && a.mark === 0 && b.mark === 1;

    await ev(() => document.activeElement?.blur());
    const wide = [await off(), await over()];
    await ev(() => document.querySelector('aside.details button[aria-label="Close"]').click());
    await until(async () => (await pill()).panel === 'closed', 3000, 'the panel closed').catch(() => {});
    const shut = [await off(), await over(), await off()];
    check('With the panel closed the pill under the pointer widens to a ›, centred where it was, within 150 ms, and goes back', shut.every((p) => p.panel === 'closed') && opensUp(shut[0], shut[1]) && same(shut[0], shut[2]) && shut[1].moves.every((s) => s <= 0.15), shut);
    check('With the panel open the name pill keeps its width under the pointer and shows no ›, which it has with it closed', wide.every((p) => p.panel === 'open') && same(...wide) && shut[1].mark === 1, { wide, shut });
    await ev(() => { const first = document.querySelector('button'); first?.focus(); first?.blur(); });
    let ringed = await pill();
    for (let n = 0; n < 60 && !ringed.focused; n++) { await tab(); await wait(30); ringed = await pill(); }
    check('The keyboard on the pill changes no width and shows no ›', ringed.focused && shut[1].mark === 1 && same(shut[0], ringed), { rest: shut[0], ringed });
    await ev(() => document.activeElement?.blur());

    await ev(() => { document.querySelector('.bot-pill [role=heading]').textContent = 'A bot with a very long name '.repeat(8); });
    const long = {};
    try {
      for (const width of [1040, 600, 390]) { await size(width, 760); await wait(150); long[width] = [await off(), await over()]; }
    } finally { await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {}); }
    check('A long name keeps its ellipsis and stays clear of Share as the › comes, at 1040, 600 and 390', Object.values(long).every((two) => two[1].mark === 1 && two.every((p) => p.cut && p.toShare >= 8 && p.left >= 0)), long);

    await motion('reduce');
    await fresh();
    await watch('New Bot'); await mouse('mouseMoved', await middle('New Bot'));
    await until(async () => (await seen()).shown !== null, 3000, 'the hint').catch(() => {});
    const hint = await seen();
    await ev(() => document.querySelector('aside.details button[aria-label="Close"]').click());
    const still = [await off(), await over()];
    check('With reduced motion the hint does not fade and the pill does not move: both are there at once', hint.words === 'New Bot' && hint.fade === null && hint.shown - hint.in >= SOONEST && still[1].panel === 'closed' && opensUp(...still) && still[1].moves.every((s) => s === 0), { hint, still });
  } finally {
    // As the next rule expects it: no focus, the pointer away, the runner's own motion setting.
    await ev(() => { window.__hintSeen?.disconnect(); document.activeElement?.blur(); }).catch(() => {});
    await mouse('mouseMoved', AWAY).catch(() => {});
    await motion('').catch(() => {});
  }
}
