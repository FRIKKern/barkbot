// An address whose ?bot= names no bot in the rail opens the first bot (loadChat), and the page then
// puts the address right: ?bot=<first bot's id>, in place, with no new history entry, so a reload
// or a copied link names the bot that is open (app/src/routes/index.tsx). Before, the address kept
// the unknown id. `first` is the rail's first bot and `other` another bot ({name, id}); the page
// starts on `other`, so going back after the fix lands on `other`, never on the unknown id.
// A line in the conversation says that it is not the bot that was asked for, and stays with that bot.
// Control: `other`'s own ?bot= stays as it is, and there is no such line.
// Then Back while a picked bot is loading. Before, `other`'s page stayed empty and its box shut, with the picked bot in the rail.
// Then Back while nothing can be read: `other`'s page stays (chat/page-before.ts).
// At the very end an address that is no page at all (components/NotFound.tsx).
// Before that, `other`'s own record cannot be read (`stub`, the stand-in Barkpark): the first bot opens and the line says why, but the
// address still names `other`, so a reload opens it once it can be read. Before, the address was put right to the first bot here too,
// and a reload, which the page itself asks for, opened that one for good.
export async function botAddress({ check, precondition, ev, open, base, until, wait, live, stub, first, other }) {
  const UNKNOWN = 'c3d4e5f6-a7b8-4c9d-8e0f-0a0b0c0d0e99';
  const at = () => ev(() => new URLSearchParams(location.search).get('bot'));
  // The lines that say which bot is open instead, without the marks that set a name apart.
  const said = () => ev(() => [...document.querySelectorAll('main.convo [role=status]')].map((x) => x.textContent.replace(/[\u2068\u2069]/g, '')).filter((x) => /The bot you asked for/.test(x)));
  await open(`${base}/?bot=${other.id}`);
  await until(async () => (await live()).header === other.name, 15000, `${other.name}'s page`).catch(() => {});
  await wait(500);
  const start = { header: (await live()).header, bot: await at(), said: await said() };
  precondition(`${other.name}'s page is open`, start.header === other.name, start);
  check(`control: ${other.name}'s own ?bot= stays as it is, and nothing is said of another bot`, start.bot === other.id && start.said.length === 0, start);

  await open(`${base}/?bot=${UNKNOWN}`);
  await until(async () => (await live()).header === first.name && (await at()) === first.id, 15000, 'the address put right').catch(() => {});
  await wait(500);
  const fixed = { header: (await live()).header, bot: await at(), said: await said() };
  await ev(() => history.back());
  await until(async () => (await at()) !== first.id, 10000, 'going back').catch(() => {});
  await wait(500);
  const back = { bot: await at(), header: (await live()).header, said: await said() };
  check(`opening /?bot=<unknown id> ends on ?bot=<first bot id> with no new history entry (going back lands on ${other.name}, not the unknown id)`,
    fixed.header === first.name && fixed.bot === first.id && back.bot === other.id, { fixed, back });
  check(`it is said there, once, that the bot asked for is not among them and that ${first.name} is open instead; ${other.name}'s page says nothing of it`,
    fixed.said.join() === `The bot you asked for is not among your bots, so “${first.name}” is open instead.` && back.header === other.name && back.said.length === 0, { fixed, back });

  // Back while a picked bot's page is still loading: the page's own reads are held, `first` is pressed and Back goes to `other`,
  // whose page was up all the time. Then the reads are let go: `first`'s come too late and change nothing.
  const look = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    rail: document.querySelector('.rail-tile[aria-current="page"]')?.getAttribute('aria-label').split(', ')[0] ?? null,
    log: !!document.querySelector('main.convo [role=log]'),
    held: window.__heldReads ?? null,
  }));
  const on = (l, b) => l.bot === b.id && l.header === b.name && l.rail === b.name;
  await until(async () => { const l = await look(); return on(l, other) && l.log; }, 15000, `${other.name}'s page again`).catch(() => {});
  try {
    await ev((name) => {
      const real = window.fetch, go = new Promise((ok) => (window.__letReads = ok));
      window.__heldReads = 0;
      window.fetch = async (...x) => { window.__heldReads++; await go; return real(...x); };
      window.__realReads = real;
      [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name)?.click();
    }, first.name);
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

  // Back to `other`, whose page is there at once and is read again behind, and every one of those reads is lost. Before, "Could not
  // load your bots" took the place of the whole page. The conversations' own streams are not touched: only what the page asks for.
  try {
    await ev((name) => [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name)?.click(), first.name);
    await until(async () => { const l = await look(); return on(l, first) && l.log; }, 10000, `${first.name}'s page`).catch(() => {});
    const there = await look();
    precondition(`${first.name}'s page is up`, on(there, first) && there.log, there);
    await ev(() => {
      window.__realReads = window.fetch;
      window.__lost = 0;
      window.fetch = () => { window.__lost++; return Promise.reject(new TypeError('Failed to fetch')); };
      history.back();
    });
    const now = async () => ({ ...(await look()), ...(await ev(() => ({ lost: window.__lost, failed: !!document.querySelector('.load-failed'), box: !!document.querySelector('.convo .prompt'), line: document.querySelector('.chat-error')?.textContent ?? null }))) });
    await until(async () => { const l = await now(); return l.failed || /may not be up to date/.test(l.line ?? ''); }, 8000, 'the lost read to be told').catch(() => {});
    const kept = await now();
    check(`Back to ${other.name} while nothing can be read: the page stays, with its conversation, its box and the list of bots, and a line says that it may not be up to date`,
      kept.lost > 0 && !kept.failed && on(kept, other) && kept.log && kept.box && /^Barkpark could not be read just now, so this page may not be up to date\./.test(kept.line ?? ''), kept);
  } finally {
    await ev(() => { if (window.__realReads) window.fetch = window.__realReads; }).catch(() => {});
  }

  // `other` cannot be read. The wait after the line is for an address that is put right late.
  const key = `GET barkbot.bot.${other.id}`;
  try {
    stub.fail.set(key, 503);
    await open(`${base}/?bot=${other.id}`);
    await until(async () => (await said()).length > 0, 5000, 'the line').catch(() => {});
    await wait(500);
    const unread = { header: (await live()).header, bot: await at(), said: await said() };
    stub.fail.delete(key);
    await ev(() => { window.__before = true; setTimeout(() => location.reload(), 0); }).catch(() => {});
    await until(async () => (await ev(() => !window.__before)) && (await look()).header !== null, 15000, 'the page loaded again').catch(() => {});
    const read = { ...(await look()), said: await said() };
    check(`${other.name}'s record cannot be read: ${first.name} is open, it is said why, the address still names ${other.name}, and a reload opens ${other.name} once it can`,
      unread.header === first.name && unread.bot === other.id && unread.said.join() === `The bot you asked for could not be read just now, so “${first.name}” is open instead.` && on(read, other) && read.said.length === 0, { unread, read });
  } finally {
    stub.fail.delete(key);
  }

  // An address that is no page of BarkBot's says so, and its link opens the bots. Before, two words and nothing to press.
  await ev(() => { setTimeout(() => location.assign('/no-such-page'), 0); }).catch(() => {});
  const lost = () => ev(() => { const a = document.querySelector('main a'), r = a?.getBoundingClientRect(); return { path: location.pathname, says: document.querySelector('main h1')?.textContent ?? null, link: a?.getAttribute('href') ?? null, tall: r?.height ?? 0, app: !!document.querySelector('.app') }; });
  await until(async () => { const l = await lost(); return l.path === '/no-such-page' && (l.says !== null || /Not Found/.test(await ev(() => document.body.innerText))); }, 15000, 'the page that is not there').catch(() => {});
  const nowhere = await lost();
  await ev(() => { const a = document.querySelector('main a'); if (a) setTimeout(() => a.click(), 0); }).catch(() => {});
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page from there`).catch(() => {});
  const home = await lost();
  check(`an address that is no page says so, with a link a finger can hit, and the link opens ${first.name}`,
    nowhere.path === '/no-such-page' && !nowhere.app && nowhere.says === 'There is no page here' && nowhere.link === '/' && nowhere.tall >= 44 && home.path === '/' && home.app, { nowhere, home });
}
