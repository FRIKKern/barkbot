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
// And never two at once, cards or hints: the control reached last has the only one, by pointer or by keyboard, and the
// one before it does not come back when the pointer leaves. A bot moved by Option+Up or Down takes its card along.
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
  let orderWas = null;
  try {
    await load(1040);
    orderWas = await ev(() => localStorage.getItem('barkbot.railOrder'));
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
    await windowFocus(false);
    await until(async () => !(await look()).card, 3000, 'the card to go').catch(() => {});
    const left = { ...(await nudge()), windowHas: await ev(() => document.hasFocus()) };
    await windowFocus(true);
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
        if (!close || (w.in !== null && w.esc > w.in && w.esc - w.in < 220) || n === 4) return { ...w, now: await hinted() };
      }
    };
    const comes = await hint(false), cancelled = await hint(true);
    check('the list closed while New Bot\'s hint waits cancels it, before it has slid out (control: left open, the hint comes)', comes.now === 'New Bot' && comes.open && cancelled.in !== null && cancelled.esc > cancelled.in && cancelled.esc - cancelled.in < 220 && !cancelled.open && cancelled.came === 0, { comes, cancelled });

    // One at a time. The focus is moved as a person's keys move it: from the Main Bot down to Oracle, then Tab to New Bot
    // and Connect apps. `most`: the most cards and hints on any one drawn frame.
    await load(1040);
    await ev(() => {
      window.__most = 0;
      const frame = () => { window.__most = Math.max(window.__most, document.querySelectorAll('.preview, [role=tooltip]').length); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
      document.querySelector('.rail-main .rail-tile').focus();
    });
    const TILE = ".rail-list .rail-tile[aria-current='page']";
    const GONE = [1020, 600], main = await middle('.rail-main .rail-tile'), newBot = await middle('.rail-foot button[aria-label="New Bot"]'), apps = await middle('.rail-foot button[aria-label="Connect apps"]');
    // Up now, after what waits 0.3 s has had its time.
    const ups = async (what) => { await what(); await wait(700); return { ...(await look()), up: await ev(() => [...document.querySelectorAll('.preview-name, [role=tooltip]')].map((t) => t.textContent.trim())) }; };
    const point = (at) => () => mouse('mouseMoved', ...at), only = (l, name) => l.up.length === 1 && l.up[0] === name;
    const own = await ups(() => key('ArrowDown')), other = await ups(point(main)), after = await ups(point(GONE));
    check('a bot has the focus and its card, and the pointer comes onto another: only the other one\'s card is up, beside it, and none when the pointer leaves', own.focus?.startsWith('Oracle') && only(own, 'Oracle') && beside(own) && only(other, 'Grookie') && beside(other, other.main) && other.focus === own.focus && after.up.length === 0, { own, other, after });
    // The bot under the pointer never has the focus here, so it is not its own blur that takes its card: from New Bot, Shift+Tab goes to Oracle.
    const backTab = async () => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 }); };
    await key('Tab');
    const pointedAt = await ups(point([main[0] + 3, main[1]])), keyed = await ups(backTab), stays = await ups(point(GONE));
    check('the pointer rests on a bot, and the keys reach another: only the one the keys reached has its card, also when the pointer leaves', pointedAt.focus === 'New Bot' && only(pointedAt, 'Grookie') && only(keyed, 'Oracle') && beside(keyed) && only(stays, 'Oracle'), { pointedAt, keyed, stays });
    // Chrome can deliver two moves together as just the last one (hints.mjs). Hear New Bot itself before moving away.
    const brush = async () => {
      await ev((sel, at, away) => {
        const b = document.querySelector(sel), listeners = new AbortController();
        const watch = (type, [x, y]) => {
          if (!b) return () => null;
          const seen = new Promise((resolve) => b.addEventListener(type, (e) => {
            if (e.isTrusted && e.pointerType === 'mouse' && Math.abs(e.clientX - x) < 1 && Math.abs(e.clientY - y) < 1) resolve(performance.now());
          }, { signal: listeners.signal }));
          return async () => {
            let timer;
            try { return await Promise.race([seen, new Promise((resolve) => { timer = setTimeout(() => resolve(null), 3000); })]); }
            finally { clearTimeout(timer); }
          };
        };
        const frames = { least: null, oracleOnly: true };
        const frame = () => {
          const cards = document.querySelectorAll('.preview');
          frames.least = Math.min(frames.least ?? cards.length, cards.length);
          if (cards.length !== 1 || cards[0].querySelector('.preview-name')?.textContent.trim() !== 'Oracle' || document.querySelector('[role=tooltip]')) frames.oracleOnly = false;
          id = requestAnimationFrame(frame);
        };
        const entered = watch('pointerenter', at);
        let id = requestAnimationFrame(frame);
        window.__brush = {
          async enter() {
            const time = await entered();
            if (time !== null) this.leave = watch('pointerleave', away);
            return time;
          },
          stop() { listeners.abort(); cancelAnimationFrame(id); delete window.__brush; return frames; },
        };
      }, NEW, newBot, GONE);
      let entered = null, left = null, l, frames;
      try {
        // Keep watching through ups, past the time a hint would have appeared.
        l = await ups(async () => {
          await mouse('mouseMoved', ...newBot);
          entered = await ev(() => window.__brush.enter());
          if (entered === null) return;
          await mouse('mouseMoved', ...GONE);
          left = await ev(() => window.__brush.leave());
        });
      } finally {
        frames = await ev(() => window.__brush.stop());
        if (left === null) await mouse('mouseMoved', ...GONE);
      }
      const problem = !Number.isFinite(entered) ? 'the pointer never entered New Bot' : !Number.isFinite(left) ? 'the pointer never left New Bot' : null;
      return { ...l, ...frames, in: entered, out: left, ms: problem ? null : left - entered, problem };
    };
    let brushed;
    for (let n = 1; n <= 5; n++) {
      brushed = await brush();
      const { in: entered, out: left, ms, least, oracleOnly, up, problem } = brushed;
      console.log(`  · New Bot try ${n} ${JSON.stringify({ in: entered, out: left, ms, least, oracleOnly, up, problem })}`);
      if (ms !== null && ms < 220) break;
      try { await key('Tab'); } finally { await backTab(); }
      await until(async () => { const l = await look(); return l.focus?.startsWith('Oracle') && l.of === 'Oracle'; }, 5000, 'the focus and card back on Oracle');
      if (ms === null) break;
    }
    const quick = brushed.ms !== null && brushed.ms >= 0 && brushed.ms < 220;
    check('a pointer that only passes New Bot takes nothing away: Oracle\'s card stands on every frame', quick && brushed.least === 1 && brushed.oracleOnly && only(brushed, 'Oracle'), brushed);
    // Back on the bot that has the focus, its card is the pointer's, and still the keyboard's to close.
    await ups(point(main));
    const again = await ups(point(await middle(TILE)));
    const state = () => ev(() => document.querySelector('.app').dataset.panel);
    const escaped = { ...(await ups(() => key('Escape'))), panel: await state() };
    check('the pointer away to another bot and back on the one with the focus: Escape closes its card, not the panel', only(again, 'Oracle') && again.focus?.startsWith('Oracle') && escaped.up.length === 0 && escaped.panel === 'open' && escaped.focus === again.focus, { again, escaped });
    await ups(point(GONE)); await key('ArrowUp'); await ups(() => key('ArrowDown'));
    const hintOver = await ups(point(newBot)), gone1 = await ups(point(GONE));
    const hintKeyed = await ups(() => key('Tab')), hint2 = await ups(point(apps)), cardOver = await ups(point(main)), gone2 = await ups(point(GONE));
    check('the same between a card and a hint, and between two hints', only(hintOver, 'New Bot') && gone1.up.length === 0 && only(hintKeyed, 'New Bot') && only(hint2, 'Connect apps') && only(cardOver, 'Grookie') && gone2.up.length === 0, [hintOver, gone1, hintKeyed, hint2, cardOver, gone2].map((l) => [l.focus, l.up]));
    // The hint that waits is the panel picture's, the focus leaves New Bot: again no blur of its own.
    const who = await middle('.who-face');
    const overtaken = await ups(() => Promise.all([mouse('mouseMoved', ...who), key('Tab')])), picture = await ev(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.className ?? null, who);
    const lands = await ups(async () => { await mouse('mouseMoved', ...GONE); await mouse('mouseMoved', ...who); });
    check('a hint still waiting under the pointer does not come once the keys have reached another control (control: it comes to a pointer that stays)', overtaken.focus === 'Connect apps' && picture === "who-face" && only(overtaken, 'Connect apps') && only(lands, 'Edit avatar'), { overtaken, picture, lands });
    const most = await ev(() => window.__most);
    check('through all of that no frame was drawn with two of them', most === 1, most);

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
    // Every frame from here: the focused bot's own card, drawn anywhere but beside it.
    const watch = () => ev(() => {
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
    const watched = () => ev(() => { window.__walk.on = false; return window.__walk; });
    await watch();
    for (const k of [...Array(11).fill('ArrowDown'), ...Array(11).fill('ArrowUp')]) { await key(k); steps.push(await settled()); }
    check('Down to the last of twelve bots and Up again: each bot reached is wholly in the list with its own card beside it, though the list scrolled under them', steps[11].top > 0 && steps[11].bot === 'Bot 11' && steps[22].bot === 'Bot 0' && steps.every((s) => s.inside && s.card?.beside && s.card.of === s.bot), steps.filter((s) => !(s.inside && s.card?.beside && s.card.of === s.bot)).concat(steps[11], await sizes()));
    const walk = await watched();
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

    // Option+Up and Down move the focused bot among the others. The order is this browser's own (chat/railOrder.ts), put back below.
    const option = async (k, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk, modifiers: 1 }); };
    const order = () => ev(() => [...document.querySelectorAll('.rail-list .rail-tile')].slice(0, 4).map((t) => t.getAttribute('aria-label')).join());
    await scrollTo(0); await key('ArrowDown'); await key('ArrowDown');
    const moves = [{ ...(await settled()), order: await order() }];
    await watch();
    for (const [k, vk] of [['ArrowUp', 38], ['ArrowDown', 40], ['ArrowDown', 40]]) { await option(k, vk); moves.push({ ...(await settled()), order: await order() }); }
    const moving = await watched();
    check('a bot moved by Option+Up and Down takes its card along: beside it at each new place, and on no frame beside the bot that took the old one', moves.map((m) => m.order).join(' ') === 'Bot 0,Bot 1,Bot 2,Bot 3 Bot 0,Bot 2,Bot 1,Bot 3 Bot 0,Bot 1,Bot 2,Bot 3 Bot 0,Bot 1,Bot 3,Bot 2' && moves.every((m) => m.bot === 'Bot 2' && !!m.card?.beside && m.card.of === 'Bot 2') && moving.cards > 0 && moving.astray.length === 0, { moves, moving });

    // The same with the mouse resting on the bot that is moved.
    const moved2 = [];
    await watch();
    for (const [k, vk] of [['ArrowUp', 38], ['ArrowDown', 40]]) {
      const at = await ev(() => { const r = document.activeElement.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await mouse('mouseMoved', 1000, 300); await mouse('mouseMoved', ...at); const on = await settled();
      await option(k, vk); moved2.push(on, await settled());
    }
    const resting = await watched();
    check('with the mouse resting on it the bot takes its card along just the same, up and down', moved2.every((m) => m.bot === 'Bot 2' && !!m.card?.beside && m.card.of === 'Bot 2') && resting.astray.length === 0, { moved2, resting });
    // Focused and scrolled away in the same breath, before its card is due: the card never comes.
    await mouse('mouseMoved', 1000, 300); await key('ArrowUp'); await settled();
    const never = await ev(async () => {
      const list = document.querySelector('.rail-list'), first = list.querySelector('.rail-tile'); let came = 0;
      const seen = new MutationObserver(() => { if ([...document.querySelectorAll('.preview-name')].some((n) => n.textContent === first.getAttribute('aria-label'))) came++; });
      seen.observe(document.body, { childList: true, subtree: true });
      first.focus({ preventScroll: true }); list.scrollTop = 300;
      await new Promise((ok) => setTimeout(ok, 500)); seen.disconnect();
      return { came, focus: document.activeElement === first, visible: first.matches(':focus-visible'), top: list.scrollTop };
    });
    check('a bot scrolled out of sight before its card is due gets none, not even for a moment', never.focus && never.visible && never.top === 300 && never.came === 0, never);

    // Last: a touch leaves the page in touch's hands.
    await load(390);
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    let touched, touches, finger;
    try {
      const at = await ev(() => { window.__touches = 0; addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') window.__touches++; }, true); const r = document.querySelector('.rail-toggle').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const tap = async (p) => { await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
      await tap(at); await railStill(true); await wait(400);
      touched = await nudge();
      // A finger held on the bot itself; taken back, so the bot is not picked.
      const bot = await middle(".rail .rail-tile[aria-current='page']");
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bot[0], y: bot[1] }] }); await wait(500);
      finger = { ...(await nudge()), on: await ev(([x, y]) => document.elementFromPoint(x, y)?.closest('.rail-tile')?.getAttribute('aria-label') ?? null, bot) };
      await page.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      touches = await ev(() => window.__touches);
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
    check('a list opened by touch shows no card, nor does a finger held on a bot in it', touches === 2 && touched.rail.left === 0 && !touched.card && finger.on?.startsWith('Oracle') && finger.rail.left === 0 && !finger.card, { touches, touched, finger });
  } finally {
    await ev((was) => { if (was === null) localStorage.removeItem('barkbot.railOrder'); else localStorage.setItem('barkbot.railOrder', was); }, orderWas).catch(() => {});
    await windowFocus(true).catch(() => {});
    await mouse('mouseMoved', 200, 700).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }
}
