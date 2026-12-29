// In a window under 1072 the panel can be drawn narrower than the width kept for it (styles/base.css --panel: the rail's 88
// and the conversation's 424 come first), so 520 is drawn 388 at 900. The panel's edge (Details.tsx PanelEdge) goes by the
// width drawn: it says it, a drag and the keys start from it and stop at the room there is. Before, they counted from the
// kept width: at 900 a drag of 60 to the right moved nothing, and a screen reader heard 520. Only an edge that moves changes
// the kept width during a drag. A move that rounds to the same width keeps the old choice. When the window shrinks,
// the next move starts from the last pointer position and the new limit, even in the resize callback.
// Under 792, where the panel has less than 280 or is a sheet, no edge is drawn (styles/details.css).
// Controls, as before too: at 1280 the kept width is drawn whole, and at 800 the edge is there.
// Each part opens the page anew with a kept width of its own. A state that does not come in 5 s is `late`, and a red. Where
// nothing should happen, the page's own list of what the edge was given (`watch`) shows that the press, move or key came.
const EDGE = 'aside.details [role=separator]';
const KEY = 'barkbot.details-width';

export async function panelEdgeNarrow({ check, precondition, ev, open, base, until, key, page, bot }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 0, mobile: false });
  let held = null; // where the mouse is down
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : 'left', buttons: type === 'mouseReleased' || (type === 'mouseMoved' && !held) ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 });
  const press = async ([x, y]) => { await button('mouseMoved', x, y); held = [x, y]; await button('mousePressed', x, y); };
  const move = async (x) => { held = [x, held[1]]; await button('mouseMoved', ...held); };
  const release = async () => { await button('mouseReleased', ...held); held = null; };
  const drag = async (at, by) => { await press(at); for (let i = 1; i <= 10; i++) await move(at[0] + (by * i) / 10); await release(); };

  const look = () => ev((sel, k) => {
    const panel = document.querySelector('aside.details'), edge = document.querySelector(sel), pill = document.querySelector('.bot-pill')?.getBoundingClientRect();
    const r = panel.getBoundingClientRect(), at = [r.left + 4, innerHeight / 2], under = document.elementFromPoint(...at);
    return {
      window: innerWidth, open: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') === 'true',
      drawn: Math.round(r.width * 10) / 10, slides: panel.getAnimations().some((a) => a.playState !== 'finished'),
      now: edge ? Number(edge.getAttribute('aria-valuenow')) : null, max: edge ? Number(edge.getAttribute('aria-valuemax')) : null,
      kept: localStorage.getItem(k), focused: !!edge && document.activeElement === edge,
      // The edge as a person meets it: drawn at all, and what the pointer finds at the panel's left.
      edge: (edge?.getClientRects().length ?? 0) > 0, onEdge: !!edge && under === edge, inPanel: panel.contains(under), at,
      pill: pill ? [pill.x + pill.width / 2, pill.y + pill.height / 2] : null,
    };
  }, EDGE, KEY);
  // The page as it is once `want` holds and nothing slides; a wait that runs out says so in `late`, which every use asks for.
  const reach = async (want, what) => {
    let l = null, late = null;
    try { await until(async () => { l = await look(); return !l.slides && want(l); }, 5000, what); } catch (e) { late = e.message; }
    return { ...l, late };
  };
  const is = (width) => (l) => l.drawn === width && l.now === width;
  const good = (l, width) => !l.late && is(width)(l) && l.kept === String(width);
  // The page opened at `window` with `kept` in this browser, the panel drawn `drawn` wide and its edge under the pointer.
  const begin = async (window, kept, drawn) => {
    await size(window);
    await ev((k, v) => localStorage.setItem(k, v), KEY, String(kept));
    await open(`${base}/?bot=${bot.id}`);
    const l = await reach((s) => s.window === window && s.open && s.drawn === drawn, `the panel ${drawn} wide at ${window}`);
    precondition(`${bot.name}'s live page at ${window} wide, ${kept} kept, the panel open and drawn ${drawn}, its edge under the pointer`, !l.late && l.onEdge && l.kept === String(kept), l);
    return l;
  };
  // What the page gives the edge from here on, noted at the window once the app has had it (`taken`: the app took it). The
  // list starts empty, so nothing from before stands for what comes; a new page has none.
  const watch = () => ev((sel) => {
    const edge = document.querySelector(sel), got = (window.__edgeGot = []);
    window.__edgeWatch?.abort();
    window.__edgeWatch = new AbortController();
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'keydown']) addEventListener(type, (e) => got.push({ type, x: e.clientX, key: e.key, down: e.buttons === 1, edge: e.target === edge, taken: e.defaultPrevented, id: e.pointerId, trusted: e.isTrusted }), { signal: window.__edgeWatch.signal });
  }, EDGE);
  const arrived = async (what, want) => {
    let got = [], late = null;
    try { await until(async () => { got = await ev(() => window.__edgeGot); return got.some((e) => e.edge && want(e)); }, 5000, what); } catch (e) { late = e.message; }
    precondition(`the page gave the edge ${what}`, !late, { late, got });
  };
  const pressed = (e) => e.type === 'pointerdown' && e.taken, letGo = (e) => e.type === 'pointerup';
  const moved = (x) => (e) => e.type === 'pointermove' && e.down && e.x === x;
  const focus = async () => {
    await ev((sel) => document.querySelector(sel).focus(), EDGE);
    const l = await look();
    precondition("the keyboard is on the panel's edge", l.focused, l);
  };

  // The next mutation's old value is this mutation's result. Only the last needs a read from the edge.
  const listen = () => ev((sel) => {
    const edge = document.querySelector(sel), heard = (window.__edgeSaid = []);
    window.__edgeSees?.disconnect();
    window.__edgeSees = new MutationObserver((records) => {
      for (const [i, record] of records.entries()) {
        const value = i + 1 < records.length ? records[i + 1].oldValue : edge.getAttribute('aria-valuenow');
        heard.push({ from: Number(record.oldValue), to: Number(value) });
      }
    });
    window.__edgeSees.observe(edge, { attributeFilter: ['aria-valuenow'], attributeOldValue: true });
  }, EDGE);
  // A real press and first move, then one synthetic move on the captured edge inside resize, before React
  // can render the new limit. Shell writes storage synchronously. The ordinary driver drags below stay separate.
  const duringResize = async (target, by, expected) => {
    const start = await begin(900, 388, 388), x = start.at[0] + 10;
    await watch();
    await press(start.at);
    await arrived('the press before resizing to ' + target, (e) => e.trusted && pressed(e));
    await move(x);
    await arrived('the first held move before resizing to ' + target, (e) => e.trusted && moved(x)(e));
    const ready = await reach((l) => is(378)(l) && l.max === 388, '378 before resizing to ' + target);
    precondition('the drag starts at 900 and has moved 10 to 378', good(ready, 378) && ready.window === 900, ready);
    if (target === 850) await listen();
    await ev((sel, k, width, at, y) => {
      const edge = document.querySelector(sel), got = window.__edgeGot;
      const { id } = got.find((e) => e.trusted && e.edge && e.type === 'pointerdown' && e.taken);
      got.length = 0;
      window.__edgeResize = null;
      addEventListener('resize', () => {
        if (innerWidth !== width || window.__edgeResize) return;
        const before = localStorage.getItem(k), said = edge.getAttribute('aria-valuenow'), max = edge.getAttribute('aria-valuemax');
        const captured = edge.hasPointerCapture(id);
        edge.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: id, pointerType: 'mouse', isPrimary: true, buttons: 1, clientX: at, clientY: y }));
        window.__edgeResize = { before, said, max, captured, after: localStorage.getItem(k) };
      }, { capture: true, signal: window.__edgeWatch.signal });
    }, EDGE, KEY, target, x + by, start.at[1]);
    await size(target);
    await arrived('the move inside resize to ' + target, (e) => !e.trusted && moved(x + by)(e));
    const event = await ev(() => window.__edgeResize);
    precondition('the captured move came before the edge updated its limit', event?.captured && event.before === '378' && event.said === '378' && event.max === '388', event);
    const end = await reach((l) => l.window === target && (target === 850 ? is(expected)(l) && l.max === 338 : !l.open && l.drawn === 0), 'the panel after resizing to ' + target);
    await release();
    await arrived('the release after resizing to ' + target, letGo);
    const heard = target === 850 ? await ev(() => window.__edgeSaid) : null;
    await size(1280);
    const wide = await reach((l) => l.window === 1280 && l.open && is(expected)(l), 'the panel back at ' + expected);
    // React may show the new limit before the move, or commit both together. No overshoot in either order.
    const path = target === 700 || (heard.length > 0 && heard.at(-1).to === 318 &&
      heard.every(({ from, to }, i) => from === (i ? heard[i - 1].to : 378) && (to === 318 || (from === 378 && to === 338))));
    check(`a held move of ${by} inside resize to ${target} leaves ${expected} kept at once and when wide again`,
      event.after === String(expected) && !end.late && end.kept === String(expected) && path && good(wide, expected), { event, end, heard, wide });
  };

  let original;
  try {
    await size(1280);
    await open(`${base}/?bot=${bot.id}`); // the app's own page first: its storage is the one written below
    original = await ev((k) => localStorage.getItem(k), KEY);

    await begin(900, 520, 388);
    const said = await reach((l) => l.now === 388 && l.max === 388, 'the edge saying 388');
    check('at 900 wide a panel kept at 520 is drawn 388, and its edge says 388 of at most 388; 520 is still kept', !said.late && said.drawn === 388 && said.kept === '520', said);
    await size(1280);
    const wide = await reach((l) => l.window === 1280 && is(520)(l), 'the panel at 520 again');
    check('control: the window made 1280 wide gives the panel its 520 back, said as 520 of at most 560', good(wide, 520) && wide.max === 560, wide);

    const stuck = await begin(900, 520, 388);
    await drag(stuck.at, 60);
    const gave = await reach(is(328), 'the panel at 328');
    check('at 900, with 520 kept, the edge dragged 60 to the right makes the panel 328, said and kept', good(gave, 328), gave);

    const small = await begin(900, 340, 340); // not 320, which is drawn before the page has read what is kept
    await drag(small.at, -200);
    const full = await reach(is(388), 'the panel at 388');
    precondition('the edge is under the pointer again, at the panel drawn 388', full.drawn === 388 && full.onEdge, full);
    await drag(full.at, 60);
    const back = await reach(is(328), 'the panel at 328');
    check('at 900 the edge dragged 200 to the left stops at 388, said and kept, and 60 back to the right makes it 328', good(full, 388) && good(back, 328), { full, back });

    await begin(900, 520, 388);
    await focus();
    const keys = [];
    for (const [k, from, width] of [['ArrowRight', 388, 372], ['Home', 372, 280], ['ArrowLeft', 280, 296], ['End', 296, 388]]) {
      const before = await look(); // the focus and the width it starts from, asked for in the check: a wrong one is the edge's own fault
      await key(k);
      keys.push({ k, from, width, before, after: await reach(is(width), `the panel at ${width} by ${k}`) });
    }
    check('at 900, from 388, Right gives 372, Home 280, Left 296 and End 388, each from the width before it with the focus on the edge, each said and kept', keys.length === 4 && keys.every(({ from, width, before, after }) => before.focused && is(from)(before) && good(after, width)), keys);

    // Nothing moves, so nothing is kept: the press and each key are seen to come, and it is read after each and in the window made wide.
    const limit = await begin(900, 520, 388);
    const still = (l) => l.drawn === 388 && l.kept === '520';
    await watch();
    await press(limit.at);
    await arrived('the press at its limit', pressed);
    await release();
    await arrived('the hand let go', letGo);
    await focus();
    const idle = [];
    for (const k of ['ArrowLeft', 'End']) {
      const before = await look();
      await watch();
      await key(k);
      await arrived(k, (e) => e.type === 'keydown' && e.key === k && e.taken);
      idle.push({ k, before, after: await look() });
    }
    await size(1280);
    const whole = await reach((l) => l.window === 1280 && is(520)(l), 'the panel at 520 again');
    check('at 900, the edge at its limit pressed without a move, then Left and End with the focus on it, which move nothing: 520 is kept through each, and made 1280 wide the panel has it back', idle.length === 2 && idle.every(({ before, after }) => before.focused && still(before) && still(after)) && good(whole, 520), { idle, whole });

    // A held move too small to see: 387.75 is drawn as 388, so it is no new width.
    const hair = await begin(900, 520, 388), bit = hair.at[0] + 0.25;
    await watch();
    await press(hair.at);
    await arrived('the press before the small move', pressed);
    const hairBefore = await look();
    await move(bit);
    await arrived('the held move of a quarter of a pixel', moved(bit));
    const hairAfter = await look();
    await release();
    await arrived('the hand let go after the small move', letGo);
    await size(1280);
    const unhurt = await reach((l) => l.window === 1280 && is(520)(l), 'the panel at 520 again');
    check('at 900, the edge dragged a quarter of a pixel, which moves nothing on the screen: 520 is still kept, and made 1280 wide the panel has it back', still(hairBefore) && still(hairAfter) && good(unhurt, 520), { hairBefore, hairAfter, unhurt });

    const start = await begin(900, 388, 388), x = start.at[0];
    await press(start.at); await move(x + 10);
    const going = await reach(is(378), 'the panel at 378');
    precondition('the edge is held, and followed the pointer 10 to 378', good(going, 378), going);
    await size(850);
    const less = await reach((l) => l.window === 850 && l.drawn === 338, 'the panel at 338');
    precondition('the window made 850 wide draws the panel 338, and 378 is still kept', !less.late && less.kept === '378', less);
    const told = await reach(is(338), 'the edge saying 338');
    check('the window made 850 wide in the middle of a drag: the panel is 338, and the edge says so', !told.late && told.kept === '378', told);
    // Every width the edge says from here on, so that one that comes and goes is seen too.
    await listen();
    await watch();
    await move(x + 30); // one move, 20 on from where the hand was when the window changed
    await arrived('that one held move at 850', moved(x + 30));
    const on = await reach(is(318), 'the panel at 318');
    const heard = await ev(() => window.__edgeSaid);
    check('control: after the edge says 338, the first move of 20 to the right makes the panel 318, said and kept, with no other width on the way', good(on, 318) && heard.length > 0 && heard.every(({ from, to }, i) => from === (i ? 318 : 338) && to === 318), { on, heard });
    await release();

    // A drag of its own: the window so small that the panel goes while the mouse is down, a move there, and the hand let go.
    const last = await begin(900, 388, 388), far = last.at[0] + 61;
    await press(last.at); await move(last.at[0] + 10);
    const seen = await reach(is(378), 'the panel at 378');
    precondition('the edge is held again, and followed the pointer 10 to 378', good(seen, 378), seen);
    await size(700);
    const gone = await reach((l) => l.window === 700 && !l.open && l.drawn === 0, 'the panel gone at 700');
    precondition('at 700 the panel is gone, and 378 is still kept', !gone.late && gone.kept === '378', gone);
    await watch();
    await move(far);
    await arrived('the held move at 700, where the panel is gone', moved(far));
    const past = await look();
    await release();
    await arrived('the hand let go at 700', letGo);
    await size(1280);
    const after = await reach((l) => l.window === 1280 && l.open && is(378)(l), 'the panel at 378 again');
    check('a held move of 51 in a window so small that the panel is gone changes nothing: 378 is kept before and after it, and at 1280 the panel is 378, as it was last seen', past.kept === gone.kept && good(after, 378), { gone, past, after });

    await duringResize(850, 20, 318);
    await duringResize(700, 51, 378);

    // No edge where nothing can move: at 791 the panel is opened by its name, 279 wide; at 390 it is a sheet.
    await begin(1280, 520, 520);
    await size(791);
    const shut = await reach((l) => l.window === 791 && !l.open && l.drawn === 0, 'no panel at 791');
    precondition('at 791 the panel is closed, and the name that opens it is there', !shut.late && !!shut.pill, shut);
    await press(shut.pill); await release();
    const none = [];
    for (const [window, width] of [[791, 279], [390, 390]]) {
      await size(window);
      const l = await reach((s) => s.window === window && s.open && s.drawn === width, `the panel ${width} wide at ${window}`);
      precondition(`at ${window} the panel is open and drawn ${width}, under the pointer at its left`, !l.late && l.inPanel, l);
      none.push(l);
    }
    check('at 791 and at 390 the open panel has no edge: none is drawn, and the pointer finds none at its left', none.length === 2 && none.every((l) => !l.edge && !l.onEdge), none);
    await size(800);
    const there = await reach((l) => l.window === 800 && l.open && l.drawn === 288, 'the panel 288 wide at 800');
    check('control: at 800 the panel is 288 wide and has its edge', !there.late && there.edge && there.onEdge, there);
  } finally {
    // Each is put back whatever becomes of the one before it.
    try { if (held) await release(); } finally {
      try {
        if (original !== undefined) await ev((k, value) => {
          window.__edgeSees?.disconnect();
          window.__edgeWatch?.abort();
          for (const n of ['__edgeSees', '__edgeSaid', '__edgeWatch', '__edgeGot', '__edgeResize']) delete window[n];
          if (value === null) localStorage.removeItem(k);
          else localStorage.setItem(k, value);
        }, KEY, original);
      } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
    }
  }
}
