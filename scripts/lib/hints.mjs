// Hints wait, and the name pill opens up with the panel closed (components/tips.tsx useHover, styles/convo.css
// .bot-pill::after). Read from screen films of the oracle 1.11.1, 2026-12-22, one frame per 77 ms: a hint comes about
// 300 ms after the pointer lands (Edit avatar 250 to 300) and is all there a frame later; the pill opens in about 150.
//   a pointer that only passes shows no hint; one that stays gets it no sooner than recorded, faded in; the
//   keyboard gets it as the focus arrives; reduced motion fades and moves nothing.
//   Share, Close and the name pill have no hint there: none has come 700 ms after the pointer landed.
//   A press takes a hint away, showing or waiting, until the pointer has left and come again; so do the window losing
//   the focus and the panel closing on its picture; a touch brings none; a pressed bot's preview card goes too.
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
    const w = window.__hint = { in: null, out: null, down: null, touch: null, blur: null, shown: null, gone: null, words: null, fade: null };
    window.__hintSeen?.disconnect();
    const on = (type, k) => b.addEventListener(type, () => { w[k] ??= performance.now(); }, { once: true });
    on('mouseenter', 'in'); on('mouseleave', 'out');
    b.addEventListener('pointerdown', (e) => { w[e.pointerType === 'touch' ? 'touch' : 'down'] ??= performance.now(); }, { once: true });
    window.addEventListener('blur', () => { w.blur ??= performance.now(); }, { once: true });
    (window.__hintSeen = new MutationObserver(() => {
      const t = document.querySelector('[role=tooltip]');
      if (!t && w.shown !== null) w.gone ??= performance.now();
      if (!t || w.shown !== null) return;
      w.shown = performance.now(); w.words = t.textContent.trim();
      const a = t.closest('.tip-wrap').getAnimations({ subtree: true })[0];
      w.fade = a ? { ms: a.effect.getTiming().duration, from: a.effect.getKeyframes()[0].opacity } : null;
    })).observe(document.body, { childList: true, subtree: true });
  }, label);
  const seen = () => ev(() => window.__hint);
  const shown = (label) => until(async () => (await seen()).shown !== null, 3000, `${label}'s hint`).catch(() => {});
  // Off every control, and nothing still up from the last one.
  const leave = async () => { await mouse('mouseMoved', AWAY); await until(() => ev(() => !document.querySelector('[role=tooltip], .preview')), 5000, 'the last hint to go'); };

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
      await leave();
    }
    precondition('the pointer came to and left each control with a hint in less than a hint takes', Object.values(passes).every((p) => p.came && p.over < SOONEST), passes);
    check('A pointer that only passes New Bot, Connect apps, the avatar, the microphone or voice chat shows no hint, though each has one', HINTS.every((l) => passes[l].came && passes[l].hint === null && stays[l].words), { passes, stays });
    check(`control: one that stays gets each hint, ${SOONEST} ms or more after it landed, fading in over 100 ms`, Object.values(stays).every((s) => s.words && s.after >= SOONEST && s.fade?.ms === 100 && Number(s.fade.from) === 0), stays);

    const none = {};
    for (const label of NONE_THERE) {
      await watch(label); await mouse('mouseMoved', await middle(label));
      await until(() => ev(() => window.__hint.in !== null && performance.now() - window.__hint.in >= 700), 5000, 'the wait').catch(() => {});
      const n = await seen(); none[label] = { came: n.in !== null, hint: n.words };
      await leave();
    }
    check('Share, Close and the name pill show no hint, 700 ms after the pointer landed; the same watch saw the others', Object.values(none).every((n) => n.came && n.hint === null) && HINTS.every((l) => stays[l].words), { none, stays });

    // By keyboard, one button at a time: the next Tab waits for this one's answer. It is read by a 100 ms timer set as
    // the focus arrives. Timers run in the order they fall due, so a hint that waited its 300 ms cannot be in yet,
    // however slow the machine; and the words must be the ones the pointer brought up on the same button.
    await leave();
    await ev(() => {
      const on = (e) => {
        const k = window.__key = { label: e.target.getAttribute('aria-label'), done: false, stayed: null, words: null };
        setTimeout(() => { k.stayed = document.activeElement === e.target; k.words = document.querySelector('[role=tooltip]')?.textContent.trim() ?? null; k.done = true; }, 100);
      };
      document.addEventListener('focusin', on);
      window.__keyOff = () => document.removeEventListener('focusin', on);
      const first = document.querySelector('button'); first?.focus(); first?.blur();
    });
    const keyed = {};
    for (let n = 0; n < 150 && !HINTS.every((l) => l in keyed); n++) {
      await tab();
      const k = await ev(async () => { for (let i = 0; i < 500 && window.__key && !window.__key.done; i++) await new Promise((ok) => setTimeout(ok, 20)); return window.__key ?? null; });
      if (k?.done && k.stayed && HINTS.includes(k.label)) keyed[k.label] ??= k.words;
    }
    check('By keyboard each hint is there as the focus arrives, with no wait, in its own words', HINTS.every((l) => keyed[l] && keyed[l] === stays[l].words), { keyed, stays });
    await ev(() => { window.__keyOff(); document.activeElement?.blur(); });

    // A press. Held, not let go on the button, so the microphone itself is not started: a press is what counts.
    const MIC = 'Start voice input', mic = await middle(MIC);
    const press = (type, at, more = {}) => page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1, ...more });
    const release = async () => { await press('mouseMoved', AWAY, { buttons: 1 }); await press('mouseReleased', AWAY); await leave(); };
    const again = async (label, at) => { await watch(label); await mouse('mouseMoved', at); await shown(label); const w = await seen(); await leave(); return w.words; };
    // `what` done to the microphone's hint before it is due. A machine that took as long as a hint did nothing early: again.
    const early = async (at, what, undo, when) => {
      for (let n = 0; ; n++) {
        await leave(); await watch(MIC);
        await Promise.all([mouse('mouseMoved', at), what()]);
        await wait(700);
        const w = await seen(); await undo();
        if ((w.in !== null && w[when] !== null && w[when] - w.in < SOONEST) || n === 4) return w;
      }
    };
    // `what` done while it shows; then 700 ms more, in which it must not come back.
    const late = async (what, undo) => {
      await leave(); await watch(MIC); await mouse('mouseMoved', mic); await shown(MIC);
      const had = (await seen()).words;
      await what();
      await until(async () => (await seen()).gone !== null, 3000, 'the hint to go').catch(() => {});
      await wait(700);
      const w = { ...(await seen()), had, now: await ev(() => document.querySelector('[role=tooltip]')?.textContent.trim() ?? null) };
      await undo();
      return w;
    };
    const down = () => press('mousePressed', mic);
    const before = await early(mic, down, release, 'down'), after = await again(MIC, mic);
    check('A press before the hint is due: it does not come, and does when the pointer has left and come again', before.down !== null && before.down - before.in < SOONEST && before.shown === null && after === stays[MIC].words, { before, after });
    const during = await late(down, release), back = await again(MIC, mic);
    check('A press while the hint shows takes it away, and it stays away until the pointer has left and come again', during.had === stays[MIC].words && during.gone !== null && during.now === null && back === stays[MIC].words, { during, back });

    // The window: focus emulation off is a real blur of it.
    const focus = (enabled) => page.send('Emulation.setFocusEmulationEnabled', { enabled });
    const blurred = await early(mic, () => focus(false), () => windowFocus(true), 'blur');
    check('A window left before the hint is due gets none', blurred.blur !== null && blurred.blur - blurred.in < SOONEST && blurred.shown === null, blurred);
    const left = await late(() => focus(false), () => windowFocus(true)), home = await again(MIC, mic);
    check('A window left while a hint shows loses it; back in it, the pointer brings it up as before', left.had === stays[MIC].words && left.blur !== null && left.gone !== null && left.now === null && home === stays[MIC].words, { left, home });

    // A bot's preview card, and its press.
    const TILE = await ev(() => document.querySelectorAll('.rail-tile')[1].getAttribute('aria-label')), tile = await middle(TILE);
    const card = () => ev(() => document.querySelectorAll('.preview').length);
    const carded = async () => { await mouse('mouseMoved', tile); await until(async () => (await card()) === 1, 3000, 'the preview card').catch(() => {}); return card(); };
    const cards = [await carded()];
    await press('mousePressed', tile); await press('mouseReleased', tile); await wait(700);
    cards.push(await card()); await leave(); cards.push(await carded()); await leave();
    check('A press on a bot takes its preview card away, and it comes again when the pointer does', cards.join() === '1,0,1', cards);

    // The panel closed (Escape) with the pointer still on its picture.
    await fresh();
    await watch('Edit Bot avatar'); await mouse('mouseMoved', await middle('Edit Bot avatar')); await shown('Edit Bot avatar');
    const pictured = (await seen()).words;
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => (await seen()).gone !== null, 3000, 'the hint to go').catch(() => {});
    const inert = await ev(() => ({ inert: !!document.querySelector('.who-face').closest('[inert]'), now: document.querySelector('[role=tooltip]')?.textContent.trim() ?? null }));
    check('The panel closed under the pointer takes its picture\'s hint with it', pictured === stays['Edit Bot avatar'].words && inert.inert && inert.now === null, { pictured, ...inert });

    // A touch, the last here: the tap goes through to the microphone.
    await fresh(); await watch(MIC);
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    let tapped;
    try {
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mic[0], y: mic[1] }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await wait(700); tapped = await seen();
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
    check('A touch brings up no hint', tapped.touch !== null && tapped.shown === null && !!stays[MIC].words, tapped);
    await fresh();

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
    check('With the panel closed the pill under the pointer widens to a ›, centred where it was, moving for 150 ms at most, and goes back', shut.every((p) => p.panel === 'closed') && opensUp(shut[0], shut[1]) && same(shut[0], shut[2]) && shut[1].moves.every((s) => s > 0 && s <= 0.15), shut);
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
    check('With reduced motion the hint does not fade and the pill does not move, as both do without it', stays['New Bot'].fade?.ms > 0 && shut[1].moves.every((s) => s > 0) && hint.words === 'New Bot' && hint.fade === null && hint.shown - hint.in >= SOONEST && still[1].panel === 'closed' && opensUp(...still) && still[1].moves.every((s) => s === 0), { hint, still, stays, shut });
  } finally {
    // As the next rule expects it: no focus, the pointer away, the runner's own motion setting.
    await windowFocus(true).catch(() => {});
    await ev(() => { window.__hintSeen?.disconnect(); window.__keyOff?.(); document.activeElement?.blur(); }).catch(() => {});
    await mouse('mouseMoved', AWAY).catch(() => {});
    await motion('').catch(() => {});
  }
}
