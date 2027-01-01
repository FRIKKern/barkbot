// Use the Ada and Bea pair beside bot-address. Each open here keeps the browser's last bot.
// One account only: the app's server keeps the mark it has read for as long as it runs, so the stand-in cannot change account here.
// Two accounts in one browser: scripts/last-bot.test.mjs.
export async function lastBot({check, precondition, ev, open, base, until, page, key, stub, first, other}) {
  const visit = (path) => open(base + path, undefined, {keepLastBot: true});
  // The account's own key (app/src/chat/account.ts).
  const keyNow = () => ev(() => {
    try {
      const {first, now} = JSON.parse(localStorage.getItem('barkbot.account')) ?? {};
      return 'barkbot' + (first && now && now !== first ? '@' + now : '') + '.lastBot';
    } catch { return 'barkbot.lastBot'; }
  });
  const state = async () => ev((key) => {
    const current = document.querySelectorAll('.rail-tile[aria-current="page"]');
    return {
      heading: document.querySelector('.convo-head [role=heading]')?.textContent.trim(),
      current: current.length === 1 && current[0].dataset.pickBot,
      ready: !!document.querySelector('main.convo [role=log][data-hydrated]'),
      path: location.pathname, search: location.search, bot: new URLSearchParams(location.search).get('bot'),
      kept: (() => { try { return localStorage.getItem(key); } catch { return 'blocked'; } })(),
      length: history.length,
    };
  }, await keyNow());
  const on = (s, bot, address = bot.id) => s.ready && s.heading === bot.name && s.current === bot.id && s.bot === address;
  const see = async (bot, address = bot.id, kept) => {
    await until(async () => {
      const s = await state();
      return on(s, bot, address) && (kept === undefined || s.kept === kept);
    }, 15000, bot.name + ' live at the right address').catch(() => {});
    return state();
  };
  const bea = async () => {
    await visit('/?bot=' + other.id);
    const before = await see(other);
    precondition('Bea is open with her tile current', on(before, other), before);
    return before;
  };
  const clear = async () => {
    const cleared = await ev((key) => {
      try { localStorage.removeItem(key); return localStorage.getItem(key) === null; } catch { return false; }
    }, await keyNow());
    precondition('the last bot was cleared', cleared, {cleared});
  };
  const {prefs, sessions, hosts, tokenId} = stub;
  try {
    const before = await bea();
    const history = () => page.send('Page.getNavigationHistory');
    const start = await history();
    await visit('/');
    const after = await see(other);
    // history.length can already be at Chrome's limit. Count from the original entry too.
    const end = await history();
    const original = end.entries.findIndex((entry) => entry.id === start.entries[start.currentIndex].id);
    const added = end.currentIndex - original;
    check('open the plain address after Bea: her name, her tile and her address, with at most one new entry',
      on(after, other) && after.length <= before.length + 1 && original >= 0 && added >= 0 && added <= 1 && after.kept === other.id, {before, after, added});

    // open() waits for .app, which a failed read never draws. The heading takes focus on hydration.
    const failHosts = stub.failHosts;
    try {
      stub.failHosts = 503;
      await page.send('Page.navigate', {url: base + '/'});
      await until(() => ev(() => document.activeElement === document.querySelector('.load-failed h1') &&
        !!document.querySelector('.load-failed button')), 15000, 'Check again after a failed first read');
      const failed = await state();
      precondition('the plain address failed with Bea still kept', !failed.search && failed.kept === other.id, failed);
    } finally {
      stub.failHosts = failHosts;
    }
    await key('Tab');
    await until(() => ev(() => document.activeElement?.matches('.load-failed button')), 3000, 'keyboard focus on Check again');
    await ev(() => { window.retryDocument = document; });
    await key('Enter');
    const recovered = await see(other, other.id, other.id);
    check('Check again after a failed plain open brings Bea back and keeps her',
      on(recovered, other) && recovered.kept === other.id, recovered);
    const focus = await ev(() => ({
      sameDocument: window.retryDocument === document,
      prompt: document.activeElement?.matches('.convo .prompt'),
    }));
    check('Enter on Check again puts focus in Bea’s Prompt in the same document',
      on(recovered, other) && focus.sameDocument && focus.prompt, {recovered, focus});

    await bea();
    await visit('/?bot=' + first.id);
    const link = await see(first);
    check('control: a link to Ada wins over Bea', on(link, first) && link.kept === first.id, link);

    await bea();
    await visit('/gate/oracle-turn-1040');
    const gate = await state();
    check('control: a gate stays at its own address', gate.path === '/gate/oracle-turn-1040' && !gate.search && gate.kept === other.id, gate);

    await clear();
    await visit('/');
    const empty = await see(first, null);
    check('control: empty storage opens Ada at the plain address', on(empty, first, null), empty);

    await bea();
    const {identifier} = await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: '(' + function block() {
        for (const method of ['getItem', 'setItem']) {
          const original = Storage.prototype[method];
          Storage.prototype[method] = function (name, ...args) {
            if (/^barkbot(@[^.]+)?\.lastBot$/.test(name)) throw new Error('storage blocked');
            return original.call(this, name, ...args);
          };
        }
      } + ')()',
    });
    try {
      await visit('/');
      const blocked = await see(first, null);
      check('control: blocked storage opens Ada as before', on(blocked, first, null) && blocked.kept === 'blocked', blocked);
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier});
    }

    await bea();
    stub.prefs = new Map(prefs);
    stub.prefs.delete('barkbot.bot.' + other.id);
    await visit('/');
    const gone = await see(first, first.id, first.id);
    check('control: Bea is gone, so Ada opens and replaces her in the address and storage',
      on(gone, first) && gone.kept === first.id, gone);

    // The next person's list, records and conversations are all different. Keep the same browser.
    stub.prefs = prefs;
    await bea();
    const next = {id: 'd3d4e5f6-a7b8-4c9d-8e0f-0a0b0c0d0e98', name: 'Liv'};
    stub.tokenId = 'another-person';
    stub.hosts = [{...hosts[0], id: '00000000-0000-4000-8000-000000000099'}];
    stub.sessions = [];
    stub.prefs = new Map([
      ['barkbot.bots', {ids: [next.id]}],
      ['barkbot.bot.' + next.id, {...prefs.get('barkbot.bot.' + first.id), name: next.name, host_id: stub.hosts[0].id, session_id: null}],
    ]);
    await visit('/');
    const fresh = await see(next, next.id, next.id);
    const oldName = await ev((name) => [document.title, document.body.innerText, document.querySelector('.app')?.textContent,
      ...[...document.querySelectorAll('[aria-label], [title], [alt], input, textarea')].flatMap((el) =>
        [el.getAttribute('aria-label'), el.title, el.alt, el.value])].some((text) => text?.includes(name)), other.name);
    check('control: the next person sees their first bot, with no sign of Bea anywhere on the page',
      on(fresh, next) && fresh.kept === next.id && !oldName, {fresh, oldName});
  } finally {
    Object.assign(stub, {prefs, sessions, hosts, tokenId});
    await clear();
  }
}
