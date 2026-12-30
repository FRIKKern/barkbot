// Hold the modules, not the document's own scripts. Count actual clicks at the window, clicks
// reaching React's root at the document, and history entries all the way through the live return.
export async function pickEarly({ check, precondition, ev, open, base, until, key, page, leave, stub, ada, bea }) {
  const gate = base + '/gate/oracle-turn-1040';
  const words = 'still for Ada';
  const state = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    const log = document.querySelector('.transcript');
    const current = document.querySelectorAll('.rail-tile[aria-current=page]');
    return {
      bot: new URLSearchParams(location.search).get('bot'), box: p?.dataset.bot, text: p?.innerText.trim(),
      name: current.length === 1 && current[0].getAttribute('aria-label').split(',')[0],
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim(),
      live: !!log?.hasAttribute('data-hydrated') && !!p?.barkbotTaken,
      early: !!log && !log.hasAttribute('data-hydrated') && !!p && !p.barkbotTaken,
      entries: window.__railProbe.entries, heard: window.__railProbe.heard, through: window.__railProbe.through,
      atClick: window.__railProbe.atClick, pops: window.__railProbe.pops, hash: location.hash, entry: navigation.currentEntry.key,
    };
  });
  const label = (id) => id === ada ? 'Ada' : id === bea ? 'Bea' : 'BarkBot';
  const own = (s, id) => s.bot === id && s.box === id && s.name === label(id) && s.header === s.name;
  const arrives = (id, text) => until(async () => {
    const s = await state();
    return s.live && own(s, id) && s.text === text;
  }, 30000, label(id) + ' at its address with its own live box and "' + text + '"');

  async function press(name, how, from, text, early, entries) {
    const at = await ev((name, how) => {
      const tiles = [...document.querySelectorAll('.rail-main button.rail-tile, .rail-list button.rail-tile')];
      const targets = tiles.filter((t) => t.getAttribute('aria-label').split(',')[0] === name);
      if (targets.length !== 1 || targets[0].disabled) return null;
      const t = targets[0];
      if (how === 'Enter') t.focus();
      const r = t.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (!t.contains(document.elementFromPoint(x, y)) || (how === 'Enter' && document.activeElement !== t)) return null;
      const probe = window.__railProbe;
      probe.target = t;
      probe.heard = probe.through = 0;
      probe.atClick = null;
      return { x, y };
    }, name, how);
    const before = await state();
    precondition(how + ' on ' + name + ' starts on the right page with a fresh count',
      at && own(before, from) && before.text === text && (early ? before.early : before.live)
      && before.heard === 0 && before.through === 0 && before.atClick === null
      && JSON.stringify(before.entries) === JSON.stringify(entries), { at, before });
    if (how === 'Enter') await key('Enter');
    else if (how === 'click' || how === 'hidden click') {
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    } else await ev((how) => {
      const middle = how === 'middle';
      window.__railProbe.target.dispatchEvent(new MouseEvent(middle ? 'auxclick' : 'click',
        { bubbles: true, cancelable: true, ...(middle ? { button: 1 } : { [how]: true }) }));
    }, how);
    const after = await state();
    precondition(how + ' produced one click on ' + name + ' before any new push',
      after.heard === 1 && after.atClick === entries.length && (!early || after.early), after);
    const taken = early && name !== 'Ada' && (how === 'click' || how === 'Enter');
    check(how + ' on ' + name + (taken ? ' waits outside React' : ' reaches the document as usual'), after.through === (taken ? 0 : 1), after);
  }

  await open(gate);
  for (const wave of ['control', 'Enter', 'click', 'current', 'hidden current', 'Back']) {
    const sent = stub.sent.length;
    const draft = wave === 'click' ? words : '';
    const hiddenCurrent = wave === 'hidden current';
    const cancel = wave === 'current' || hiddenCurrent || wave === 'Back';
    let next = bea;
    try {
      try {
        await page.send('Fetch.enable', { patterns: [{ resourceType: 'Script' }] });
        await leave(() => page.send('Page.navigate', { url: base + '/?bot=' + ada }));
        await until(() => ev(() => location.pathname === '/' && document.readyState === 'interactive'
          && !!document.querySelector('.prompt') && !!document.querySelector('.rail-list')), 30000, 'the parsed server page waiting for its modules');
        // Give Back its own same-document entry before counting the app's pushes.
        const original = await ev((back) => {
          const original = navigation.currentEntry.key;
          if (back) history.pushState({ pickEarly: true }, '', '#pick-early');
          const probe = window.__railProbe = { entries: [], pops: 0 };
          window.addEventListener('popstate', (e) => { if (e.isTrusted) probe.pops++; });
          navigation.addEventListener('navigate', (e) => {
            if (e.navigationType === 'push') probe.entries.push(new URL(e.destination.url).searchParams.get('bot'));
          });
          for (const type of ['click', 'auxclick']) {
            window.addEventListener(type, (e) => {
              if (!probe.target?.contains(e.target)) return;
              probe.heard++;
              probe.atClick = probe.entries.length;
            }, true);
            document.addEventListener(type, (e) => { if (probe.target?.contains(e.target)) probe.through++; }, true);
          }
          return original;
        }, wave === 'Back');
        const start = await state();
        precondition('Ada alone is open and empty before React starts', start.early && own(start, ada) && start.text === '' && !start.entries.length, start);
        if (wave === 'control') {
          await press('Ada', 'click', ada, '', true, []);
          for (const how of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey', 'middle']) await press('Bea', how, ada, '', true, []);
          // The server still draws a bot hidden in this browser. Put the setting back before the live control.
          const hidden = await ev(() => localStorage.getItem('barkbot.hiddenBots'));
          try {
            await ev((id) => localStorage.setItem('barkbot.hiddenBots', JSON.stringify([id])), bea);
            precondition('Bea is hidden locally', await ev((id) => localStorage.getItem('barkbot.hiddenBots') === JSON.stringify([id]), bea));
            await press('Bea', 'hidden click', ada, '', true, []);
          } finally {
            await ev((h) => h === null ? localStorage.removeItem('barkbot.hiddenBots') : localStorage.setItem('barkbot.hiddenBots', h), hidden);
          }
        } else if (cancel) {
          const hidden = hiddenCurrent ? await ev(() => localStorage.getItem('barkbot.hiddenBots')) : null;
          try {
            if (hiddenCurrent) await ev((id) => localStorage.setItem('barkbot.hiddenBots', JSON.stringify([id])), ada);
            await press('Bea', 'click', ada, '', true, []);
            if (hiddenCurrent) precondition('Ada is hidden locally before picking her again',
              await ev((id) => localStorage.getItem('barkbot.hiddenBots') === JSON.stringify([id]), ada));
            if (wave === 'current' || hiddenCurrent) await press('Ada', 'click', ada, '', true, []);
          } finally {
            if (hiddenCurrent) await ev((h) => h === null ? localStorage.removeItem('barkbot.hiddenBots') : localStorage.setItem('barkbot.hiddenBots', h), hidden);
          }
          if (wave === 'Back') {
            const before = await state();
            precondition('Back starts on the extra entry with Ada still open and no traversal yet',
              before.early && own(before, ada) && before.text === '' && !before.entries.length
              && before.entry !== original && before.hash === '#pick-early' && before.pops === 0, before);
            await ev(() => history.back());
            await until(async () => {
              const s = await state();
              return s.pops === 1 && s.entry === original && !s.hash;
            }, 30000, 'Back to reach the original Ada entry in the same document');
          }
          // A late Bea can never stand in for this wave's first live pick.
          next = await ev(() => document.querySelector('.rail-main button.rail-tile')?.dataset.pickBot);
          precondition('the Main Bot is a third choice', next && next !== ada && next !== bea, next);
        } else {
          if (draft) {
            precondition('Ada has focus and no words in the server box or storage before typing', await ev((id) => {
              const box = document.querySelector('.convo > .composer-wrap .prompt');
              box.focus();
              return box === document.activeElement && box.dataset.bot === id && !box.barkbotTaken && !box.innerText.trim()
                && !sessionStorage.getItem('barkbot.early.' + id) && !localStorage.getItem('barkbot.draft.' + id);
            }, ada));
            await page.send('Input.insertText', { text: draft });
          } else await press('BarkBot', 'click', ada, '', true, []);
          await press('Bea', wave, ada, draft, true, []);
        }
        const held = await state();
        precondition(wave + ': Ada still owns the box before the modules run',
          held.early && own(held, ada) && held.text === draft && !held.entries.length
          && held.entry === original && held.pops === (wave === 'Back' ? 1 : 0), held);
      } finally {
        // Disabling interception releases all paused requests, including any still arriving.
        await page.send('Fetch.disable');
      }
      if (wave === 'control' || cancel) {
        if (cancel) await until(async () => (await state()).live, 30000, 'the first live conversation after ' + wave);
        else await arrives(ada, '');
        const first = await state();
        check(wave + ': Ada stays open without a push until the first live pick',
          first.live && own(first, ada) && first.text === '' && !first.entries.length, first);
        await press(label(next), 'click', ada, '', false, []);
      }
      await arrives(next, '');
      await press('Ada', 'click', next, '', false, [next]);
      await arrives(ada, draft);
      const back = await state();
      check(wave + ': only ' + label(next) + ' opened, then the live return to Ada with her own words once and nothing sent',
        own(back, ada) && back.live && back.text === draft && stub.sent.length === sent
        && JSON.stringify(back.entries) === JSON.stringify([next, ada]), back);
    } catch (error) {
      // A missed destination is a red of its own. Still exercise the other way of opening a bot.
      check(wave + ' completed every press and reached both live conversations', false, error.message);
    } finally {
      await open(gate);
      await until(() => ev(() => location.pathname === '/gate/oracle-turn-1040' && !window.__railProbe), 30000, 'the probe document to leave');
      if (draft) await ev((id) => {
        sessionStorage.removeItem('barkbot.early.' + id);
        localStorage.removeItem('barkbot.draft.' + id);
        localStorage.removeItem('barkbot.draftid.' + id);
        for (const k of Object.keys(localStorage)) if (k.startsWith('barkbot.own.' + id + '.')) localStorage.removeItem(k);
      }, ada);
    }
  }
}
