// On a phone the bot list slides in over 0.3 s, and the open bot's tile takes the focus as it starts (rail-phone.mjs). Its
// chat preview was placed where the tile stood then, off the window's left edge, and stayed there: half over the list,
// half out of sight. Now the card follows its tile (tips.tsx useHover), so once all stands still it is 8 right of the
// tile and centred on it, whole and 8 inside the window: at 390 by keyboard and by a pointer that is there before the
// tile is, and at 320, where it is narrower than its 260. Control: at 1040, with no slide, it stands there too.
// Following never brings a card back (hints.mjs has the same for a hint): after a press on the bot, or a window left, a
// scroll leaves it away; a list opened by touch shows none. A new window size takes the card away. So does a bot whose
// middle is scrolled out of the list, not one with only an edge out; and Up and Down, which scroll the list just after the focus has moved, bring
// up the card of every bot they end on. And the list closed by Escape takes the card of the bot under the pointer, not
// the focused one, whose card would go with its focus: with a slide and with reduced motion. A hint that waits in the
// list goes the same way.
// Read only when the list has stopped and two readings are the same. The motion is asked for, as hosted Macs ask for
// less and the list then does not slide at all. Nothing under 720 is captured on the oracle.
export async function railCard({ check, precondition, ev, open, base, page, mouse, key, until, wait, windowFocus }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null; };
    const rail = document.querySelector('aside.rail');
    return { w: innerWidth, h: innerHeight, moving: rail.getAnimations().some((a) => a.playState === 'running'), slide: getComputedStyle(rail).transitionDuration, rail: box('aside.rail'), tile: box(".rail .rail-tile[aria-current='page']"), main: box('.rail-main .rail-tile'), focus: document.activeElement?.getAttribute('aria-label') ?? null, card: box('.preview'), of: document.querySelector('.preview-name')?.textContent ?? null };
  });
  const still = async () => {
    let was = null;
    await until(async () => { const now = await look(), same = !now.moving && !!now.card && JSON.stringify(now) === was; was = JSON.stringify(now); return same; }, 5000, 'the list and the card to stand still').catch(() => {});
    return look();
  };
  const beside = (l, tile = l.tile) => !!l.card && !!tile && Math.abs(l.card.left - tile.right - 8) <= 0.5 && Math.abs((l.card.top + l.card.bottom) / 2 - (tile.top + tile.bottom) / 2) <= 0.5
    && l.rail.left === 0 && l.card.top >= 7.5 && l.card.right <= l.w - 7.5 && l.card.bottom <= l.h - 7.5;
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const load = async (w, slide = true) => {
    await size(w, 800);
    await open(`${base}/gate/oracle-hover-bot-tile-2`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('.rail-toggle') && !!document.querySelector(".rail .rail-tile[aria-current='page']")), 15000, 'the oracle scene').catch(() => {});
    await mouse('mouseMoved', w - 20, 600); await ev(() => document.activeElement?.blur()); await wait(200);
    const l = await look();
    precondition(`the scene is up at ${w} with no card, its list ${w < 600 ? `off screen and ${slide ? '' : 'not '}set to slide` : 'on screen'}`, l.w === w && !l.card && (w < 600 ? l.rail.right <= 0 && l.slide.includes('0.3s') === slide : l.rail.left === 0), l);
  };
  const byKey = async () => { await ev(() => document.querySelector('.rail-toggle').focus()); await key('Enter'); return still(); };
  // The pointer opens the list and goes onto the Main Bot as soon as it has come under that point, the list still on its
  // way (near the bot's left edge, which is there from half way); the focus goes to the open bot, another one. A runner
  // that got there after the slide tries again. `during`: the pointer came onto the bot while the list moved.
  const byPointer = async (slide = true) => {
    for (let n = 0; ; n++) {
      const [x, y] = await middle('.rail-toggle'), { main, rail } = await look(), at = [main.left - rail.left + 4, (main.top + main.bottom) / 2];
      await ev(() => { window.__during = null; document.querySelector('.rail-main .rail-tile').addEventListener('pointerenter', () => { window.__during ??= document.querySelector('aside.rail').getAnimations().some((a) => a.playState === 'running'); }); });
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(type, x, y);
      await ev(async ([x, y]) => { const end = performance.now() + 3000; while (performance.now() < end && !document.elementFromPoint(x, y)?.closest('.rail-main .rail-tile')) await new Promise((ok) => requestAnimationFrame(ok)); }, at);
      await mouse('mouseMoved', ...at); await railStill(true);
      const l = { ...(await still()), during: await ev(() => window.__during) };
      if (l.during === slide || n === 4) return l;
      await load(l.w, slide);
    }
  };
  const middle = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const railStill = async (out) => { await until(async () => { const l = await look(); return !l.moving && (out ? l.rail.left === 0 : l.rail.right <= 0); }, 5000, `the list ${out ? 'open' : 'shut'}`).catch(() => {}); };
  // What makes a card follow, with nothing moved: a card that could come back would, within these frames.
  const nudge = async () => { await ev(async () => { for (const type of ['transitionrun', 'scroll']) document.querySelector('.rail-list').dispatchEvent(new Event(type)); for (let i = 0; i < 4; i++) await new Promise((ok) => requestAnimationFrame(ok)); }); await wait(300); return look(); };
  const button = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more });
  await motion('no-preference');
  try {
    await load(1040);
    const t = (await look()).tile;
    await mouse('mouseMoved', (t.left + t.right) / 2, (t.top + t.bottom) / 2);
    const wide = await still();
    check('control: at 1040 the open bot\'s card stands 8 right of its tile, centred on it and 260 wide', beside(wide) && Math.abs(wide.card.right - wide.card.left - 260) <= 0.5, wide);

    await load(390);
    const phone = await byKey();
    check('at 390, the list opened by keyboard: once it stands still the card is beside the focused bot, whole and inside the window', beside(phone) && Math.abs(phone.card.right - phone.card.left - 260) <= 0.5, phone);
    await load(390);
    const pointed = await byPointer();
    check('at 390, the list opened by the pointer, which meets the bot while the list still slides: the card is beside it, whole and inside the window (another bot has the focus)', pointed.during === true && beside(pointed, pointed.main) && !pointed.focus?.startsWith(pointed.of), pointed);
    // The list sliding in under a pointer that does not move is no pointing: not after the press on Bots that opened it, nor
    // where it will put a bot. Opened by keyboard, only the focused bot has a card.
    const cards = () => ev(() => [...document.querySelectorAll('.preview-name')].map((n) => n.textContent));
    await load(390);
    const bots = await middle('.rail-toggle');
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(type, ...bots);
    await until(async () => (await look()).rail.left > -88, 3000, 'the slide to start').catch(() => {}); await railStill(true); await wait(300);
    const pressedBots = { ...(await look()), cards: await cards() };
    await load(390);
    const l0 = await look(), under = [(l0.main.left + l0.main.right) / 2 - l0.rail.left, (l0.main.top + l0.main.bottom) / 2];
    await mouse('mouseMoved', ...under);
    const rested = { ...(await byKey()), cards: await cards(), on: await ev(([x, y]) => document.elementFromPoint(x, y)?.closest('.rail-main .rail-tile') !== null, under) };
    check('the list sliding in under a pointer that does not move brings up no card: not after a press on Bots, nor for the bot that comes under it (control: the focused bot\'s card, by keyboard)', pressedBots.rail.left === 0 && pressedBots.cards.length === 0 && rested.on && rested.cards.length === 1 && beside(rested) && rested.focus?.startsWith(rested.of), { pressedBots, rested });
    await load(320);
    const small = await byKey();
    check('at 320 the card is beside the bot and narrower, so it still ends inside the window', beside(small), small);

    // Held, and let go elsewhere, so the bot is not picked and the list stays open.
    await load(390);
    const up = await byKey(), [x, y] = [(up.tile.left + up.tile.right) / 2, (up.tile.top + up.tile.bottom) / 2];
    await mouse('mouseMoved', x, y); await button('mousePressed', x, y);
    await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
    const held = await nudge();
    await button('mouseMoved', x, 700, { buttons: 1 }); await button('mouseReleased', x, 700);
    check('a press on the bot takes the card away, and a scroll does not bring it back', !!up.card && !held.card && held.rail.left === 0, { up, held });

    await load(390);
    const there = await byKey();
    // A stand-in, as in hints.mjs: a headless Chrome keeps the focus also with focus emulation off. The page is asked what it says.
    await ev(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); });
    await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
    const left = { ...(await nudge()), windowHas: await ev(() => document.hasFocus()) };
    await ev(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); });
    check('a window that loses the focus loses the card, and following does not bring it back', !!there.card && left.windowHas === false && !left.card && left.rail.left === 0, { there, left });

    await load(390);
    const sized = await byKey();
    await size(320, 800); await until(async () => { const l = await look(); return l.w === 320 && !l.card; }, 3000, 'the card to go').catch(() => {});
    const narrow = await nudge();
    check('a new window size takes the card away', !!sized.card && narrow.w === 320 && !narrow.card && narrow.focus === sized.focus, { sized, narrow });

    for (const [value, slide] of [['no-preference', true], ['reduce', false]]) {
      await motion(value); await load(390, slide);
      const over = await byPointer(slide);
      await key('Escape'); await railStill(false);
      await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
      const shut = await look();
      check(`the list closed by Escape, ${slide ? 'sliding out' : 'at once with reduced motion'}, takes the card of the bot under a pointer that has not moved`, beside(over, over.main) && !over.focus?.startsWith(over.of) && shut.rail.right <= 0 && !shut.card, { over, shut });
    }
    await motion('no-preference');

    // New Bot's hint waits 0.3 s: the list closed before it is due cancels it. A runner that took as long tries again.
    const NEW = '.rail-foot button[aria-label="New Bot"]', hinted = () => ev(() => document.querySelector('[role=tooltip]')?.textContent.trim() ?? null);
    const hint = async (close) => {
      for (let n = 0; ; n++) {
        await load(390); await byKey();
        await ev((sel) => { const w = window.__wait = { in: null, esc: null }; document.querySelector(sel).addEventListener('pointerenter', () => { w.in ??= performance.now(); }); window.addEventListener('keydown', (e) => { if (e.key === 'Escape') w.esc = performance.now(); }, true); window.__hints = 0; new MutationObserver(() => { if (document.querySelector('[role=tooltip]')) window.__hints++; }).observe(document.body, { childList: true, subtree: true }); }, NEW);
        await key('Escape'); // the focused bot's own card, which an Escape closes first
        const at = await middle(NEW);
        await Promise.all([mouse('mouseMoved', ...at), ...(close ? [key('Escape')] : [])]);
        await wait(900);
        const w = await ev(() => ({ ...window.__wait, came: window.__hints, open: !!document.querySelector('.app[data-rail-open]') }));
        if (!close || (w.in !== null && w.esc - w.in >= 0 && w.esc - w.in < 220) || n === 4) return { ...w, now: await hinted() };
      }
    };
    const comes = await hint(false), cancelled = await hint(true);
    check('the list closed while New Bot\'s hint waits cancels it, before it has slid out (control: left open, the hint comes)', comes.now === 'New Bot' && comes.open && cancelled.in !== null && cancelled.esc > cancelled.in && cancelled.esc - cancelled.in < 220 && !cancelled.open && cancelled.came === 0, { comes, cancelled });

    // Twelve bots in a list that shows six or so (gate/behaviour.tsx mount: the same Shell with a longer list of made-up bots).
    // A new window size takes a card away, and its event comes with a later frame than the answer to the size itself: it is
    // waited out first, or it lands on the first bot's card. Any that comes after is counted.
    await load(1040);
    await ev(() => { const w = window.__sizes = { before: 0, after: 0, up: false }; addEventListener('resize', () => { w[w.up ? 'after' : 'before']++; }); });
    await size(1040, 620);
    await until(() => ev(() => innerHeight === 620 && window.__sizes.before > 0), 5000, 'the new size').catch(() => {});
    await ev(async () => { for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok)); window.__sizes.up = true; });
    const sizes = () => ev(() => window.__sizes);
    precondition('the window has its new height, and the page has heard of it', (await ev(() => innerHeight)) === 620 && (await sizes()).before > 0, await sizes());
    await ev(async () => {
      const { mount } = await import('/src/gate/behaviour.tsx');
      const bots = [{ id: 'M', name: 'Main', main: true }, ...Array.from({ length: 12 }, (_, i) => ({ id: `B${i}`, name: `Bot ${i}` }))];
      document.body.innerHTML = '<div id="many"></div>';
      mount(document.getElementById('many'), undefined, { bots, active: 'M', previews: Object.fromEntries(bots.map((b) => [b.id, 'A made-up line.'])) });
    });
    await until(() => ev(() => document.querySelectorAll('.rail-list .rail-tile').length === 12), 5000, 'twelve bots').catch(() => {});
    // The focused bot, whether it is wholly inside the list, and its card.
    const walked = () => ev(() => {
      const t = document.activeElement, r = t.getBoundingClientRect(), l = document.querySelector('.rail-list').getBoundingClientRect(), c = document.querySelector('.preview')?.getBoundingClientRect();
      return { bot: t.getAttribute('aria-label'), inside: r.top >= l.top - 1 && r.bottom <= l.bottom + 1, top: document.querySelector('.rail-list').scrollTop, card: c ? { of: document.querySelector('.preview-name').textContent, beside: Math.abs(c.left - r.right - 8) <= 0.5 && Math.abs((c.top + c.bottom) / 2 - (r.top + r.bottom) / 2) <= 0.5 && c.top >= 7.5 && c.bottom <= innerHeight - 7.5 } : null };
    });
    const settled = async () => { let was = null; await until(async () => { const now = JSON.stringify(await walked()), same = now === was; was = now; return same; }, 3000, 'the list to stand still').catch(() => {}); return walked(); };
    await ev(() => document.querySelector('.rail-list .rail-tile').focus());
    await key('ArrowDown'); await key('ArrowUp'); // so the focus is the keyboard's
    const steps = [await settled()];
    // Every frame of the walk: the focused bot's own card, drawn anywhere but beside it.
    await ev(() => {
      const w = window.__walk = { on: true, cards: 0, astray: [] };
      const frame = () => {
        const t = document.activeElement, c = document.querySelector('.preview');
        if (c && getComputedStyle(c).visibility === 'visible' && c.querySelector('.preview-name').textContent === t.getAttribute('aria-label')) {
          const a = c.getBoundingClientRect(), b = t.getBoundingClientRect(), off = (a.top + a.bottom) / 2 - (b.top + b.bottom) / 2;
          w.cards++; if (Math.abs(off) > 0.5) w.astray.push([t.getAttribute('aria-label'), Math.round(off)]);
        }
        if (w.on) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    for (const k of [...Array(11).fill('ArrowDown'), ...Array(11).fill('ArrowUp')]) { await key(k); steps.push(await settled()); }
    check('Down to the last of twelve bots and Up again: each bot reached is wholly in the list with its own card beside it, though the list scrolled under them', steps[11].top > 0 && steps[11].bot === 'Bot 11' && steps[22].bot === 'Bot 0' && steps.every((s) => s.inside && s.card?.beside && s.card.of === s.bot), steps.filter((s) => !(s.inside && s.card?.beside && s.card.of === s.bot)).concat(steps[11], await sizes()));
    const walk = await ev(() => { window.__walk.on = false; return window.__walk; });
    check('on that walk no card is drawn first at the place its bot had before the list scrolled', walk.cards > 0 && walk.astray.length === 0, walk);
    // Bot 0, 54 high, first in the list: 2 out leaves its middle in sight, 30 does not. By the focus it has, then by the pointer.
    const scrollTo = async (top) => { await ev((top) => { document.querySelector('.rail-list').scrollTop = top; }, top); await wait(100); };
    await scrollTo(2);
    const edge = await settled();
    await scrollTo(30); await until(async () => !(await walked()).card, 3000, 'the card to go').catch(() => {});
    const gone = await settled();
    check('scrolled 2 out of the list a bot keeps its card, beside it; with its middle out the card goes, though it keeps the focus', edge.bot === 'Bot 0' && edge.top === 2 && !edge.inside && !!edge.card?.beside && gone.bot === 'Bot 0' && gone.top === 30 && gone.card === null, { edge, gone });
    const pointAt = async (top) => {
      await mouse('mouseMoved', 1000, 300); await scrollTo(top);
      const [x, y] = await ev(() => { const r = document.querySelector('.rail-list .rail-tile').getBoundingClientRect(), l = document.querySelector('.rail-list').getBoundingClientRect(); return [r.x + r.width / 2, (Math.max(r.top, l.top) + r.bottom) / 2]; });
      await mouse('mouseMoved', x, y); await wait(300);
      return { ...(await settled()), on: await ev(([x, y]) => document.elementFromPoint(x, y)?.closest('.rail-tile')?.getAttribute('aria-label') ?? null, [x, y]) };
    };
    const near = await pointAt(2), far = await pointAt(30);
    await mouse('mouseMoved', 1000, 300);
    check('pointed at, a bot 2 out of the list gets its card and one with its middle out does not', near.on === 'Bot 0' && !!near.card?.beside && near.card.of === 'Bot 0' && far.on === 'Bot 0' && far.card === null, { near, far });

    // Last: a touch leaves the page in touch's hands.
    await load(390);
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    let touched, touches;
    try {
      const at = await ev(() => { window.__touches = 0; addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') window.__touches++; }, true); const r = document.querySelector('.rail-toggle').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const tap = async (p) => { await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
      await tap(at); await railStill(true); await wait(400);
      touched = await nudge(); touches = await ev(() => window.__touches);
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
    check('a list opened by touch shows no card', touches === 1 && touched.rail.left === 0 && !touched.card, { touches, touched });
  } finally {
    await windowFocus(true).catch(() => {});
    await mouse('mouseMoved', 200, 700).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
