// The server's bot buttons, before React hears a click. Hold scripts across the first navigation too:
// Bea must already be open in the page the server sends. Only the stand-in Barkpark is used.
import { hands } from './keep-words.mjs';
import { writeSync } from 'node:fs';

export async function pressEarly(rule) {
  const { check, precondition, base, until, page, leave, click, stub, rec, host, ada, bea } = rule;
  // The page deadline exits the worker without unwinding this rule. Keep the
  // call site in Node so reporting the stall needs no answer from the page.
  let last;
  const trace = (name, run) => (...args) => {
    last = new Error('press-early: ' + name);
    return run(...args);
  };
  const ev = trace('evaluate', rule.ev), open = trace('open Ada', rule.open), tileOf = trace('locate tile', rule.tileOf);
  const { write, clear } = hands(rule);
  const sent = stub.sent.length, start = `${base}/?bot=${ada}`;
  const state = () => ev(() => {
    const tile = document.querySelector('.rail-tile[aria-current="page"]');
    return {
      header: document.querySelector('.bot-pill [role=heading]')?.textContent, url: location.pathname + location.search,
      current: tile?.getAttribute('aria-label').split(', ')[0],
      box: document.querySelector('.convo > .composer-wrap .prompt')?.innerText,
      live: !!tile && Object.keys(tile).some((k) => k.startsWith('__reactProps$')),
      mark: window.__railPage, hit: window.__railHit, stopped: window.__railSubmit?.defaultPrevented,
    };
  });
  const on = (s, name, id) => s.header === name && s.current === name && s.url === `/?bot=${id}`;
  const mark = (name) => ev((n) => {
    window.__railPage = n;
    document.addEventListener('click', (e) => { window.__railHit = e.target.closest('.rail-tile')?.getAttribute('aria-label').split(', ')[0]; }, true);
    document.addEventListener('submit', (e) => { window.__railSubmit = e; }, true);
  }, name);
  const press = async (name) => {
    const at = await tileOf(name);
    precondition(`${name}'s tile is there`, at, await state());
    await click(...at);
  };
  const history = async () => {
    const { currentIndex: i, entries } = await page.send('Page.getNavigationHistory');
    return { id: entries[i].id, previous: entries[i - 1]?.id, index: i };
  };
  // Chrome drops the oldest entry at 50. In either case the one immediately before Bea must be this very Ada.
  const one = (a, b) => b.previous === a.id && b.index === Math.min(a.index + 1, 49);
  const ready = () => until(async () => (await state()).live, 30000, 'React to own the current tile');

  // As in type-early, the listener stays on this connection. Let other rules handle their own pauses.
  let armed = false, holding = false, scripts = [], pending, resumeError;
  const resume = (requestId) => page.send('Fetch.continueRequest', { requestId }).catch((error) => {
    if (!/Invalid InterceptionId/i.test(error.message)) resumeError ??= error; // a later press may have cancelled it
  });
  const release = () => { holding = false; return Promise.all(scripts.splice(0).map(resume)); };
  page.on('Fetch.requestPaused', ({ requestId, networkId, resourceType, request }) => {
    if (!armed) return;
    if (resourceType === 'Document') pending = { requestId, networkId, url: request.url };
    else if (holding) scripts.push(requestId);
    else resume(requestId);
  });
  const early = async (work, holdBea = false) => {
    await ev(() => { window.__railPage = 'before reload'; });
    const patterns = [{ urlPattern: '*', resourceType: 'Script' }];
    if (holdBea) patterns.push({ urlPattern: `*bot=${bea}`, resourceType: 'Document' });
    await page.send('Fetch.enable', { patterns });
    armed = holding = true;
    pending = undefined;
    try {
      await leave(() => page.send('Page.reload', {}));
      await until(async () => { const s = await state(); return scripts.length && !s.mark && s.box !== undefined; }, 15000, "Ada's new page with scripts held");
      const s = await state();
      precondition('Ada is open with an empty box before React', on(s, 'Ada', ada) && !s.live && s.box === '', s);
      if (!holdBea) await mark('Ada');
      await work();
    } finally {
      await release();
      if (pending) await resume(pending.requestId);
      armed = false;
      await page.send('Fetch.disable');
      if (resumeError) throw resumeError;
    }
    await ready();
  };

  await open(start);
  let before, bare;
  await early(async () => {
    before = await history();
    await press('Bea');
    await until(async () => {
      const s = await state();
      // On the old rail the click landed but there was no submission. Report Ada instead of timing out.
      return (!s.mark && s.box !== undefined) || (s.hit === 'Bea' && s.stopped === undefined);
    }, 15000, "Bea's server page after the early press on Ada's page");
    bare = await history();
    const s = await state();
    check('one early press opens Bea before React, one entry on, without sending', !s.mark && !s.live && on(s, 'Bea', bea) && one(before, bare) && stub.sent.length === sent, { s, before, bare });
    if (!s.mark) await mark('Bea');
  });
  const after = await state(), now = await history();
  check('Bea stays open in that document with one entry and no send', after.mark === 'Bea' && on(after, 'Bea', bea) && one(before, now) && stub.sent.length === sent, { after, before, now });
  if (after.mark !== 'Bea') return; // already red, and Back would leave the test page
  await leave(() => ev(() => window.history.back()));
  await until(async () => on(await state(), 'Ada', ada), 15000, 'Back to Ada');
  await ready();
  check('Back goes straight to Ada', (await history()).id === before.id, await state());

  await early(async () => {
    await press('Ada');
    const same = await state();
    check('pressing the open bot submits nothing and keeps this page', same.hit === 'Ada' && same.mark === 'Ada' && !same.live && same.stopped === undefined && on(same, 'Ada', ada), same);
    await write('for Ada');
    const typed = await state();
    precondition('words stand in the box before React', !typed.live && typed.box === 'for Ada', typed);
    await press('Bea');
    const kept = await state();
    check('a press with words in the box stays in this document with those words', kept.hit === 'Bea' && kept.mark === 'Ada' && kept.stopped && !kept.live && on(kept, 'Ada', ada) && kept.box === typed.box, kept);
  });
  const kept = await state();
  check('Ada still has the words once live', kept.mark === 'Ada' && kept.box === 'for Ada' && stub.sent.length === sent, kept);
  await clear();
  before = await history();
  await press('Bea');
  await until(async () => on(await state(), 'Bea', bea), 10000, 'the live pick of Bea');
  const picked = await state(), next = await history();
  check('a live press opens Bea in this document, one entry on, without sending', picked.live && picked.mark === 'Ada' && one(before, next) && stub.sent.length === sent, { picked, before, next });

  // Bea's document stays on the wire while the next press lands: first before React, then after it.
  const bots = stub.prefs.get('barkbot.bots'), cy = crypto.randomUUID();
  // A renderer command (including tileOf or ready) can wait for the very navigation
  // we are holding. Take the coordinates first and let Ada report from the page.
  let race;
  page.on('Runtime.consoleAPICalled', ({ args }) => {
    if (!race || args[0]?.value !== race.tag) return;
    const what = args[1]?.value;
    if (what === 'bea' || what === 'ready' || (race.second && (what === 'pressed' || what === 'picked'))) race[what] = true;
  });
  page.on('Page.frameNavigated', ({ frame }) => {
    if (race?.second && !frame.parentId && frame.url === `${base}/?bot=${cy}`) race.arrived = true;
    if (race && !frame.parentId && frame.url === `${base}/?bot=${bea}`) race.beaEnded = 'landed';
  });
  page.on('Network.loadingFailed', ({ requestId, canceled, errorText }) => {
    if (race && race.beaEnded !== 'landed' && requestId === pending?.networkId) race.beaEnded = canceled || errorText === 'net::ERR_ABORTED' ? 'cancelled' : errorText;
  });
  const overtake = async (live) => {
    const first = await tileOf('Bea'), second = await tileOf('Cy'), tag = crypto.randomUUID();
    precondition('Bea and Cy are both there on Ada', first && second, await state());
    await ev((tag, live, ada, bea, cy) => {
      window.__railPage = 'Ada';
      let frame;
      const owns = (id, react) => {
        const tile = document.querySelector('.rail-tile[aria-current="page"]');
        return window.__railPage === 'Ada' && tile?.value === id && Object.keys(tile).some((k) => k.startsWith('__reactProps$')) === react;
      };
      const whenLive = (id, name, what) => {
        if (owns(id, true) && location.pathname + location.search === '/?bot=' + id &&
            document.querySelector('.bot-pill [role=heading]')?.textContent === name) console.debug(tag, what);
        else frame = requestAnimationFrame(() => whenLive(id, name, what));
      };
      const hit = (e) => {
        if (!e.isTrusted) return;
        const id = e.target.closest('.rail-tile')?.value;
        if (id === bea && owns(ada, false)) {
          console.debug(tag, 'bea');
          if (live) whenLive(ada, 'Ada', 'ready');
        }
        if (id === cy && owns(ada, live)) {
          console.debug(tag, 'pressed');
          if (live) whenLive(cy, 'Cy', 'picked');
        }
      };
      document.addEventListener('click', hit, true);
      window.__railOff = () => {
        document.removeEventListener('click', hit, true);
        removeEventListener('pagehide', window.__railOff);
        if (frame) cancelAnimationFrame(frame);
        delete window.__railPage;
        delete window.__railOff;
      };
      addEventListener('pagehide', window.__railOff);
    }, tag, live, ada, bea, cy);
    precondition('no request for Bea before her press', !pending, {});
    race = { tag };
    await click(...first);
    await until(() => race.bea && pending?.url === `${base}/?bot=${bea}`, 10000, "Bea's document on its way");
    if (live) {
      await release();
      await until(() => race.ready, 30000, "React to own Ada's tile while Bea is loading");
    }
    precondition('Bea is still on the wire before Cy', (!live || !!pending.networkId) && !race.beaEnded, race);
    race.second = true;
    await click(...second);
    if (live) {
      await until(() => race.pressed && race.picked, 10000, 'the live pick of Cy on Ada');
    } else {
      await until(async () => {
        if (!race.pressed || !race.arrived) return false;
        const s = await state();
        return !s.live && !s.mark && s.box !== undefined && on(s, 'Cy', cy);
      }, 15000, "Cy's server page before React");
    }
  };
  const report = () => writeSync(2, `${last.stack}\n${JSON.stringify({ armed, holding, scripts: scripts.length, interceptedBea: !!pending, race })}\n`);
  process.once('exit', report);
  try {
    stub.prefs.set(`barkbot.bot.${cy}`, rec('Cy', host, null));
    stub.prefs.set('barkbot.bots', { ids: [...bots.ids, cy] });
    await page.send('Runtime.enable');
    await page.send('Network.enable');
    await open(start);
    await early(() => overtake(false), true);
    const last = await state();
    check('a second early press wins while Bea is loading, and neither sends', last.live && !last.mark && on(last, 'Cy', cy) && stub.sent.length === sent, last);

    await open(start);
    await early(() => overtake(true), true);
    // Even after Fetch lets Bea go, a snapshot of Cy alone cannot rule out a late landing.
    await until(() => race.beaEnded, 10000, "an end to Bea's document").catch(() => {});
    // Say which end was seen before asking the page again; only a cancelled Bea is a pass.
    const beaEnd = ['landed', 'cancelled'].includes(race.beaEnded) ? race.beaEnded : 'unknown';
    console.error('press-early Bea:', beaEnd, JSON.stringify(race));
    const late = await state();
    check('a live press wins over the early one: Bea does not land on top of Cy', late.live && late.mark === 'Ada' && on(late, 'Cy', cy) && stub.sent.length === sent && beaEnd === 'cancelled', { beaEnd, late, race });
  } catch (error) {
    console.error('press-early race', error.message, JSON.stringify({ race, interceptedBea: !!pending }));
    throw error;
  } finally {
    process.off('exit', report);
    stub.prefs.set('barkbot.bots', bots);
    stub.prefs.delete(`barkbot.bot.${cy}`);
    race = undefined;
    try { await ev(() => window.__railOff?.()); }
    finally { await Promise.all([page.send('Runtime.disable'), page.send('Network.disable')]); }
  }
}
