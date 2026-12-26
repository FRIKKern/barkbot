// Hints wait (components/tips.tsx useHover). Read from screen films of the oracle 1.11.1, 2026-12-22, one frame per
// 77 ms: a hint comes about 300 ms after the pointer lands (Edit avatar 250 to 300) and is all there a frame later.
//   a pointer that only passes shows no hint; one that stays gets it no sooner than recorded, faded in; the
//   keyboard gets it as the focus arrives; reduced motion fades nothing.
//   Share, Close and the name pill have no hint there: none has come 700 ms after the pointer landed.
//   A press takes a hint away, showing or waiting, until the pointer has left and come again. New Bot, Connect apps and
//   the bot's picture keep the one that shows while the button is held, and lose it as it is let go (film-newbot,
//   film-avatar; Connect apps held is not recorded and follows New Bot). So do the window losing
//   the focus and the panel closing on its picture; a touch brings none; a pressed bot's preview card goes too.
//   A button that the page moves under a still pointer shows none, as the enter comes at the place the pointer had.
//   Voice chat's goes for good when the button turns into Send.
// Times are one-sided (too soon is red, late is a slow runner) and read on the page's own clock.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const NONE_THERE = ['Share', 'Close', 'View conversation details'];
const HINTS = ['New Bot', 'Connect apps', 'Edit Bot avatar', 'Start voice input', 'Start voice chat'];
const SOONEST = 220; // 300 as filmed, less a frame
const KEPT = ['New Bot', 'Connect apps', 'Edit Bot avatar']; // while the button is held

// BARKBOT_SHOTS=<folder> also saves the window with New Bot and with the bot's picture held down there (for a person, no check reads them).
export async function hints({ check, precondition, ev, open, base, wait, until, windowFocus, page }) {
  const mouse = (type, [x, y]) => page.send('Input.dispatchMouseEvent', { type, x, y });
  const tab = async () => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); };
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const AWAY = [520, 380];
  const middle = (label) => ev((l) => { const r = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === l)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, label);
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await middle('New Bot')) && !!(await middle('Start voice input')), 15000, 'the oracle scene').catch(() => {});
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
  const entered = () => ev(async () => { for (let i = 0; i < 300 && window.__hint.in === null; i++) await new Promise((ok) => setTimeout(ok, 10)); });
  const leave = async () => { await mouse('mouseMoved', AWAY); await until(() => ev(() => !document.querySelector('[role=tooltip], .preview')), 5000, 'the last hint to go'); };

  // From a known state, whatever a rule or a first try before it left: no touch, no size of its own, no button held.
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await page.send('Emulation.clearDeviceMetricsOverride');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: AWAY[0], y: AWAY[1], button: 'left', clickCount: 1 });
  await motion('no-preference'); // hosted macos-15 asks for reduced motion
  try {
    await fresh();
    const passes = {}, stays = {};
    for (const label of HINTS) {
      const at = await middle(label);
      if (!at) { passes[label] = stays[label] = 'not on the page'; continue; }
      // Out as soon as it is in: two moves sent together reach the page as one, the last, and it never came. A runner
      // that held the pointer there as long as a hint takes did not pass: again.
      let pass;
      for (let n = 0; n < 5; n++) {
        await watch(label);
        await mouse('mouseMoved', at); await entered(); await mouse('mouseMoved', AWAY);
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
    // however slow the machine; and the words must be the ones the pointer brought up on the same button. It is there in
    // the very next task too: drawn with the focus, not by a timer of its own, which a busy page may answer late.
    await leave();
    await ev(() => {
      const on = (e) => {
        const k = window.__key = { label: e.target.getAttribute('aria-label'), done: false, stayed: null, words: null, next: null };
        setTimeout(() => { k.next = document.querySelector('[role=tooltip]')?.textContent.trim() ?? null; }, 0);
        setTimeout(() => { k.stayed = document.activeElement === e.target; k.words = document.querySelector('[role=tooltip]')?.textContent.trim() ?? null; k.done = true; }, 100);
      };
      document.addEventListener('focusin', on);
      window.__keyOff = () => document.removeEventListener('focusin', on);
      const first = document.querySelector('button'); first?.focus(); first?.blur();
    });
    const keyed = {}, atOnce = {};
    for (let n = 0; n < 150 && !HINTS.every((l) => l in keyed); n++) {
      await tab();
      const k = await ev(async () => { for (let i = 0; i < 500 && window.__key && !window.__key.done; i++) await new Promise((ok) => setTimeout(ok, 20)); return window.__key ?? null; });
      if (k?.done && k.stayed && HINTS.includes(k.label)) { keyed[k.label] ??= k.words; atOnce[k.label] ??= k.next; }
    }
    check('By keyboard each hint is there as the focus arrives, with no wait, in its own words', HINTS.every((l) => keyed[l] && keyed[l] === stays[l].words && atOnce[l] === keyed[l]), { keyed, atOnce, stays });
    await ev(() => { window.__keyOff(); document.activeElement?.blur(); });

    // What the still pointer rests on (tips.tsx `last`): the browser sends a control's enter before the move that made it.
    await leave();
    const mics = await middle('Start voice input');
    await ev((l) => {
      const w = window.__order = [], b = document.querySelector(`button[aria-label="${l}"]`), off = new AbortController();
      for (const type of ['pointerover', 'pointerenter', 'pointermove']) b.addEventListener(type, (e) => w.push([type, e.clientX, e.clientY]), { signal: off.signal });
      window.__orderOff = () => off.abort();
    }, 'Start voice input');
    await mouse('mouseMoved', mics);
    await until(() => ev(() => window.__order.some(([t]) => t === 'pointermove')), 3000, 'the move').catch(() => {});
    const order = await ev(() => { window.__orderOff(); return window.__order; });
    check('The browser sends a control its enter before the move, both at the pointer\'s new place', order.map(([t]) => t).join().startsWith('pointerover,pointerenter,pointermove') && order.every(([, x, y]) => x === order[0][1] && y === order[0][2]), order);

    // New Bot moved 150 up the empty rail, under a pointer that rests there: it is entered, with no hint. Off it and
    // on again, it has one.
    await leave();
    const [bx, by] = await middle('New Bot'), spot = [bx, by - 150];
    await mouse('mouseMoved', spot); await watch('New Bot');
    const empty = await ev(([x, y]) => !document.elementFromPoint(x, y)?.closest('button'), spot);
    await ev(() => Object.assign(document.querySelector('button[aria-label="New Bot"]').style, { position: 'relative', top: '-150px', zIndex: 9 }));
    await until(async () => (await seen()).in !== null, 5000, 'the still pointer to be on New Bot').catch(() => {});
    await wait(700);
    const under = await seen();
    await leave(); await watch('New Bot'); await mouse('mouseMoved', spot); await shown('New Bot');
    const onto = await seen();
    check('A button the page moves under a still pointer shows no hint, and does when the pointer comes to it, at that same place', empty && under.in !== null && under.shown === null && onto.words === stays['New Bot'].words, { empty, under, onto });
    await fresh();

    // Voice chat turns into Send as the first letter is typed, its hint showing, and back.
    const VOICE = 'Start voice chat', voice = await middle(VOICE), label = () => ev(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null, voice);
    await watch(VOICE); await mouse('mouseMoved', voice); await shown(VOICE);
    const talk = { had: (await seen()).words };
    await ev(() => document.querySelector('.composer [role=textbox]').focus()); await page.send('Input.insertText', { text: 'a' });
    await until(async () => (await label()) === 'Send message', 3000, 'Send').catch(() => {});
    talk.typed = [await label(), await ev(() => document.querySelectorAll('[role=tooltip]').length)];
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await until(async () => (await label()) === VOICE, 3000, 'voice chat again').catch(() => {});
    await wait(700);
    talk.back = [await label(), await ev(() => document.querySelectorAll('[role=tooltip]').length)];
    await ev(() => document.activeElement?.blur()); await leave(); await watch(VOICE); await mouse('mouseMoved', voice); await shown(VOICE);
    talk.again = (await seen()).words; await leave();
    check('Voice chat\'s hint goes as the button turns into Send, does not come back with it, and does when the pointer has left and come again', talk.had === stays[VOICE].words && talk.typed.join() === 'Send message,0' && talk.back.join() === `${VOICE},0` && talk.again === stays[VOICE].words, talk);

    // A press. Held, not let go on the button, so the microphone itself is not started: a press is what counts.
    const MIC = 'Start voice input', mic = await middle(MIC);
    const press = (type, at, more = {}) => page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1, ...more });
    const release = async () => { await press('mouseMoved', AWAY, { buttons: 1 }); await press('mouseReleased', AWAY); await leave(); };
    const again = async (label, at) => { await leave(); await watch(label); await mouse('mouseMoved', at); await shown(label); const w = await seen(); await leave(); return w.words; };
    const inTime = (w, when) => w.in !== null && w[when] !== null && w[when] >= w.in && w[when] - w.in < SOONEST;
    // `what` done to the microphone's hint before it is due. A machine that took as long as a hint did nothing early: again.
    const early = async (at, what, undo, when) => {
      for (let n = 0; ; n++) {
        await leave(); await watch(MIC);
        await mouse('mouseMoved', at);
        await entered();
        await what();
        await wait(700);
        const w = await seen(); await undo();
        if (inTime(w, when) || n === 4) return w;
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
    check('A press before the hint is due: it does not come, and does when the pointer has left and come again', inTime(before, 'down') && before.shown === null && after === stays[MIC].words, { before, after });
    const during = await late(down, release), back = await again(MIC, mic);
    check('A press while the hint shows takes it away, and it stays away until the pointer has left and come again', during.had === stays[MIC].words && during.gone !== null && during.now === null && back === stays[MIC].words, { during, back });

    // Held 700 ms, then let go on the button. The click that comes then is stopped before the app hears it, so no dialog
    // opens and takes the hint for a reason of its own.
    const kept = {};
    for (const label of KEPT) {
      const at = await middle(label);
      await leave(); await watch(label); await mouse('mouseMoved', at); await shown(label);
      const words = () => ev(() => [...document.querySelectorAll('[role=tooltip]')].map((t) => t.textContent.trim()).join());
      const had = await words();
      await press('mousePressed', at); await wait(700);
      const held = await words(), pressed = (await seen()).down !== null;
      if (process.env.BARKBOT_SHOTS && label !== 'Connect apps') writeFileSync(join(process.env.BARKBOT_SHOTS, label === 'New Bot' ? 'new-bot-held.png' : 'picture-held.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      await ev(() => { window.__clicked = 0; document.addEventListener('click', (e) => { window.__clicked++; e.stopImmediatePropagation(); e.preventDefault(); }, { capture: true, once: true }); });
      await press('mouseReleased', at); await wait(700);
      kept[label] = { had, held, pressed, clicked: await ev(() => { document.activeElement?.blur(); return window.__clicked; }), after: await words(), again: await again(label, at) };
    }
    check('New Bot, Connect apps and the bot\'s picture keep their hint while the button is held down, lose it as it is let go, and have it again when the pointer has left and come again', KEPT.every((l) => { const k = kept[l]; return k.had === stays[l].words && k.held === k.had && k.pressed && k.clicked === 1 && k.after === '' && k.again === k.had; }), kept);

    // The window losing the focus, as the away card's rules do it: a stand-in, since a headless Chrome keeps the focus
    // (document.hasFocus() stays true) also with focus emulation off. What the page then says is noted, and asked for.
    const focus = (on) => ev((on) => {
      if (on) delete document.hasFocus; else document.hasFocus = () => false;
      window.dispatchEvent(new Event(on ? 'focus' : 'blur'));
      if (!on && window.__hint) window.__hint.focus = document.hasFocus();
    }, on);
    const blurred = await early(mic, () => focus(false), () => focus(true), 'blur');
    check('A window left before the hint is due gets none', blurred.focus === false && inTime(blurred, 'blur') && blurred.shown === null, blurred);
    const left = await late(() => focus(false), () => focus(true)), home = await again(MIC, mic);
    check('A window left while a hint shows loses it; back in it, the pointer brings it up when it has left and come again', left.had === stays[MIC].words && left.focus === false && left.blur !== null && left.gone !== null && left.now === null && home === stays[MIC].words, { left, home });

    // A bot's preview card, and its press.
    const TILE = await ev(() => document.querySelectorAll('.rail-tile')[1].getAttribute('aria-label')), tile = await middle(TILE);
    const card = () => ev(() => document.querySelectorAll('.preview').length);
    const carded = async () => { await mouse('mouseMoved', tile); await until(async () => (await card()) === 1, 3000, 'the preview card').catch(() => {}); return card(); };
    const cards = [await carded()];
    await press('mousePressed', tile); await press('mouseReleased', tile); await wait(700);
    cards.push(await card()); await leave(); cards.push(await carded()); await leave();
    check('A press on a bot takes its preview card away, and it comes again when the pointer does', cards.join() === '1,0,1', cards);

    // A window without the focus shows none to a pointer that comes; the same visit in one with it does (`home`).
    await leave(); await focus(false); await watch(MIC); await mouse('mouseMoved', mic); await wait(700);
    const outside = { ...(await seen()), focus: await ev(() => document.hasFocus()) };
    await focus(true); await leave();
    check('A pointer over a window that does not have the focus brings up no hint', outside.focus === false && outside.in !== null && outside.shown === null && home === stays[MIC].words, { outside, home });

    // The panel closed (Escape) with the pointer still on its picture.
    await fresh();
    await watch('Edit Bot avatar'); await mouse('mouseMoved', await middle('Edit Bot avatar')); await shown('Edit Bot avatar');
    const pictured = (await seen()).words;
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => (await seen()).gone !== null, 3000, 'the hint to go').catch(() => {});
    const inert = await ev(() => ({ inert: !!document.querySelector('.who-face').closest('[inert]'), now: document.querySelector('[role=tooltip]')?.textContent.trim() ?? null }));
    check('The panel closed under the pointer takes its picture\'s hint with it', pictured === stays['Edit Bot avatar'].words && inert.inert && inert.now === null, { pictured, ...inert });

    // A touch: a tap on the microphone, and one on a bot a mouse rests on with its card up.
    await fresh(); await watch(MIC);
    const tap = async ([x, y]) => { await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(700); };
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    let tapped, rested;
    try {
      await tap(mic); tapped = await seen();
      await fresh(); rested = [await carded()];
      await tap(tile); rested.push(await card());
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
    check('A touch brings up no hint', tapped.touch !== null && tapped.shown === null && !!stays[MIC].words, tapped);
    check('A tap on a bot with a mouse resting on it takes its card away', rested.join() === '1,0', rested);

    await motion('reduce');
    await fresh();
    await watch('New Bot'); await mouse('mouseMoved', await middle('New Bot'));
    await until(async () => (await seen()).shown !== null, 3000, 'the hint').catch(() => {});
    const hint = await seen();
    check('With reduced motion the hint does not fade, as it does without it', stays['New Bot'].fade?.ms > 0 && hint.words === 'New Bot' && hint.fade === null && hint.shown - hint.in >= SOONEST, { hint, stays });
  } catch (e) {
    // A first try's reason is otherwise only counted (behaviour.mjs retry), a failed check's is printed as it fails.
    console.log(`  ✗ hints stopped: ${e.message}`);
    throw e;
  } finally {
    // As the next rule expects it: no focus, the pointer away, the runner's own motion setting.
    await windowFocus(true).catch(() => {});
    await ev(() => { delete document.hasFocus; window.__hintSeen?.disconnect(); window.__keyOff?.(); document.activeElement?.blur(); }).catch(() => {});
    await mouse('mouseMoved', AWAY).catch(() => {});
    await motion('').catch(() => {});
  }
}
