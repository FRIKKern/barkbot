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
  await until(async () => (await live()).header === other.name && (await at()) === other.id, 15000, `${other.name}'s page from there`).catch(() => {});
  const home = await lost();
  home.header = (await live()).header;
  home.bot = await at();
  check(`a missing page says so, with a link a finger can hit that reopens ${other.name}`,
    nowhere.path === '/no-such-page' && !nowhere.app && nowhere.says === 'There is no page here' &&
    nowhere.link === '/' && nowhere.label === 'Open BarkBot' && nowhere.tall >= 44 &&
    home.path === '/' && home.app && home.header === other.name && home.bot === other.id, { nowhere, home });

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
