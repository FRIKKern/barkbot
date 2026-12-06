// With many bots the rail's list scrolls, so New Bot, Connect apps and the account button stay on
// screen (styles/rail.css .rail-list). Before, the list never scrolled and the foot sat after it:
// fourteen bots in a 720-tall window pushed the foot below the window. ⌘ and a digit bring the
// picked bot's tile into view (Rail.tsx Tile). Control: three bots draw the rail as captured
// (tiles at y 48, 128.5, 190.5; foot slots 34, 34, 62 from the bottom) and the list does not scroll.
// `show(n)` loads the live page with n bots: the Main Bot first, then "Bot 0", "Bot 1", …
export async function railMany({ check, precondition, ev, wait, until, page, show }) {
  const size = (height) => page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; };
    const list = document.querySelector('.rail-list'), tiles = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')];
    return {
      h: innerHeight, tiles: tiles.length, ys: tiles.map((t) => t.getBoundingClientRect().top),
      list: box(list), scroll: list ? { top: list.scrollTop, height: list.scrollHeight, client: list.clientHeight, bar: list.offsetWidth - list.clientWidth, style: getComputedStyle(list).scrollbarWidth } : null,
      newBot: box(document.querySelector('.rail-foot button[aria-label="New Bot"]')),
      connect: box(document.querySelector('.rail-foot button[aria-label="Connect apps"]')),
      account: box(document.querySelector('button[aria-label="Open account menu"]')),
      current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    };
  });
  const inside = (b, top, bottom) => !!b && b.top >= top - 0.5 && b.bottom <= bottom + 0.5;
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const tileBox = (name) => ev((name) => { const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === name); const r = t?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; }, name);
  const cmd9 = async () => {
    const d = { key: '9', code: 'Digit9', windowsVirtualKeyCode: 57 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...d, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...d, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };

  try {
    await size(720);
    // Control: three bots draw the rail as captured, and the list has nothing to scroll.
    await show(3);
    const few = await look();
    precondition('the live rail shows three bots in a 720-tall window', few.h === 720 && few.tiles === 3, few);
    check('control: with 3 bots at 1040x720 the rail is drawn as captured (tiles at 48, 128.5, 190.5; New Bot, Connect apps and the account at 130, 96 and 62 from the bottom) and the list does not scroll',
      [48, 128.5, 190.5].every((y, i) => near(few.ys[i], y)) && near(few.newBot?.top, 720 - 130) && near(few.connect?.top, 720 - 96) && near(few.account?.top, 720 - 62) && few.scroll.height <= few.scroll.client, few);

    await show(14);
    const many = await look();
    precondition('the live rail shows fourteen bots in a 720-tall window', many.h === 720 && many.tiles === 14, many);
    check('with 14 bots at 1040x720, New Bot, Connect apps and Open account menu are inside the viewport, where 3 bots put them, and the list scrolls with no scrollbar drawn',
      inside(many.newBot, 0, 720) && inside(many.account, 0, 720) && near(many.newBot.top, few.newBot.top) && near(many.account.top, few.account.top) &&
      many.scroll.height > many.scroll.client && many.scroll.bar === 0 && many.scroll.style === 'none', many);

    const hidden = await tileBox('Bot 12');
    await ev(() => { const l = document.querySelector('.rail-list'); l.scrollTop = l.scrollHeight; });
    await wait(150);
    const last = await tileBox('Bot 12'), after = await look();
    check('the last tile (Bot 12) starts below the list and is reached by scrolling it, above New Bot',
      !inside(hidden, many.list.top, many.list.bottom) && inside(last, after.list.top, after.list.bottom) && last.bottom <= after.newBot.top, { hidden, last, list: after.list, newBot: after.newBot });

    // ⌘9 picks the ninth bot (Bot 7), whose tile is cut off at the list's foot: it is scrolled into view.
    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await wait(150);
    const before = await tileBox('Bot 7');
    // DIAGNOSTIC (not for merge): every frame and scroll for 3 s after the pick: list scrollTop, Bot 7's and the list's rects, aria-current, visibility.
    await ev(() => {
      const list = document.querySelector('.rail-list'); const t0 = performance.now(); const log = (window.__railLog = []);
      const snap = (why) => { const l = document.querySelector('.rail-list'); const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === 'Bot 7'); const lr = l?.getBoundingClientRect(), tr = t?.getBoundingClientRect(); log.push([why, Math.round(performance.now() - t0), l === list ? 'same' : 'new', l?.scrollTop, lr && Math.round(lr.bottom * 10) / 10, tr && Math.round(tr.top * 10) / 10, tr && Math.round(tr.bottom * 10) / 10, t?.getAttribute('aria-current'), document.visibilityState, document.hasFocus()]); };
      const tick = () => { snap('f'); if (performance.now() - t0 < 3000) requestAnimationFrame(tick); };
      requestAnimationFrame(tick); list.addEventListener('scroll', () => snap('scroll')); addEventListener('keydown', () => snap('keydown'), true);
      const st = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
      Object.defineProperty(list, 'scrollTop', { configurable: true, get() { return st.get.call(this); }, set(v) { snap('set ' + Math.round(v * 10) / 10 + ' ' + (new Error().stack.split('\n')[2] || '').trim().slice(0, 80)); st.set.call(this, v); } });
    });
    await cmd9();
    await until(async () => (await look()).current?.startsWith('Bot 7'), 10000, '⌘9 to pick Bot 7').catch(() => {});
    const shown7 = async () => { const p = await look(), t = await tileBox('Bot 7'); return inside(t, p.list.top, p.list.bottom); };
    await until(shown7, 3000, 'Bot 7 in view').catch(() => {});
    const picked = await look(), seven = await tileBox('Bot 7');
    const railLog = await ev(() => { const L = window.__railLog || []; const keep = L.filter((e, i) => e[0] !== 'f' || i < 6 || JSON.stringify(e.slice(2)) !== JSON.stringify(L[i - 1]?.slice(2))); return keep.slice(0, 60); });
    console.log('DIAG rail: ' + JSON.stringify(railLog));
    check('⌘9 picks Bot 7, whose tile was cut off at the list\'s foot, and its tile is scrolled fully into view',
      !inside(before, picked.list.top, picked.list.bottom) && picked.current?.startsWith('Bot 7') && inside(seven, picked.list.top, picked.list.bottom), { before, seven, list: picked.list, current: picked.current });

    // DIAGNOSTIC: the pick again 20 times (⌘1 back to the Main Bot between), with a mutation log; failures printed.
    {
      const key = async (digit) => {
        const d = { key: String(digit), code: `Digit${digit}`, windowsVirtualKeyCode: 48 + digit };
        await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
        await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...d, modifiers: 4 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...d, modifiers: 4 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
      };
      const res = [];
      await ev(() => {
        const list = document.querySelector('.rail-list'); window.__t0 = performance.now(); window.__railLog = [];
        const snap = (why) => { const l = document.querySelector('.rail-list'); const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === 'Bot 7'); const tr = t?.getBoundingClientRect(); window.__railLog.push([why, Math.round(performance.now() - window.__t0), l === list ? 'same' : 'new', l?.scrollTop, l?.scrollHeight, tr && Math.round(tr.top * 10) / 10, document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label')?.split(', ')[0]]); };
        window.__snap = snap;
        list.addEventListener('scroll', () => snap('scroll')); addEventListener('keydown', (e) => snap('keydown ' + e.key), true);
        new MutationObserver((m) => snap('mut ' + m.map((x) => x.type + ':' + (x.target.className || x.target.nodeName) + (x.attributeName ? '@' + x.attributeName : '') + '+' + x.addedNodes.length + '-' + x.removedNodes.length).slice(0, 3).join(' '))).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] });
        const st = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
        Object.defineProperty(list, 'scrollTop', { configurable: true, get() { return st.get.call(this); }, set(v) { snap('set ' + Math.round(v * 10) / 10 + ' ' + (new Error().stack.split('\n').slice(2, 4).map((x) => x.trim().replace(/\(?https?:\/\/[^/]+\//, '').slice(-60)).join(' < '))); st.set.call(this, v); } });
        const sb = Element.prototype.scrollBy, sto = Element.prototype.scrollTo, siv = Element.prototype.scrollIntoView;
        Element.prototype.scrollBy = function (...a) { if (this === list) snap('scrollBy'); return sb.apply(this, a); };
        Element.prototype.scrollTo = function (...a) { if (this === list) snap('scrollTo'); return sto.apply(this, a); };
        Element.prototype.scrollIntoView = function (...a) { if (list.contains(this)) snap('scrollIntoView'); return siv.apply(this, a); };
      });
      for (let k = 0; k < 20; k++) {
        await ev(() => { window.__t0 = performance.now(); window.__railLog = []; window.__snap('start'); });
        await key(1);
        await until(async () => !(await look()).current?.startsWith('Bot 7'), 5000, 'off Bot 7').catch(() => {});
        await ev(() => { window.__snap('test sets 0'); document.querySelector('.rail-list').scrollTop = 0; });
        // settled: scrollTop 0 for three frames running
        await until(() => ev(() => new Promise((ok) => { const l = document.querySelector('.rail-list'); let n = 0; const f = () => { if (l.scrollTop !== 0) return ok(false); if (++n >= 3) return ok(true); requestAnimationFrame(f); }; requestAnimationFrame(f); })), 3000, 'settled at 0').catch(() => {});
        const pre = await look(), b7 = await tileBox('Bot 7');
        await ev(() => window.__snap('test presses 9'));
        await key(9);
        await until(async () => (await look()).current?.startsWith('Bot 7'), 10000, 'Bot 7').catch(() => {});
        await until(shown7, 3000, 'Bot 7 in view').catch(() => {});
        const ok = await shown7();
        const cut = !inside(b7, pre.list.top, pre.list.bottom);
        const L = await ev(() => (window.__railLog || []).slice(0, 80));
        res.push(ok && cut);
        if (!ok || !cut || k === 0) console.log('DIAG rail ' + k + ' ok=' + ok + ' cutBefore=' + cut + ' pre=' + JSON.stringify({ current: pre.current, top: pre.scroll?.top }) + ' log=' + JSON.stringify(L));
      }
      console.log('DIAG rail loop: ' + res.filter(Boolean).length + '/20 in view');
      await key(9);
      await until(async () => (await look()).current?.startsWith('Bot 7'), 10000, 'Bot 7').catch(() => {});
    }

    // A layout that lands after the pick (gate-a once saw the list never scroll): the list is put back
    // at its top and the window made 20 shorter, which leaves Bot 7 cut off. As the open bot it comes
    // back fully into view. Before, the tile was scrolled into view once, on the pick, and stayed cut off.
    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await size(700);
    await until(shown7, 3000, 'Bot 7 in view after the layout').catch(() => {});
    const later = await look(), again = await tileBox('Bot 7');
    check('a layout after the pick (the list back at its top, the window 20 shorter) brings the open Bot 7 fully into view again',
      later.h === 700 && later.current?.startsWith('Bot 7') && inside(again, later.list.top, later.list.bottom), { again, list: later.list, current: later.current, h: later.h });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
