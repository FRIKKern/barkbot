import { PINNED_VERSION } from './pinned-version.mjs';

// An address whose ?bot= names no bot in the rail opens the first bot (loadChat), and the page then
// puts the address right: ?bot=<first bot's id>, in place, with no new history entry, so a reload
// or a copied link names the bot that is open (app/src/routes/index.tsx). Before, the address kept
// the unknown id. `first` is the rail's first bot and `other` another bot ({name, id}); the page
// starts on `other`, so going back after the fix lands on `other`, never on the unknown id.
// Control: `other`'s own ?bot= stays as it is.
// Last, Back while a picked bot is loading. Before, `other`'s page stayed empty and its box shut, with the picked bot in the rail.
export async function botAddress({ check, precondition, ev, open, base, until, wait, live, stub, page, key, first, other }) {
  const UNKNOWN = 'c3d4e5f6-a7b8-4c9d-8e0f-0a0b0c0d0e99';
  const at = () => ev(() => new URLSearchParams(location.search).get('bot'));
  await open(`${base}/?bot=${other.id}`);
  await until(async () => (await live()).header === other.name, 15000, `${other.name}'s page`).catch(() => {});
  await wait(500);
  const start = { header: (await live()).header, bot: await at() };
  precondition(`${other.name}'s page is open`, start.header === other.name, start);
  check(`control: ${other.name}'s own ?bot= stays as it is`, start.bot === other.id, start);

  await open(`${base}/?bot=${UNKNOWN}`);
  await until(async () => (await live()).header === first.name && (await at()) === first.id, 15000, 'the address put right').catch(() => {});
  await wait(500);
  const fixed = { header: (await live()).header, bot: await at() };
  await ev(() => history.back());
  await until(async () => (await at()) !== first.id, 10000, 'going back').catch(() => {});
  await wait(500);
  const back = await at();
  check(`opening /?bot=<unknown id> ends on ?bot=<first bot id> with no new history entry (going back lands on ${other.name}, not the unknown id)`,
    fixed.header === first.name && fixed.bot === first.id && back === other.id, { fixed, back });

  // Back while a picked bot's page is still loading: the page's own reads are held, `first` is pressed and Back goes to `other`,
  // whose page was up all the time. Then the reads are let go: `first`'s come too late and change nothing.
  const look = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    rail: document.querySelector('.rail-tile[aria-current="page"]')?.getAttribute('aria-label').split(', ')[0] ?? null,
    log: !!document.querySelector('main.convo [role=log]'),
    held: window.__heldReads ?? null,
    ready: document.querySelector('main.convo [role=log]')?.hasAttribute('data-hydrated') ?? false,
  }));
  const on = (l, b) => l.bot === b.id && l.header === b.name && l.rail === b.name;
  // The Back above may have loaded the page anew: a press before React has the rail is not heard.
  await until(async () => { const l = await look(); return on(l, other) && l.log && l.ready; }, 15000, `${other.name}'s page again`).catch(() => {});
  const before = await look();
  precondition(`${other.name}'s page is there again after Back, and React has its rail`, on(before, other) && before.log && before.ready, before);
  try {
    const pressed = await ev((name) => {
      const tile = [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
      if (!tile) return false;
      const real = window.fetch, go = new Promise((ok) => (window.__letReads = ok));
      window.__heldReads = 0;
      window.fetch = async (...x) => { window.__heldReads++; await go; return real(...x); };
      window.__realReads = real;
      tile.click();
      return true;
    }, first.name);
    precondition(`${first.name} is in the rail to be pressed`, pressed, await look());
    await until(async () => { const l = await look(); return on(l, first) && l.held > 0; }, 5000, `${first.name} to load`).catch(() => {});
    const loading = await look();
    precondition(`${first.name} is pressed and its page is not there yet: the rail and the name say ${first.name}, the conversation is empty`, on(loading, first) && !loading.log && loading.held > 0, loading);
    await ev(() => history.back());
    await until(async () => on(await look(), other), 4000, `${other.name} in the rail again`).catch(() => {});
    await ev(() => { window.fetch = window.__realReads; window.__letReads(); });
    await wait(800);
    const again = await look();
    check(`Back while ${first.name}'s page is loading: ${other.name}'s conversation is there again, and the rail, the name and the address all say ${other.name}`,
      on(again, other) && again.log, { loading, again });
  } finally {
    await ev(() => { if (window.__realReads) { window.fetch = window.__realReads; window.__letReads?.(); } }).catch(() => {});
  }

  // A missing path has no .app to hydrate. Wait for the link's style before measuring it.
  await ev(() => { setTimeout(() => location.assign('/no-such-page'), 0); });
  const lost = () => ev(() => {
    const a = document.querySelector('main a'), r = a?.getBoundingClientRect();
    return { path: location.pathname, says: document.querySelector('main h1')?.textContent,
      link: a?.getAttribute('href'), label: a?.innerText, tall: r?.height ?? 0, app: !!document.querySelector('.app') };
  });
  await until(async () => {
    const l = await lost();
    return l.path === '/no-such-page' && l.tall >= 44;
  }, 15000, 'the missing page and its styled link');
  const nowhere = await lost();
  await ev(() => { const a = document.querySelector('main a'); setTimeout(() => a.click(), 0); });
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page from there`);
  const home = await lost();
  home.header = (await live()).header;
  check(`a missing page says so, with a link a finger can hit that opens ${first.name}`,
    nowhere.path === '/no-such-page' && !nowhere.app && nowhere.says === 'There is no page here' &&
    nowhere.link === '/' && nowhere.label === 'Open BarkBot' && nowhere.tall >= 44 &&
    home.path === '/' && home.app && home.header === first.name, { nowhere, home });

  // A pick can show its cached conversation while loadChat refreshes it. The heading
  // alone also changes on a cold pick, before the new editor can take a single word.
  const editor = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      bot: p?.dataset.bot, text: p?.innerText, same: !!p && p === window.__typing,
      log: !!document.querySelector('main.convo [role=log]'), address: new URLSearchParams(location.search).get('bot'),
      notice: document.querySelector('.chat-error')?.innerText ?? '',
    };
  });
  const mounted = (s, b) => s.log && s.bot === b.id && s.address === b.id;
  const pick = (b) => ev((name) => [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name).click(), b.name);
  // A version belongs to the tab. Hold only that fetch, leaving the real pick,
  // transcript and computer polling free to finish while the answer waits.
  const settings = stub.prefs.get('barkbot.settings'), hosts = stub.hosts;
  const version = '9ea20bf', offer = `A newer BarkBot is running (${version}) Reload`;
  const update = () => ev(() => ({
    note: document.querySelector('.chat-error')?.textContent.trim() ?? '',
    reload: [...document.querySelectorAll('.chat-error button')].filter((b) => b.textContent === 'Reload').length,
    asked: window.__version.asked, held: window.__version.pending.length,
  }));
  const show = async () => {
    const count = (await update()).asked;
    await ev(() => document.dispatchEvent(new Event('visibilitychange')));
    await until(async () => (await update()).held > 0, 4000, 'the automatic check');
    const got = await update();
    precondition('one version request on showing the page', got.asked === count + 1 && got.held === 1, got);
  };
  const answer = async (build, status = 200) => {
    await ev(([build, status]) => window.__version.pending.shift()(Response.json({ build }, { status })), [build, status]);
    await wait(250);
  };
  const offered = (s) => s.note.includes(offer) && s.reload === 1;
  try {
    stub.prefs.set('barkbot.settings', { ...settings, autoUpdates: true });
    for (const delayed of [false, true]) {
      await open(`${base}/?bot=${first.id}`);
      await until(async () => mounted(await editor(), first), 10000, 'Ada ready before the automatic check');
      const clean = await ev(() => {
        const real = window.fetch;
        const v = window.__version = { asked: 0, pending: [], restore: () => {
          window.fetch = real;
          v.pending.splice(0).forEach((ok) => ok(Response.json({ build: null })));
          delete window.__version;
        } };
        window.fetch = (...args) => {
          const target = new URL(args[0] instanceof Request ? args[0].url : args[0], location.href);
          if (target.origin !== location.origin || target.pathname !== '/api/version') return real(...args);
          v.asked++;
          return new Promise((ok) => v.pending.push(ok));
        };
        return !document.hidden && !performance.getEntriesByType('resource').some((r) => new URL(r.name).pathname === '/api/version');
      });
      try {
        precondition('visible page with no version request on mount', clean && !(await update()).reload, await update());
        await show();
        if (!delayed) {
          await answer(version);
          await until(async () => offered(await update()), 4000, 'Reload before the pick');
        }
        await pick(other);
        await until(async () => mounted(await editor(), other) && (await live()).header === other.name &&
          await ev(() => !!document.querySelector('.transcript .bubble')), 10000, 'Bea and her transcript');
        const picked = await update();
        if (delayed) await answer(version);
        await wait(300);
        const after = await update();
        check(`the update answered ${delayed ? 'after' : 'before'} the pick stays with Bea without a second check`,
          picked.held === Number(delayed) && after.asked === 1 && offered(after) && mounted(await editor(), other), { picked, after });
        if (!delayed) continue;
        await show();
        await answer(null, 503);
        check('a failed check leaves Reload in place', offered(await update()), await update());
        for (const build of [PINNED_VERSION, null]) {
          await show();
          await answer(build);
          const cleared = await update();
          check(`a ${build ? 'current' : 'nameless'} build clears Reload`, !cleared.reload && !cleared.note.includes(version), cleared);
          await show();
          await answer(version);
          await until(async () => offered(await update()), 4000, 'the newer build named again');
        }
        stub.hosts = hosts.map((h) => ({ ...h, online: false }));
        await until(async () => (await update()).note.includes('unreachable'), 9000, 'the computer poll to report offline');
        const offline = await update();
        stub.hosts = hosts;
        await until(async () => offered(await update()), 9000, 'the computer back and Reload visible');
        check('a computer notice takes priority until the computer returns', !offline.reload && offered(await update()), offline);
        await show();
        await ev(() => {
          const channel = new BroadcastChannel('barkbot.settings');
          channel.postMessage({ field: 'autoUpdates', on: false });
          channel.close();
        });
        await until(async () => !(await update()).reload, 4000, 'turning automatic updates off');
        const off = await update();
        await answer(version);
        await ev(() => document.dispatchEvent(new Event('visibilitychange')));
        await wait(300);
        const stopped = await update();
        check('off clears the offer, ignores the old response and stops checking', !stopped.reload && stopped.asked === off.asked && !stopped.held, stopped);
      } finally {
        await ev(() => window.__version?.restore()).catch(() => {});
      }
    }
  } finally {
    stub.hosts = hosts;
    if (settings === undefined) stub.prefs.delete('barkbot.settings'); else stub.prefs.set('barkbot.settings', settings);
  }
  const warm = async () => {
    await open(`${base}/?bot=${other.id}`);
    await until(async () => mounted(await editor(), other), 10000, 'the first Bea visit');
    const n = stub.opened.length;
    await pick(first);
    await until(async () => stub.opened.slice(n).includes(first.session) && mounted(await editor(), first), 10000, 'Ada between visits');
  };
  const record = `barkbot.bot.${other.id}`;
  for (const [read, viaAda] of [[record, false], ['barkbot.bots', false], [record, true]]) {
    await warm();
    const n = stub.readKeys.length, s = stub.sent.length, to = stub.to.length, requests = stub.keyed.length;
    const held = stub.pauseRead = { key: read };
    const reads = () => stub.readKeys.slice(n).filter((k) => /^barkbot\.bot[s.]/.test(k));
    const prefix = 'Only Bea', suffix = ' should see this';
    let typed;
    try {
      await pick(other);
      await until(async () => !!held.release && mounted(await editor(), other), 4500, 'Bea mounted during the held read').catch(() => {});
      const during = await editor();
      precondition('a refresh overlaps the mounted Bea editor and log', !!held.release && mounted(during, other), { during, read, reads: reads() });
      await ev(() => { window.__typing = document.querySelector('.convo > .composer-wrap .prompt'); window.__typing.focus(); });
      await page.send('Input.insertText', { text: prefix });
      typed = await editor();
      precondition('the prefix landed before release', typed.same && typed.text === prefix && mounted(typed, other), { typed, read, reads: reads() });
    } finally {
      stub.pauseRead = null;
      held.release?.();
    }
    const unread = (x) => /bots could not be read/.test(x.notice);
    await until(async () => { const x = await editor(); return unread(x) || !x.same; }, 8000, 'the failed refresh to answer').catch(() => {});
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.focus());
    await page.send('Input.insertText', { text: suffix });
    const after = await editor();
    const kept = mounted(after, other) && after.same && after.text === prefix + suffix && unread(after) && stub.keyed.length === requests;
    check(`failed ${read} keeps Bea's editor, notice, address and every word without sending`, kept, { typed, after, reads: reads(), to: stub.to.slice(to) });
    if (!kept) continue; // never press Enter in the wrong box

    // Leave while the failed result is still current. Only now can the router
    // cache a substitute under Bea's address and send a later pick back to Ada.
    if (viaAda) {
      const from = stub.opened.length, before = stub.readKeys.length;
      await pick(first);
      await until(async () => stub.opened.slice(from).includes(first.session) && stub.readKeys.slice(before).includes(record) && mounted(await editor(), first), 10000, 'Ada after the failed refresh');
      const ada = await editor();
      check('the failed refresh leaves no words for Ada', !ada.text && stub.keyed.length === requests, { ada });
    }
    const next = stub.readKeys.length;
    if (viaAda) {
      const hosts = stub.hostReads, previous = stub.holdHosts;
      let resume;
      stub.holdHosts = new Promise((ok) => { resume = ok; });
      try {
        await pick(other);
        await until(() => stub.hostReads > hosts, 5000, 'the fresh read on returning to Bea');
        await wait(250); // give a cached substitute time to run the address repair
        const pending = await look();
        check('returning to Bea stays addressed to Bea while her fresh read waits', on(pending, other) && !pending.log, { pending });
      } finally {
        stub.holdHosts = previous;
        resume();
      }
    } else {
      // The router hears replaceState on the current entry and runs its loader again.
      await ev(() => history.replaceState(history.state, '', location.href));
    }
    const ready = (x) => stub.readKeys.slice(next).includes(record) && mounted(x, other) && !unread(x) && x.text === prefix + suffix;
    await until(async () => ready(await editor()), 10000, 'the successful refresh').catch(() => {});
    const recovered = await editor();
    const correct = ready(recovered) && (viaAda ? on(await look(), other) : recovered.same) && stub.keyed.length === requests;
    check(viaAda ? 'the next pick restores the unsent draft in Bea alone' : 'the recovered draft stays in the same Bea editor', correct, { recovered, reads: reads() });
    if (!correct) continue;
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
    await key('Enter');
    await until(() => stub.sent.length > s, 8000, 'the explicit send').catch(() => {});
    const sent = stub.sent.slice(s).map((m) => m.content), destinations = stub.to.slice(to);
    console.log('  Held refresh and recovered destination', { read, reads: reads(), sent, destinations });
    check('after recovery one complete message reaches Bea alone', stub.keyed.length === requests + 1 && sent.length === 1 && sent[0] === prefix + suffix && destinations.length === 1 && destinations[0] === other.session, { sent, destinations, reads: reads() });
    await until(() => ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), 5000, 'the send answered');
  }

  // The fourth held refresh fails the computers, not a preference. On a cold pick
  // the same failure must still show Check again. In between, take back a pick
  // while its successful answer is still on the way, as in the two-press crash.
  const warning = 'Barkpark could not be read just now, so this may not be the latest.';
  for (const visit of ['cached', 'two presses', 'cold', 'scrolling']) {
    const back = visit === 'two presses', cold = visit === 'cold', bot = back ? first : other;
    const scrolling = visit === 'scrolling';
    const words = `Only ${bot.name}` + (scrolling ? ' can read this long draft.'.repeat(160) : '');
    const offset = scrolling ? Math.floor(words.length / 2) : 2;
    const { holdHosts, failHosts } = stub, held = Promise.withResolvers();
    const requests = stub.keyed.length, sent = stub.sent.length, destinations = stub.to.length;
    const quiet = () => stub.keyed.length === requests && stub.sent.length === sent && stub.to.length === destinations;
    const read = () => ev((warning, offset) => {
      const r = window.__refresh, box = document.querySelector('.convo > .composer-wrap .prompt');
      const log = document.querySelector('main.convo [role=log]'), caret = getSelection();
      const notes = [...document.querySelectorAll('.chat-error')].filter((n) => n.textContent.includes(warning));
      const buttons = notes[0]?.querySelectorAll('button'), button = buttons?.[0];
      return {
        address: new URLSearchParams(location.search).get('bot'), bot: box?.dataset.bot,
        name: document.querySelector('.who-name')?.value, text: box?.innerText,
        talk: log?.querySelector('.bubble-text')?.textContent, log: log?.dataset.botId,
        same: !!box && box === r.box && !!log && log === r.log,
        place: !!box && box === document.activeElement && caret.isCollapsed && box.contains(caret.anchorNode) && caret.anchorOffset === offset,
        draftTop: box?.scrollTop,
        notices: notes.length, alert: notes[0]?.getAttribute('role') === 'alert',
        exact: notes[0]?.textContent === (button ? warning + ' ' + button.textContent : warning),
        action: buttons?.length === 1 && button.getAttribute('aria-label') === 'Check again' && !button.disabled && button.tabIndex === 0,
        label: button?.innerText, disabled: button?.getAttribute('aria-disabled'), top: log?.scrollTop,
        focused: !!button && document.activeElement === button, inLog: !!log && document.activeElement === log,
        checks: document.querySelectorAll('.chat-error button[aria-label="Check again"]').length,
        panel: document.querySelector('.load-failed h1')?.textContent, retry: document.querySelector('.load-failed button')?.textContent,
        held: r.held, late: r.late, returned: r.returned, failures: r.failures,
        sameAlert: !!r.spoken && notes[0] === r.note && notes[0].firstChild === r.spoken,
      };
    }, warning, offset);
    const here = (x) => x.address === bot.id && x.bot === bot.id && x.name === bot.name &&
      x.log === bot.id && x.talk === (back ? 'apples please' : 'bananas please') && !x.panel;
    const write = async () => {
      await ev(() => {
        const r = window.__refresh;
        r.box = document.querySelector('.convo > .composer-wrap .prompt');
        r.box.focus();
      });
      await page.send('Input.insertText', { text: words });
      await ev((offset) => getSelection().collapse(document.createTreeWalker(window.__refresh.box, NodeFilter.SHOW_TEXT).nextNode(), offset), offset);
    };
    try {
      if (visit === 'cached' || scrolling) await warm();
      else await open(`${base}/?bot=${first.id}`);
      await until(async () => mounted(await editor(), first) && on(await look(), first), 10000, 'Ada before the pick');
      // Hold the page calls for the final pick before they reach the server. This lets
      // the transcript open its own stream even if it needs a fresh computer check.
      await ev(([id, away, session]) => {
        const real = window.fetch, start = Promise.withResolvers(), late = Promise.withResolvers();
        const r = window.__refresh = { failures: 0, start: start.resolve, release: late.resolve, restore() {
          window.fetch = real;
          start.resolve();
          late.resolve();
          r.restoreScroll?.();
          delete window.__refresh;
        } };
        window.fetch = async (url, init) => {
          if (init?.method !== 'GET' || init.headers?.get?.('x-tsr-serverFn') !== 'true') return real(url, init);
          const search = new URL(url instanceof Request ? url.url : url, location.href).search;
          if (search.includes(id)) { r.held = true; await start.promise; }
          const answer = await real(url, init);
          if (search.includes(id)) {
            const body = await answer.clone().text();
            if (body.includes('loadFailure') && body.includes('unavailable')) r.failures++;
          }
          if (away && search.includes(away) && (await answer.clone().text()).includes(session)) {
            r.late = true;
            await late.promise;
            r.returned = true;
          }
          return answer;
        };
      }, [bot.id, back && other.id, other.session]);
      const start = await read();
      precondition('no failure or warning before the pick', !start.panel && !start.notices && !start.checks && !start.held && !start.late, start);
      if (back) {
        await until(async () => here(await read()), 10000, "Ada's conversation before leaving");
        await write();
        await pick(other);
        await until(async () => {
          const l = await look();
          const x = await read();
          return on(l, other) && !l.log && x.late && !x.returned && !x.held;
        }, 10000, "Bea's answer held while her page is opening");
      }
      await pick(bot);
      await until(async () => {
        const x = await read();
        return x.held && (cold ? on(await look(), bot) && !x.log : here(x));
      }, 10000, `${visit}: the last pick waiting for its read`);
      const n = stub.readKeys.length, computers = stub.hostReads;
      stub.holdHosts = held.promise;
      await ev(() => window.__refresh.start());
      // Only the page asks for the legacy bot name. A computer poll alone is no proof.
      await until(() => stub.hostReads > computers && stub.readKeys.slice(n).includes('barkbot.bot'), 5000, 'the page reading the computers');
      if (!cold && !back) await write();
      await ev(() => { window.__refresh.log = document.querySelector('main.convo [role=log]'); });
      const during = await read();
      const kept = (x) => here(x) && x.same && x.place && x.text === words && quiet();
      precondition(`${visit}: no earlier result and the right page before the 503`,
        !during.failures && !during.panel && !during.notices && !during.checks && (cold ? !during.log && during.address === bot.id : kept(during)), during);
      stub.failHosts = 503;
      held.resolve();
      await until(async () => { const x = await read(); return x.failures === 1 && (x.panel || x.notices); }, 10000, `${visit}: the failed read to answer`);
      const after = await read();
      if (cold) {
        check("a failed first pick of Bea shows the failure page at Bea's address",
          after.address === other.id && after.panel === 'Could not load your bots' && after.retry === 'Check again' &&
          !after.log && !after.bot && !after.name && !after.notices && !after.checks && quiet(), after);
        continue;
      }
      const stayed = kept(after) && after.notices === 1 && after.alert && after.exact && on(await look(), bot);
      check(`${visit}: a 503 keeps ${bot.name}'s talk, name, box, caret, words and address with one warning and no send`, stayed, after);
      if (!stayed) continue;
      await ev((warning) => {
        window.__refresh.note = [...document.querySelectorAll('.chat-error')].find((n) => n.textContent.includes(warning));
        window.__refresh.spoken = window.__refresh.note.firstChild;
        window.__refresh.release(); // Bea's older, successful answer may come back now.
      }, warning);
      if (back) {
        await until(async () => (await read()).returned, 10000, "Bea's late answer to reach the page");
        const late = await read();
        check("Bea's late answer leaves Ada and her warning in place", kept(late) && late.sameAlert && late.exact && on(await look(), first), late);
      }
      const ready = (x) => x.checks === 1 && x.action && x.label === 'Check again' && x.disabled === 'false';
      const busy = (x) => x.checks === 1 && x.action && x.label === 'Checking…' && x.disabled === 'true';
      const saved = await read();
      check(`${visit}: the warning offers one Check again`, ready(saved), saved);
      if (!ready(saved)) continue;

      // Give even this short conversation a real scroll position. Hit the button with the
      // mouse: click() alone would miss a mousedown that took the caret out of Prompt.
      if (scrolling) await until(() => ev(() => {
        const { box } = window.__refresh;
        return box.scrollHeight > box.clientHeight + 320 && !box.closest('.composer').getAnimations().length;
      }), 5000, 'the long draft to have room to scroll');
      await ev((scrolling) => {
        const r = window.__refresh, { log, box } = r;
        const column = log.querySelector('.column'), padding = column.style.paddingTop, top = log.scrollTop;
        const draftTop = box.scrollTop;
        const scrolled = () => { r.scrolled = log.scrollTop; };
        const draftScrolled = () => { r.draftScrolled = box.scrollTop; };
        r.restoreScroll = () => {
          log.removeEventListener('scroll', scrolled);
          box.removeEventListener('scroll', draftScrolled);
          column.style.paddingTop = padding;
          log.scrollTop = top;
          box.scrollTop = draftTop;
        };
        log.addEventListener('scroll', scrolled);
        if (scrolling) {
          box.addEventListener('scroll', draftScrolled);
          box.scrollTop = 0;
          box.scrollTop = Math.floor(box.scrollHeight / 2) - 40;
        }
        column.style.paddingTop = '100vh';
        log.scrollTop = log.scrollHeight;
      }, scrolling);
      await until(() => ev((scrolling) => {
        const r = window.__refresh;
        return r.scrolled > 0 && !document.querySelector('.jump-latest') &&
          (!scrolling || (r.draftScrolled > 80 && r.draftScrolled === r.box.scrollTop));
      }, scrolling), 5000, 'the new end of the conversation and the first draft scroll');
      await ev(() => {
        const r = window.__refresh;
        r.scrolled = null;
        r.log.scrollTop -= 12;
      });
      await until(() => ev(() => {
        const r = window.__refresh;
        return r.scrolled === r.log.scrollTop && !!document.querySelector('.jump-latest');
      }), 5000, 'reading just above the end');
      const point = await ev(() => {
        const button = window.__refresh.note.querySelector('button');
        const rect = button.getBoundingClientRect(), x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        return document.elementFromPoint(x, y) === button ? { x, y } : null;
      });
      const before = await read();
      precondition('a visible idle button and a scrolled conversation before retry',
        point && before.top > 0 && before.failures === 1 && ready(before) && kept(before) && before.sameAlert, before);
      const readsSince = (n) => stub.readKeys.slice(n).filter((k) => k === 'barkbot.bot').length;
      // Keep the original stationary visits. In the extra visit both scroll events
      // must reach the page at the new positions before either read can answer.
      const move = async (start) => {
        await ev(() => {
          const r = window.__refresh;
          r.scrolled = r.draftScrolled = null;
          r.log.scrollTop -= 80;
          r.box.scrollTop -= 40;
        });
        await until(() => ev(() => {
          const r = window.__refresh;
          return r.scrolled === r.log.scrollTop && r.draftScrolled === r.box.scrollTop;
        }), 5000, 'both scroll events during Checking…');
        const moved = await read();
        precondition('both places changed while the same read waits',
          kept(moved) && busy(moved) && moved.top > 0 && moved.top < start.top &&
          moved.draftTop > 0 && moved.draftTop < start.draftTop, moved);
        return moved;
      };
      const samePlace = (x, at) => x.top === at.top && x.draftTop === at.draftTop;
      const positions = ({ top, draftTop }) => ({ top, draftTop });
      let atFailure = before, atRecovery;
      const retry = Promise.withResolvers(), from = stub.readKeys.length;
      stub.holdHosts = retry.promise;
      try {
        const left = { ...point, button: 'left', clickCount: 1 };
        try {
          await page.send('Input.dispatchMouseEvent', { ...left, type: 'mousePressed' });
        } finally {
          await page.send('Input.dispatchMouseEvent', { ...left, type: 'mouseReleased' });
        }
        await until(async () => readsSince(from) && busy(await read()), 5000, 'Checking… while the new read waits');
        const pending = await read();
        check(`${visit}: the mouse leaves the caret and scroll alone while checking`,
          kept(pending) && pending.sameAlert && samePlace(pending, before) && pending.failures === 1 && busy(pending), pending);
        if (scrolling) atFailure = await move(pending);
      } finally {
        stub.holdHosts = holdHosts;
        retry.resolve();
      }
      // The fetch counter advances before React draws the answer. See the button come back first.
      await until(async () => { const x = await read(); return x.failures === 2 && ready(x); }, 10000, 'Check again drawn after the second 503');
      const failed = await read();
      check(`${visit}: a failed Check again leaves the same warning, talk, words, caret and scroll`,
        kept(failed) && failed.sameAlert && failed.alert && failed.exact && failed.notices === 1 && ready(failed) &&
        samePlace(failed, atFailure) && readsSince(from) === 1 && on(await look(), bot), { failed, expected: positions(atFailure) });
      stub.failHosts = failHosts;
      const next = stub.readKeys.length, again = Promise.withResolvers();
      stub.holdHosts = again.promise;
      try {
        await ev(() => {
          const button = window.__refresh.note.querySelector('button');
          button.click();
          button.click();
        });
        await until(async () => readsSince(next) && busy(await read()), 5000, 'the recovery read in flight');
        const repeated = await read();
        check(`${visit}: another failure leaves the original alert and its text in place`,
          kept(repeated) && repeated.notices === 1 && repeated.alert && repeated.sameAlert && repeated.exact &&
          samePlace(repeated, scrolling ? failed : before) && busy(repeated) && repeated.failures === 2, repeated);
        if (scrolling) atRecovery = await move(repeated);
      } finally {
        stub.holdHosts = holdHosts;
        again.resolve();
      }
      await until(async () => stub.readKeys.slice(next).includes(`barkbot.bot.${bot.id}`) && !(await read()).notices, 10000, 'the next good read to clear the warning');
      const good = await read();
      const recovered = kept(good) && !good.notices && !good.checks && good.failures === 2 && readsSince(next) === 1 && on(await look(), bot);
      check(`${visit}: two quick presses start one read and the next good read clears only the warning`, recovered, good);
      if (scrolling) {
        check('a good Check again keeps the new conversation and draft scroll positions', samePlace(good, atRecovery),
          { actual: positions(good), expected: positions(atRecovery) });
        continue;
      }
      if (!recovered || back) continue;

      // A fresh outage after the mouse recovery. A key press really takes focus away
      // from Prompt. It must not fall through to the draft when its button goes.
      stub.failHosts = 503;
      const outage = stub.readKeys.length;
      await ev(() => history.replaceState(history.state, '', location.href));
      await until(async () => {
        const x = await read();
        return readsSince(outage) === 1 && x.failures === 3 && ready(x);
      }, 10000, 'the new warning after recovery');
      await ev(() => document.querySelector('.chat-error button[aria-label="Check again"]').focus());
      const focused = await read();
      precondition('Check again has focus before Enter', focused.focused && ready(focused) && focused.same && focused.text === words && quiet(), focused);
      stub.failHosts = failHosts;
      const enter = stub.readKeys.length;
      const event = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
      try {
        await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: '\r' });
      } finally {
        await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
      }
      await until(async () => stub.readKeys.slice(enter).includes(`barkbot.bot.${bot.id}`) && !(await read()).notices, 10000, 'Enter to clear the warning');
      const done = await read();
      check('Enter returns focus to the conversation without sending or losing the draft',
        readsSince(enter) === 1 && done.failures === 3 && here(done) && done.same && done.inLog &&
        !done.checks && !done.notices && done.text === words && on(await look(), bot) && quiet(), done);
    } finally {
      stub.failHosts = failHosts;
      stub.holdHosts = holdHosts;
      held.resolve();
      await ev(() => window.__refresh?.restore());
      await open(`${base}/?bot=${first.id}`); // also clear the unsent draft
    }
  }

  // An unrelated failed read must not turn a genuinely missing or foreign bot into a match.
  const original = stub.prefs.get(record), list = stub.prefs.get('barkbot.bots'), sessions = stub.sessions;
  const missing = `barkbot.bot.${UNKNOWN}`;
  for (const why of ['removed', 'foreign']) {
    await warm();
    try {
      stub.prefs.set('barkbot.bots', { ids: [...list.ids, UNKNOWN] });
      stub.fail.set(`GET ${missing}`, 500);
      if (why === 'removed') stub.prefs.delete(record);
      else stub.sessions = sessions.map((s) => s.id === other.session ? { ...s, execution_host_id: UNKNOWN } : s);
      const n = stub.readKeys.length;
      await pick(other);
      await until(async () => stub.readKeys.slice(n).includes(missing) && mounted(await editor(), first) && /bots could not be read/.test((await editor()).notice), 10000, 'Ada as the real fallback').catch(() => {});
      const fallback = await editor();
      check(`another unread record cannot keep a ${why} Bea`, stub.readKeys.slice(n).includes(missing) && mounted(fallback, first) && /bots could not be read/.test(fallback.notice), { fallback, reads: stub.readKeys.slice(n) });
    } finally {
      stub.fail.delete(`GET ${missing}`);
      stub.sessions = sessions;
      stub.prefs.set('barkbot.bots', list);
      stub.prefs.set(record, original);
    }
  }
}
