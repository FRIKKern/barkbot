// An address whose ?bot= names no bot in the rail opens the first bot (loadChat), and the page then
// puts the address right: ?bot=<first bot's id>, in place, with no new history entry, so a reload
// or a copied link names the bot that is open (app/src/routes/index.tsx). Before, the address kept
// the unknown id. `first` is the rail's first bot and `other` another bot ({name, id}); the page
// starts on `other`, so going back after the fix lands on `other`, never on the unknown id.
// Control: `other`'s own ?bot= stays as it is.
// Last, Back while a picked bot is loading. Before, `other`'s page stayed empty and its box shut, with the picked bot in the rail.
export async function botAddress({ check, precondition, ev, open, base, until, wait, live, first, other }) {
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
    ready: Object.keys(document.querySelector('.rail-tile') ?? {}).some((k) => k.startsWith('__reactProps$')),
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
}
