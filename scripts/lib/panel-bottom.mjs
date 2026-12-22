// A conversation that stands at its end still does when the panel closes or opens, when its edge is dragged, when the
// window changes size, when something above grows late and when the message box grows. Before, closing the panel left it
// 23 above the end with Jump to latest up: pictures grow with the column, and the scroll event of our own last step came
// a frame late, when the end had already moved on, and was taken for a person scrolling up. One who has scrolled up keeps
// the message at the top of the window through the same, and one who scrolls while the panel slides is let go.
// Held on the real Shell and Transcript with made-up messages, drawn on the dev server's page by its own React, with the
// panel's own motion. No server and no bot. Read when nothing slides; `jumped` counts frames that drew Jump to latest.
export async function panelBottom({ check, precondition, ev, open, base, page, mouse, until, wait, windowFocus }) {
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
  const load = async (width) => {
    await size(width, 760);
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await ev(async () => {
      const [src, { Shell }, { Transcript }, { oracle }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import('/src/components/Shell.tsx'), await import('/src/components/Transcript.tsx'), await import('/src/gate/scenes/oracle.ts')];
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client');
      const at = '2026-12-22T04:00:00.000Z', long = 'A made-up message with words enough to wrap at any width the column can have, so that its height changes as the panel slides and the window is drawn wider or narrower. '.repeat(3);
      const bubbles = Array.from({ length: 24 }, (_, i) => ({ key: `m${i}`, role: i % 2 ? 'assistant' : 'user', text: i % 2 ? long : `Question ${i}`, at, ...(i % 8 === 4 && { images: [`a${i}`, `b${i}`, `c${i}`] }) }));
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }); c.getContext('2d').fillRect(0, 0, 64, 64);
      const picture = c.toDataURL('image/png');
      document.body.innerHTML = '<div id="live"></div>';
      createRoot(document.getElementById('live')).render(jsxDEV(Shell, { scene: oracle, transcript: jsxDEV(Transcript, { bot: 'Oracle', startedAt: null, bubbles, picture: () => picture, working: null, error: null, of: { botId: 'Oracle', hostId: 'host' }, place: 'panel-bottom' }) }));
      window.__jumped = 0;
      const frame = () => { if (document.querySelector('button[aria-label="Jump to latest"]')) window.__jumped++; requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    });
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

    // A person's scroll up as the panel slides: once with one turn of the wheel, once in the many small steps of a trackpad.
    // Each goes as far as the same scroll with nothing sliding (the control). Read when the scroll itself stands still.
    const rolled = async (steps, by, slide) => {
      await load(1040); await mouse('mouseMoved', x, y);
      const from = await ev((slide) => {
        const el = document.querySelector('.transcript'), w = window.__roll = { slid: 0, moved: 0, up: 0, back: 0 };
        // Up is what the person asked for; back is any frame that took it away, by the place of the message under the pointer.
        const row = [...el.querySelectorAll('[data-key]')].at(-1);
        let was = row.getBoundingClientRect().bottom;
        const frame = () => { const now = row.getBoundingClientRect().bottom, sliding = document.querySelector('aside.details').getAnimations().some((a) => a.playState === 'running'); if (now > was + 0.5) { w.up += now - was; if (sliding) w.moved++; } if (now < was - 3) w.back += was - now; if (sliding) w.slid++; was = now; requestAnimationFrame(frame); };
        if (slide) document.querySelector('aside.details button[aria-label="Close"]').click();
        requestAnimationFrame(frame);
        return was;
      }, slide);
      await Promise.all(Array.from({ length: steps }, () => page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -by })));
      let was = null;
      await until(async () => { const now = await ev(() => document.querySelector('.transcript').scrollTop), same = now === was; was = now; await wait(150); return same; }, 5000, 'the scroll to stand still').catch(() => {});
      const l = await look();
      return { ...l, ...(await ev(() => window.__roll)), went: Math.round((await ev(() => [...document.querySelectorAll('.transcript [data-key]')].at(-1).getBoundingClientRect().bottom)) - from) };
    };
    for (const [how, steps, by] of [['one turn of the wheel', 1, 500], ['many small steps', 40, 10]]) {
      const still = await rolled(steps, by, false), sliding = await rolled(steps, by, true);
      // The panel's slide widens the column, so pictures below the pointer grow and push the last message further down: never less than asked.
      check(`scrolling up with ${how} while the panel slides goes as far as with it still, and is not pulled back`, still.went >= steps * by * 0.9 && sliding.slid >= 3 && sliding.panel === 'closed' && sliding.gap >= still.gap * 0.9 && sliding.jump, { still, sliding });
    }
  } finally {
    await motion('').catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
