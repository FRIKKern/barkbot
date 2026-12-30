// While you were away (components/Away.tsx) is kept in this tab (sessionStorage barkbot.away), so a
// reload after coming back still names who replied, until Dismiss or each bot is opened. Before, the
// card lived only in the page and a reload lost it, while the rail's dots were already cleared.
// `first` is open; document.hasFocus is stubbed and Date.now skewed as in away-card.mjs (a reload
// drops both, so each raise sets them again). Control: opening `second` from the rail takes it off,
// and a reload does not bring it back. It leaves the page's clock and focus as found.
export async function awayCardReload({ check, precondition, ev, open, reload, base, until, wait, live, flip, stub, page, key, crowd, rec, host, first, second }) {
  const card = () => ev(() => {
    const c = document.querySelector('.away');
    return c && { rows: [...c.querySelectorAll('.away-bot')].map((b) => b.textContent) };
  });
  const names = (c) => !!c && c.rows.length === 1 && c.rows[0].includes(second.name) && c.rows[0].includes('replied');
  const raise = async (what) => {
    await ev(() => {
      window.__focused = true;
      document.hasFocus = () => window.__focused;
      if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
      window.__skew = 0;
      window.dispatchEvent(new Event('focus'));
      window.__focused = false;
      window.dispatchEvent(new Event('blur'));
    });
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
    await ev(() => { window.__skew += 130000; window.__focused = true; window.dispatchEvent(new Event('focus')); });
    await until(async () => names(await card()), 3000, 'the away card').catch(() => {});
    const shown = await card();
    precondition(`${what}: away 2 min while ${second.name} ends a turn, the card names ${second.name} as replied`, names(shown), shown);
  };
  const reloaded = async (want) => {
    await reload();
    // The card shows once the rail's bots are read, so a missing card counts only after the second is in the rail.
    await until(async () => { const l = await live(); return l.header === first.name && l.tiles.some((t) => t.split(', ')[0] === second.name); }, 15000, `${first.name}'s page and ${second.name}'s tile after the reload`).catch(() => {});
    await until(async () => want(await card()), 3000, 'the card after the reload').catch(() => {});
    await wait(300);
    return { header: (await live()).header, card: await card() };
  };
  const pick = async (n) => {
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), n);
    await until(async () => (await live()).header === n, 10000, `${n}'s page`).catch(() => {});
    await wait(300);
    return { header: (await live()).header, card: await card() };
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && stub.rowsBy.has(second.session), { header: (await live()).header });

    // Raised, then a reload: the card still names the second bot.
    await raise('first raise');
    const kept = await reloaded(names);
    check(`While you were away names ${second.name} as replied, reload: the card still names ${second.name} as replied`, kept.header === first.name && names(kept.card), kept);

    // Dismiss, then a reload: no card.
    await ev(() => document.querySelector('.away-dismiss')?.click());
    await until(async () => (await card()) === null, 3000, 'the card to go').catch(() => {});
    const dismissed = await card();
    const afterDismiss = await reloaded((c) => c === null);
    check('Dismiss, then reload: no While you were away card', dismissed === null && afterDismiss.header === first.name && afterDismiss.card === null, { dismissed, afterDismiss });

    // Control: raised again, the second bot opened from the rail, then the first: gone, and a reload keeps it gone.
    await raise('second raise');
    const seenIt = await pick(second.name);
    const back = await pick(first.name);
    const afterOpen = await reloaded((c) => c === null);
    check(`control: ${second.name} opened from the rail, then ${first.name}: no card, and none after a reload`,
      seenIt.header === second.name && back.header === first.name && back.card === null && afterOpen.header === first.name && afterOpen.card === null, { seenIt, back, afterOpen });

    // Reload a long saved card. A fixed card used to put even the focused button below the window.
    const prefs = stub.prefs;
    try {
      stub.prefs = new Map(prefs);
      crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, host, null)));
      stub.prefs.set('barkbot.bots', { ids: [...prefs.get('barkbot.bots').ids, ...crowd] });
      await page.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 400, deviceScaleFactor: 1, mobile: false });
      await ev((ids) => sessionStorage.setItem('barkbot.away', JSON.stringify(Object.fromEntries(ids.map((id) => [id, 'replied'])))), crowd);
      await reload();
      await until(async () => (await card())?.rows.length === crowd.length, 15000, 'all the saved replies');
      const start = await ev(() => {
        const rows = document.querySelectorAll('.away-bot'), last = rows[rows.length - 1];
        const below = last.getBoundingClientRect().top >= innerHeight;
        rows[rows.length - 2].focus();
        return { below, ready: document.activeElement === rows[rows.length - 2], width: innerWidth, height: innerHeight };
      });
      precondition('at 320 x 400 the last reply started below the window and the previous one has focus',
        start.below && start.ready && start.width === 320 && start.height === 400, start);
      const tabTo = async (selector) => {
        await key('Tab');
        await until(() => ev((s) => document.activeElement.matches(s), selector), 5000, `Tab to ${selector}`);
        return ev(() => {
          const b = document.activeElement, r = b.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return { text: b.innerText, top: r.top, bottom: r.bottom, visible: r.width > 0 && r.height > 0 &&
            r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && b.contains(hit) };
        });
      };
      const last = await tabTo('.away-list li:last-child .away-bot');
      const dismiss = await tabTo('.away-dismiss');
      check('Tab brings the last reply and Dismiss fully into view on a long While you were away card',
        last.visible && dismiss.visible && dismiss.text === 'Dismiss', { last, dismiss });
    } finally {
      stub.prefs = prefs;
      await page.send('Emulation.clearDeviceMetricsOverride');
      await open(`${base}/?bot=${first.id}`);
    }
  } catch (e) {
    check('the away-card-reload checks ran to their end', false, String(e));
  } finally {
    flip(second.session, 'idle');
    await ev(() => { try { sessionStorage.removeItem('barkbot.away'); } catch {} if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
