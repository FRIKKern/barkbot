// Trial, not for merge: the rule on main's own Transcript.tsx and on an earlier attempt, TranscriptEarlier.tsx. Both are judged.
// A conversation that stands at its end still does when the panel closes or opens, when its edge is dragged, when the
// window changes size, when something above grows late and when the message box grows. Before, closing the panel left it
// 23 above the end with Jump to latest up: pictures grow with the column, and the scroll event of our own last step came
// a frame late, when the end had already moved on, and was taken for a person scrolling up.
// Only a move lets go of the end: a wheel in a box of its own or sideways, while an answer grows, does not.
// One who has scrolled up keeps their message through the same, also one who scrolls up just as the panel starts to
// move, however long the frame then takes. A message they send brings them to the end at once.
// Held on the real Shell and Transcript with made-up messages, drawn on the dev server's page by its own React, with the
// panel's own motion. No server and no bot. Read when nothing slides; `jumped` counts frames that drew Jump to latest.
export async function panelBottom(all) {
  for (const [name, file] of [['main', 'Transcript'], ['earlier', 'TranscriptEarlier']]) {
    const check = (rule, ok, detail) => {
      console.log(`  = ${name} ${ok ? 'holds' : 'DOES NOT HOLD'}: ${rule.slice(0, 80)}`);
      if (Array.isArray(detail) && detail[0]?.[1]?.frames !== undefined) for (const [c, l] of detail) console.log(`    = ${name} ${c} message ${l.row} moved ${l.far} frames ${l.frames} heard ${l.heard} gap ${l.after.gap} jump ${l.after.jump}`);
      all.check(`${name}: ${rule}`, ok, detail);
    };
    try { await one({ ...all, check, file }); } catch (e) { console.log(`  = ${name} stopped: ${e.message.slice(0, 300)}`); all.check(`${name}: the rule ran to its end`, false, e.message.slice(0, 300)); }
  }
}
async function one({ file, check, precondition, ev, open, base, page, mouse, until, wait, windowFocus }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const middle = (sel) => ev((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const button = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more });
  const click = async (sel) => { const [x, y] = await middle(sel); await mouse('mouseMoved', x, y); await button('mousePressed', x, y); await button('mouseReleased', x, y); };
  // Nothing slides, and two frames more: the last scroll event has come.
  const still = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok)), end = performance.now() + 4000;
    do { await frame(); await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
  });
  const look = async () => {
    await still();
    return ev(() => {
      const el = document.querySelector('.transcript'), top = el.getBoundingClientRect().top;
      const row = [...el.querySelectorAll('[data-key]')].find((r) => r.getBoundingClientRect().bottom > top), at = row?.getBoundingClientRect();
      return { gap: Math.round((el.scrollHeight - el.scrollTop - el.clientHeight) * 10) / 10, wide: el.clientWidth, high: el.clientHeight, jump: !!document.querySelector('button[aria-label="Jump to latest"]'), jumped: window.__jumped, panel: document.querySelector('.app').dataset.panel, row: row?.dataset.key ?? null, offset: at ? Math.round((at.top - top) * 10) / 10 : null };
    });
  };
  const load = async (width, asks = false) => {
    await size(width, 760);
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await ev(async ({ asks, file }) => {
      const [src, { Shell }, { Transcript }, { oracle }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import('/src/components/Shell.tsx'), await import(`/src/components/${file}.tsx`), await import('/src/gate/scenes/oracle.ts')];
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client'), { flushSync } = await dep('react-dom');
      const at = '2026-12-22T04:00:00.000Z', long = 'A made-up message with words enough to wrap at any width the column can have, so that its height changes as the panel slides and the window is drawn wider or narrower. '.repeat(3);
      const bubbles = Array.from({ length: 24 }, (_, i) => ({ key: `m${i}`, role: i % 2 ? 'assistant' : 'user', text: i % 2 ? long : `Question ${i}`, at, ...(i % 8 === 4 && { images: [`a${i}`, `b${i}`, `c${i}`] }) }));
      // An answer being written, with a wide code box in it, and a question whose detail scrolls in its own box.
      const code = `Words first.\n\n\`\`\`\n${'a long line of code '.repeat(20)}\n\`\`\`\n\n`, ask = asks ? { id: 'q1', what: 'run a made-up command', detail: 'a made-up line\n'.repeat(70), answering: null } : null;
      if (asks) bubbles.at(-1).text = code;
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }); c.getContext('2d').fillRect(0, 0, 64, 64);
      const picture = c.toDataURL('image/png');
      document.body.innerHTML = '<div id="live"></div>';
      const root = createRoot(document.getElementById('live')), draw = () => root.render(jsxDEV(Shell, { scene: oracle, transcript: jsxDEV(Transcript, { bot: 'Oracle', startedAt: null, bubbles: [...bubbles], picture: () => picture, working: null, ask, error: null, of: { botId: 'Oracle', hostId: 'host' }, place: 'panel-bottom' }) }));
      draw();
      window.__send = () => { bubbles.push({ key: `local-${bubbles.length}`, role: 'user', text: 'My own words, just sent', at }); flushSync(draw); };
      window.__grow = () => { bubbles[23] = { ...bubbles[23], text: `${bubbles[23].text}More words.\n\n` }; flushSync(draw); };
      window.__jumped = 0;
      const frame = () => { if (document.querySelector('button[aria-label="Jump to latest"]')) window.__jumped++; requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    }, { asks, file });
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
    const end = [];
    for (const [what, change] of CHANGES) { await change(); end.push([what, await look()]); }
    await ev(() => { document.querySelector('.transcript [data-key]').style.paddingBottom = '140px'; });
    end.push(['something above grown late', await look()]);
    const wide = (l) => Object.fromEntries(l)['the panel closed'].wide - first.wide;
    check('at its end, the conversation stays there through each change, and Jump to latest is not drawn on any frame', wide(end) > 100 && end.every(([, l]) => l.gap < 2 && !l.jump) && end.at(-1)[1].jumped === 0, end);

    await load(1040);
    const [x, y] = await middle('.transcript');
    await mouse('mouseMoved', x, y); await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -900 });
    await until(async () => (await look()).gap > 800, 3000, 'the wheel to be heard').catch(() => {});
    const up = await look(), away = [];
    for (const [what, change] of CHANGES) { await change(); away.push([what, await look()]); }
    const back = away.find(([what]) => what === 'the window as it was')[1];
    check('scrolled up, the message at the top is the same one through each change, and at the same place once the width is as it was', up.gap > 800 && up.jump && away.every(([, l]) => l.row === up.row && l.gap > 100) && Math.abs(back.offset - up.offset) <= 3, { up, away });

    // A scroll up as the panel moves. It is made between two frames, as the browser's own are, so the page hears of it first
    // thing in the next; `ms` after the press, 0 in the same frame. Then the first message wholly in sight is followed on
    // every frame until all stands still: the one over it, cut by the edge, may change height, a line or two, no more.
    // `wheel`: a real one, sent `ms` after the press is asked for; `heard` is when the page got it, counted from the press.
    // `long`: the frame after takes 150 ms, so the whole new wrap comes in one step, as on a slow machine.
    const START = { closes: 'aside.details button[aria-label="Close"]', opens: '.bot-pill' };
    const upAs = async ({ way = 'closes', ms = 0, by = 600, from = 0, long = false, wheel = false }) => {
      await load(1040); await mouse('mouseMoved', x, y);
      if (way === 'opens') { await close(); await look(); await mouse('mouseMoved', x, y); }
      if (from) { await ev((from) => { document.querySelector('.transcript').scrollTop -= from; }, from); await look(); }
      const followed = ev(({ press, ms, by, long, wheel }) => new Promise((done) => {
        const el = document.querySelector('.transcript'), top = () => el.getBoundingClientRect().top, whole = () => [...el.querySelectorAll('[data-key]')].find((r) => r.getBoundingClientRect().top >= top());
        const at = (r) => Math.round(r.getBoundingClientRect().top - top()), t0 = performance.now(); let row = null, first = 0, far = 0, frames = 0, quiet = 0, made = false;
        // Not one of our own steps to the end: theirs, which leaves the end behind.
        const pick = () => { if (made && !row && el.scrollHeight - el.scrollTop - el.clientHeight > 100) { row = whole(); first = at(row); } };
        let pressed = 0, heard = null;
        el.addEventListener('wheel', () => { made = true; heard ??= Math.round(performance.now() - pressed); }, { capture: true, passive: true });
        el.addEventListener('scroll', pick, { capture: true });
        const scroll = () => { if (!wheel) { made = true; el.scrollTop -= by; } if (long) requestAnimationFrame(() => { const t = performance.now(); while (performance.now() - t < 150); }); };
        requestAnimationFrame(() => { pressed = performance.now(); document.querySelector(press).click(); if (wheel) scroll(); else setTimeout(scroll, ms); });
        const frame = () => {
          pick();
          if (row) { frames++; const off = at(row) - first; if (Math.abs(off) > Math.abs(far)) far = off; }
          quiet = document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running') ? 0 : quiet + 1;
          if ((row && quiet > 5) || performance.now() - t0 > 4000) done({ row: row?.dataset.key ?? null, first, far, frames, heard, panel: document.querySelector('.app').dataset.panel });
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }), { press: START[way], ms, by, long, wheel });
      if (wheel) { if (ms) await wait(ms); await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -by }); }
      return { ...(await followed), after: await look() };
    };
    const ups = [];
    for (const c of [{ ms: 0 }, { ms: 16 }, { ms: 33 }, { ms: 60 }, { ms: 0, long: true }, { ms: 0, from: 1200, by: 200 }, { way: 'opens', ms: 0 }, { way: 'opens', ms: 33 }, { way: 'opens', ms: 0, long: true },
      ...[1, 2, 3].flatMap((time) => [0, 16, 33, 60].map((ms) => ({ ms, wheel: true, time })))]) ups.push([JSON.stringify(c), await upAs(c)]);
    check('one who scrolls up just as the panel starts to close or open keeps their message on every frame: in the same frame, 16, 33 and 60 ms after, with one long frame, from far up, and by the wheel, three times each', ups.every(([c, l]) => l.row && l.frames > 5 && Math.abs(l.far) <= 60 && l.panel === (c.includes('opens') ? 'open' : 'closed') && l.after.jump && l.after.gap > 100), ups);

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
