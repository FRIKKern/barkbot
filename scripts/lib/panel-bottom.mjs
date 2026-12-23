// A conversation that stands at its end still does when the panel closes or opens, when its edge is dragged, when the
// window changes size, when something above grows late and when the message box grows. Before, closing the panel left it
// 23 above the end with Jump to latest up: pictures grow with the column, and the scroll event of our own last step came
// a frame late, when the end had already moved on, and was taken for a person scrolling up.
// The browser's own step can be up as well, as words above shrink while pictures in sight grow: with no hand on the
// conversation just before, that lets nobody go either.
// Only a move lets go of the end: a wheel in a box of its own or sideways, while an answer grows, does not.
// One who has scrolled up keeps their message through the same. One who turns the wheel just as the panel starts to move
// is let go and not pulled back; which message they then see is the browser's doing, and on a slow machine not always the
// one they had. A message they send brings them to the end at once.
// Jump to latest is stopped by a hand that goes up or a finger that moves, not by a second tap, by Space or by a wheel that
// spins on down with a small step up in it: then it still comes to the end. Find's next match is in
// jump-latest.mjs, on the live page: here the page's own first app still stands behind and takes Command+F.
// Held on the real Shell and Transcript with made-up messages, drawn on the dev server's page by its own React, with the
// panel's own motion. No server and no bot. Read when nothing slides; `jumped` counts frames that drew Jump to latest.
export async function panelBottom({ check, precondition, ev, open, base, page, mouse, until, wait, windowFocus }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const middle = (sel) => ev((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const button = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more });
  const click = async (sel) => { const [x, y] = await middle(sel); await mouse('mouseMoved', x, y); await button('mousePressed', x, y); await button('mouseReleased', x, y); };
  // Nothing slides, the conversation has stood still for three frames, and the last scroll event has come.
  const still = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 4000;
    const place = () => document.querySelector('.transcript')?.scrollTop; let was;
    do { was = place(); await frame(); await frame(); await frame(); } while (performance.now() < end && (place() !== was || document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running')));
  });
  const look = async () => {
    await still();
    return ev(() => {
      const el = document.querySelector('.transcript'), top = el.getBoundingClientRect().top;
      const row = [...el.querySelectorAll('[data-key]')].find((r) => r.getBoundingClientRect().bottom > top), at = row?.getBoundingClientRect();
      return { gap: Math.round((el.scrollHeight - el.scrollTop - el.clientHeight) * 10) / 10, wide: el.clientWidth, high: el.clientHeight, jump: !!document.querySelector('button[aria-label="Jump to latest"]'), jumped: window.__jumped, panel: document.querySelector('.app').dataset.panel, row: row?.dataset.key ?? null, offset: at ? Math.round((at.top - top) * 10) / 10 : null };
    });
  };
  const load = async (width, asks = false, pictures = false) => {
    await size(width, 760);
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await ev(async ({ asks, pictures }) => {
      const [src, { Shell }, { Transcript }, { oracle }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import('/src/components/Shell.tsx'), await import('/src/components/Transcript.tsx'), await import('/src/gate/scenes/oracle.ts')];
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client'), { flushSync } = await dep('react-dom');
      const at = '2026-12-22T04:00:00.000Z', long = 'A made-up message with words enough to wrap at any width the column can have, so that its height changes as the panel slides and the window is drawn wider or narrower. '.repeat(3);
      const bubbles = Array.from({ length: 24 }, (_, i) => ({ key: `m${i}`, role: i % 2 ? 'assistant' : 'user', text: i % 2 ? long : `Question ${i}`, at, ...(i % 8 === 4 && { images: [`a${i}`, `b${i}`, `c${i}`] }) }));
      // An answer being written, with a wide code box in it, and a question whose detail scrolls in its own box.
      const code = `Words first.\n\n\`\`\`\n${'a long line of code '.repeat(20)}\n\`\`\`\n\n`, ask = asks ? { id: 'q1', what: 'run a made-up command', detail: 'a made-up line\n'.repeat(70), answering: null } : null;
      if (asks) bubbles.at(-1).text = code;
      // Texts of many lengths, and pictures next to last: in sight at the end, with words above them that wrap anew.
      if (pictures) { for (const [i, b] of bubbles.entries()) if (i % 2) b.text = long.slice(0, 40 + (i * 97) % 430); bubbles[22].images = ['x', 'y', 'z']; bubbles[23].text = 'A short answer.'; }
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }); c.getContext('2d').fillRect(0, 0, 64, 64);
      const picture = c.toDataURL('image/png');
      document.body.innerHTML = '<div id="live"></div>';
      const root = createRoot(document.getElementById('live')), draw = () => root.render(jsxDEV(Shell, { scene: oracle, transcript: jsxDEV(Transcript, { bot: 'Oracle', startedAt: null, bubbles: [...bubbles], picture: () => picture, working: null, ask, error: null, of: { botId: 'Oracle', hostId: 'host' }, place: 'panel-bottom' }) }));
      draw();
      window.__send = () => { bubbles.push({ key: `local-${bubbles.length}`, role: 'user', text: 'My own words, just sent', at }); flushSync(draw); };
      window.__grow = () => { bubbles[23] = { ...bubbles[23], text: `${bubbles[23].text}More words.\n\n` }; flushSync(draw); };
      // How far is left as the page hears the first of these events (`__mid`, `__on`), and three frames later (`__turned`): the
      // browser scrolls beside the page, and on a busy machine it goes on for hundreds of px before a stop gets to it.
      window.__watch = (whats) => {
        const el = document.querySelector('.transcript'), gap = () => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight);
        window.__mid = window.__on = window.__turned = null;
        window.__heard = (e) => {
          if (window.__mid !== null) return;
          window.__mid = gap(); window.__on = e?.type ?? null;
          let n = 3; const frame = () => { if (n--) requestAnimationFrame(frame); else window.__turned = gap(); }; frame();
        };
        for (const what of whats) el.addEventListener(what, window.__heard, { capture: true, passive: true });
      };
      window.__jumped = 0;
      const frame = () => { if (document.querySelector('button[aria-label="Jump to latest"]')) window.__jumped++; requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    }, { asks, pictures });
    await until(() => ev(() => document.querySelectorAll('.bubble[data-role]').length === 24 && [...document.querySelectorAll('.transcript img')].every((i) => i.complete)), 15000, 'the made-up conversation').catch(() => {});
    return look();
  };
  const close = () => click('aside.details button[aria-label="Close"]'), show = () => click('.bot-pill');
  const drag = async (by) => {
    const [x, y] = await middle('.details-edge');
    await mouse('mouseMoved', x, y); await button('mousePressed', x, y);
    for (let i = 1; i <= 6; i++) await button('mouseMoved', x + (by * i) / 6, y, { buttons: 1 });
    await button('mouseReleased', x + by, y);
  };
  // The same changes for the one at the end and the one scrolled up. The last two do not change the width.
  const CHANGES = [['the panel closed', close], ['the panel opened', show], ['its edge dragged out', () => drag(-60)], ['and back', () => drag(60)], ['the window wider', () => size(1240, 760)], ['the window as it was', () => size(1040, 760)],
    ['the message box growing', () => ev(() => { const p = document.querySelector('[role=textbox][aria-label=Prompt]'); p.focus(); document.execCommand('insertText', false, 'words '.repeat(220)); })]];
  await motion('no-preference');
  try {
    const first = await load(1040);
    precondition('a long made-up conversation stands at its end with the panel open', first.gap < 2 && !first.jump && first.jumped === 0 && first.panel === 'open', first);
    // From a fresh start each: nothing before it can have let go.
    const alone = [];
    for (const what of ['the message box growing', 'its edge dragged out']) { await load(1040); await CHANGES.find(([w]) => w === what)[1](); alone.push([what, await look()]); }
    check('at its end from a fresh start, the conversation stays there as the message box grows and as the edge is dragged', alone[0][1].high < first.high - 150 && alone[1][1].wide < first.wide - 40 && alone.every(([, l]) => l.gap < 2 && !l.jump && l.jumped === 0), alone);
    await load(1040);
    const end = [];
    for (const [what, change] of CHANGES) { await change(); end.push([what, await look()]); }
    await ev(() => { document.querySelector('.transcript [data-key]').style.paddingBottom = '140px'; });
    end.push(['something above grown late', await look()]);
    const wide = (l) => Object.fromEntries(l)['the panel closed'].wide - first.wide;
    check('at its end, the conversation stays there through each change, and Jump to latest is not drawn on any frame', wide(end) > 100 && Object.fromEntries(end)['its edge dragged out'].wide < first.wide - 40 && end.every(([, l]) => l.gap < 2 && !l.jump) && end.at(-1)[1].jumped === 0, end);

    await load(1040);
    const [x, y] = await middle('.transcript');
    await mouse('mouseMoved', x, y); await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -900 });
    await until(async () => (await look()).gap > 800, 3000, 'the wheel to be heard').catch(() => {});
    const up = await look(), away = [];
    for (const [what, change] of CHANGES) { await change(); away.push([what, await look()]); }
    const back = away.find(([what]) => what === 'the window as it was')[1];
    check('scrolled up, the message at the top is the same one through each change, and at the same place once the width is as it was', up.gap > 800 && up.jump && away.every(([, l]) => l.row === up.row && l.gap > 100) && Math.abs(back.offset - up.offset) <= 3, { up, away });

    // The wheel turned as the panel closes and opens: they are let go, and nothing pulls them back to the end.
    const START = { closes: 'aside.details button[aria-label="Close"]', opens: '.bot-pill' }, ups = [];
    for (const way of ['closes', 'opens']) for (const ms of [0, 16, 33, 60]) {
      await load(1040);
      if (way === 'opens') { await close(); await look(); }
      await mouse('mouseMoved', x, y);
      await Promise.all([ev((sel) => document.querySelector(sel).click(), START[way]), wait(ms).then(() => page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -900 }))]);
      await until(() => ev(() => !!document.querySelector('button[aria-label="Jump to latest"]')), 3000, 'the wheel to be heard').catch(() => {});
      ups.push([`${way} ${ms}`, await look()]);
    }
    check('one who turns the wheel up as the panel closes or opens is let go and not pulled back: in the same frame, 16, 33 and 60 ms after', ups.every(([what, l]) => l.jump && l.gap > 300 && l.panel === (what.startsWith('opens') ? 'open' : 'closed')), ups);

    // Pictures in sight at the end, the panel closed and opened ten times.
    const near = await load(1040, false, true), swings = [];
    for (let n = 0; n < 10; n++) for (const [what, change] of [['closed', close], ['opened', show]]) { await change(); const l = await look(); swings.push([what, l.gap, l.jump, l.jumped, l.panel, l.wide]); }
    check('with pictures in sight at the end, the conversation stays there as the panel closes and opens ten times', near.gap < 2 && swings.length === 20 && swings.every(([what, gap, jump, jumped, panel, wide]) => gap < 2 && !jump && jumped === 0 && panel === (what === 'closed' ? 'closed' : 'open') && (what === 'closed') === (wide > first.wide + 100)), swings);
    // One gentle notch as the panel opens may be undone; the next one, after it, is not.
    await close(); await look(); await mouse('mouseMoved', x, y);
    await Promise.all([ev(() => document.querySelector('.bot-pill').click()), wait(33).then(() => page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -40 }))]);
    const notch = await look(); await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -40 }); await wait(400);
    const next = await look();
    check('one gentle turn of the wheel as the panel opens, and one after it: the last one goes up', notch.panel === 'open' && next.gap >= notch.gap + 38 && next.jump, { notch, next });

    // A button pressed in the conversation while the message box has the focus, held longer than a hand counts, then a drag up as
    // the answer grows: they go up. Let go of, and the same with no hand: the end is kept. (Both in one go, before the word of it.)
    // It shows that the page's own listeners hear the press and its end, whatever loses the focus. It does not show a person's drag:
    // the step up is made by script, in the same go as the growth, since no real drag can be timed to one frame.
    await load(1040);
    const dragUp = () => ev(() => { const el = document.querySelector('.transcript'); el.scrollTop -= 60; [...el.querySelectorAll('[data-key]')].at(-1).style.paddingBottom = '40px'; void el.scrollHeight; });
    const focused = await ev(() => { const p = document.querySelector('[role=textbox][aria-label=Prompt]'); p.focus(); return document.activeElement === p; });
    await mouse('mouseMoved', x, y); await button('mousePressed', x, y); await wait(600);
    const lost = await ev(() => document.activeElement !== document.querySelector('[role=textbox][aria-label=Prompt]'));
    await dragUp(); await wait(400); const heldUp = await look(); await button('mouseReleased', x, y);
    await load(1040); await mouse('mouseMoved', x, y); await button('mousePressed', x, y); await button('mouseReleased', x, y); await wait(600);
    await dragUp(); await wait(400); const after = await look();
    check('a button held in the conversation is a hand until it is let go, also when the press takes the focus from the message box', focused && lost && heldUp.gap > 90 && heldUp.jump && after.gap < 2 && !after.jump, { focused, lost, heldUp, after });

    // Back at the end after the conversation has grown, by hand and by Jump to latest, one step up is a step up.
    const wheel = (deltaY) => page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
    const gapNow = () => ev(() => { const el = document.querySelector('.transcript'); return Math.round(el.scrollHeight - el.scrollTop - el.clientHeight); });
    const again = [];
    for (const how of ['by hand', 'Jump to latest, reduced motion']) {
      await motion(how === 'by hand' ? 'no-preference' : 'reduce'); await load(1040); await mouse('mouseMoved', x, y);
      await wheel(-600); await until(async () => (await gapNow()) > 400, 3000, 'the wheel up').catch(() => {});
      await ev(() => { for (let n = 0; n < 8; n++) window.__grow(); }); const grown = await look();
      if (how === 'by hand') await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight; }); else { await click('button[aria-label="Jump to latest"]'); await mouse('mouseMoved', x, y); }
      const back = await look();
      await wheel(-120); await wait(500); again.push([how, grown, back, await look()]);
    }
    await motion('no-preference');
    check('back at the end after the conversation has grown, by hand and by Jump to latest, one step up is not undone', again.every(([, grown, back, l]) => grown.gap > 750 && back.gap < 2 && !back.jump && Math.abs(l.gap - 120) <= 2 && l.jump), again);

    // Up in the middle of Jump to latest, by the wheel and by Page Up, past where the end was before the conversation grew: they
    // stay about where they turned. `left`: how far the end was from the old one, `mid`: how far was left as the page heard it,
    // `turned`: three frames later. One so near the end by then that it says nothing is tried again, four times at most.
    const heard = async () => { await until(() => ev(() => window.__turned !== null), 4000, 'three frames after the hand').catch(() => {}); return ev(() => ({ mid: window.__mid, turned: window.__turned, on: window.__on })); };
    const turns = {}, inside = (t) => t?.mid > 300 && t.mid < t.left - 50 && t.turned > 300;
    for (const way of ['the wheel', 'Page Up']) for (let n = 1; n <= 4 && !inside(turns[way]); n++) {
      await load(1040); await mouse('mouseMoved', x, y);
      await wheel(-600); await until(async () => (await gapNow()) > 400, 3000, 'the wheel up').catch(() => {}); await look();
      const left = await ev(() => { const el = document.querySelector('.transcript'), high = el.scrollHeight; for (let k = 0; k < 60; k++) window.__grow(); return el.scrollHeight - high; }); await look();
      await ev((left) => new Promise((ok) => {
        const el = document.querySelector('.transcript'), gap = () => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight), t0 = performance.now(); window.__watch(['wheel', 'keydown']);
        el.focus({ preventScroll: true }); document.querySelector('button[aria-label="Jump to latest"]').click();
        const frame = () => (gap() < left - 100 || performance.now() - t0 > 3000 ? ok() : requestAnimationFrame(frame)); requestAnimationFrame(frame);
      }), left);
      if (way === 'the wheel') await wheel(-120); else for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'PageUp', code: 'PageUp', windowsVirtualKeyCode: 33 });
      await wait(1200); turns[way] = { tries: n, before: turns[way], left, ...(await heard()), after: await look() };
    }
    check('going up in the middle of Jump to latest, by the wheel and by Page Up, stops it there, not at the end', Object.values(turns).every((t) => inside(t) && t.after.gap >= t.turned - 60 && t.after.jump), turns);

    // In the middle of Jump to latest, as above. `on`: what the second touch met. More is left than Space goes down, so that a jump
    // stopped by it would not be at the end by itself. The step up without a hand is a long one: the browser goes on down while the
    // page takes it, and where it has gone further than the step, nothing has gone up (scroll-end.test.mjs); then it is tried again.
    const key = async (shift) => { const more = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, modifiers: shift ? 8 : 0 }; await page.send('Input.dispatchKeyEvent', { type: 'keyDown', text: ' ', ...more }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...more }); };
    const touch = (type, at) => page.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
    const HANDS = {
      'a second tap': { fingers: true, hand: async (at) => { await touch('touchStart', at); await touch('touchEnd'); } },
      'a finger that moves': { fingers: true, stays: true, stop: 'touchmove', hand: async (at) => { await touch('touchStart', at); for (let n = 1; n <= 6; n++) await touch('touchMove', [at[0], at[1] + n * 12]); await touch('touchEnd'); } },
      Space: { hand: () => key(false) }, 'Shift and Space': { stays: true, hand: () => key(true) },
      'a wheel spinning down': { hand: async () => { for (const by of [4, 4, -2, 4, 4, -2, 4]) await wheel(by); } },
      'up without a hand': { stays: true, up: true, hand: () => ev(() => { window.__heard(); document.querySelector('.transcript').scrollTop -= 1500; }) },
    };
    const midway = {}, met = (what) => { const t = midway[what], { stays, up } = HANDS[what]; return stays ? inside(t) && (!up || t.turned > t.mid) : t?.mid > 1000 && t.mid < t.left - 50; };
    for (const [what, { fingers, stays, stop = 'touchstart', hand }] of Object.entries(HANDS)) for (let n = 1; n <= 4 && !met(what); n++) {
      await load(1040); await mouse('mouseMoved', x, y);
      await wheel(-600); await until(async () => (await gapNow()) > 400, 3000, 'the wheel up').catch(() => {}); await look();
      const left = await ev(() => { const el = document.querySelector('.transcript'), high = el.scrollHeight; for (let k = 0; k < 90; k++) window.__grow(); return el.scrollHeight - high; }); await look();
      const at = await middle('button[aria-label="Jump to latest"]');
      if (fingers) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      try {
        await ev((left, stop) => new Promise((ok) => {
          const el = document.querySelector('.transcript'), gap = () => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight), t0 = performance.now(); window.__watch(['wheel', 'keydown', stop]);
          el.focus({ preventScroll: true }); document.querySelector('button[aria-label="Jump to latest"]').click();
          const frame = () => (gap() < left - 100 || performance.now() - t0 > 3000 ? ok() : requestAnimationFrame(frame)); requestAnimationFrame(frame);
        }), left, stop);
        await hand(at);
        // Time enough for the page to go to the end after all; and one that does is waited for.
        await wait(1800); if (!stays) await until(async () => (await gapNow()) < 2, 4000, 'the end').catch(() => {});
        midway[what] = { tries: n, before: midway[what], left, ...(await heard()), after: await look() };
        midway[what].held = met(what) && (stays ? midway[what].after.gap > 300 && midway[what].after.gap >= midway[what].turned - 60 && midway[what].after.jump : midway[what].after.gap < 2 && !midway[what].after.jump);
      } finally { if (fingers) await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {}); }
    }
    // How far the browser went on between the hand and three frames later: a drift on a busy machine is seen in a green run too.
    console.log(`  · info (not gated): left as the hand came and three frames later, in the middle of Jump to latest: ${Object.entries({ ...turns, ...midway }).map(([what, t]) => `${what} ${t.mid} ${t.turned}${t.tries > 1 ? ` (try ${t.tries})` : ''}`).join(', ')}`);
    const held = (stays) => Object.keys(HANDS).filter((what) => !!HANDS[what].stays === stays).every((what) => midway[what]?.held);
    check('in the middle of Jump to latest, a second tap, Space and a wheel spinning down with small steps up in it still come to the end', held(false), midway);
    check('in the middle of Jump to latest, a finger that moves, Shift with Space and a move up without a hand stop it', held(true), midway);

    // Scrolled up, and a message of their own within 100 ms, with the panel still and as it moves: the message is in sight on
    // the very next frame, and the conversation stands at its end.
    const own = async (slide) => {
      await load(1040); await mouse('mouseMoved', x, y);
      const seen = await ev((slide) => new Promise((done) => {
        const el = document.querySelector('.transcript'); el.scrollTop -= 900;
        requestAnimationFrame(() => {
          if (slide) document.querySelector('aside.details button[aria-label="Close"]').click();
          setTimeout(() => { window.__send(); requestAnimationFrame(() => { const r = [...el.querySelectorAll('[data-key]')].at(-1).getBoundingClientRect(), b = el.getBoundingClientRect(); done({ words: r.height > 0, inside: r.bottom <= b.bottom && r.top >= b.top }); }); }, 60);
        });
      }), slide);
      return { ...seen, after: await look() };
    };
    const sent = { still: await own(false), moving: await own(true) };
    check('a message sent within 100 ms of scrolling up is in sight on the next frame, at the end, with the panel still and moving', Object.values(sent).every((l) => l.words && l.inside && l.after.gap < 2 && !l.after.jump), sent);

    // At the end, an answer being written, and a hand on something else: the wheel in the question's own box, and sideways in
    // the code box. The box moves, the conversation does not, and the end is still followed.
    const ours = await load(1040, true);
    precondition('an answer with a wide code box and a question with a long detail stand at the end', ours.gap < 2 && !ours.jump && (await ev(() => { const d = document.querySelector('.ask-detail'), c = [...document.querySelectorAll('.bubble-text pre')].at(-1); d.scrollTop = d.scrollHeight; return d.scrollTop > 400 && c.scrollWidth > c.clientWidth + 200; })), ours);
    const inner = () => ev(() => ({ detail: document.querySelector('.ask-detail').scrollTop, code: [...document.querySelectorAll('.bubble-text pre')].at(-1).scrollLeft, high: document.querySelector('.transcript').scrollHeight }));
    const was = await inner();
    const nudge = async (sel, deltaX, deltaY) => { const [a, b] = await ev((sel) => { const r = [...document.querySelectorAll(sel)].at(-1).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel); await mouse('mouseMoved', a, b); await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: a, y: b, deltaX, deltaY }); };
    for (let n = 0; n < 4; n++) { await nudge('.bubble-text pre', 40, 0); await ev(() => window.__grow()); }
    await wait(700); // the browser gives a run of wheel events to the box it began in: this ends the run
    for (let n = 0; n < 4; n++) { await nudge('.ask-detail', 0, -20); await ev(() => window.__grow()); }
    await wait(700);
    const wrote = { ...(await look()), was, now: await inner() };
    check('a wheel in a box of its own and sideways, while an answer grows, does not let go of the end', wrote.gap < 2 && !wrote.jump && wrote.jumped === 0 && wrote.now.detail < was.detail - 40 && wrote.now.code > was.code + 40 && wrote.now.high > was.high + 100, wrote);
    // The very order that let go: we follow the answer, a hand moves nothing, the answer grows on, and only then the browser
    // tells of our own scroll. All in one go, so no machine's pace decides it.
    await ev(() => { const el = document.querySelector('.transcript'); window.__grow(); el.dispatchEvent(new WheelEvent('wheel', { deltaY: -30, bubbles: true })); window.__grow(); });
    await wait(500);
    const late = await look();
    await Promise.all([ev(() => document.querySelector('aside.details button[aria-label="Close"]').click()), ...Array.from({ length: 6 }, () => nudge('.ask-detail', 0, -10))]);
    await wait(500);
    const slid = await look();
    check('nor does a hand that moves nothing between our own scroll and the browser\'s word of it, nor one in a box as the panel closes', late.gap < 2 && !late.jump && slid.panel === 'closed' && slid.gap < 2 && !slid.jump && slid.jumped === 0, { late, slid });
  } finally {
    await motion('').catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
