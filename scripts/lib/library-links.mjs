// Library lists the web pages the bot's replies linked (app/src/chat/links.ts), newest first, each
// once, by their link words or host and path, as links that open in a new tab with no opener. A
// GitHub pull request stays in Activity's Open work and is not repeated here. Search matches a
// link's name or its address.
// Control: a link in the person's own message is not listed.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryItems).
export async function libraryLinks(given) {
  const { stub } = given;
  const before = stub.rows, headers = stub.holdHeaders, ms = stub.holdMs;
  try {
    await links(given);
  } finally {
    stub.rows = before;
    stub.holdHeaders = headers;
    if (ms === undefined) delete stub.holdMs;
    else stub.holdMs = ms;
  }
}

async function links({ check, precondition, ev, open, base, until, stub, click, page }) {
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    links: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
  }));

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'is https://example.net/mine any good?' },
    { seq: 2, role: 'assistant', source_markdown: 'Read [Docs](https://example.com/docs), https://example.org/a and https://github.com/acme/app/pull/12.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length >= 2, 5000, 'the Library links').catch(() => {});
  const listed = await look();
  precondition('the stored reply is on the page with the Library open', listed.reply && listed.tab === 'Library', listed);
  check('a reply with [Docs](https://example.com/docs), https://example.org/a and a GitHub pull link: Library lists example.org/a then Docs, no pull request row', JSON.stringify(listed.names) === JSON.stringify(['example.org/a', 'Docs']), listed);
  check('each link opens its page in a new tab with no opener', JSON.stringify(listed.links) === JSON.stringify([
    { href: 'https://example.org/a', target: '_blank', rel: 'noopener noreferrer' },
    { href: 'https://example.com/docs', target: '_blank', rel: 'noopener noreferrer' },
  ]), listed);
  check('control: a link in the person\'s own message is not listed', !listed.names.some((n) => /example\.net/.test(n)), listed);

  const search = await ev(() => { const r = document.querySelector('aside.details .details-head button[aria-label="Search"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (search) await click(...search);
  await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
  await type('docs');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const narrowed = await look();
  check('typing docs in Library search leaves Docs alone (control: two before)', listed.names.length === 2 && JSON.stringify(narrowed.names) === JSON.stringify(['Docs']), narrowed);
  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.focus());
  await type('zzqx');
  await until(async () => { const v = await look(); return !v.names.length && v.empty === 'No matches for “docszzqx”'; }, 5000, 'the settled miss').catch(() => {});
  const address = await look();
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Close search"]')?.click());

  check('a query neither link\'s name nor address fits lists none', address.names.length === 0 && address.empty === 'No matches for “docszzqx”', address);

  const library = async () => {
    await open(`${base}/`);
    await ev(() => document.querySelector('aside.details [role=tab][id$="-library"]').click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab');
    await ev(() => document.querySelector('.lib-search-hit').click());
    await until(() => ev(() => document.activeElement?.matches('.lib-search-field')), 3000, 'the search field focused');
  };
  const href = 'https://example.org/d/9f3a', other = 'https://example.org/d/9f3b';
  const earlier = `[Budget 2026](${href})`, apart = `[Calendar](${other})`;
  const reply = (seq, source_markdown) => ({ seq, role: 'assistant', source_markdown });
  for (const [what, text, name] of [
    ['two replies', [`${earlier} ${apart}`, `[here](${href})`], 'here'],
    ['a bare address last', [`${earlier} ${apart}`, href], 'example.org/d/9f3a'],
    ['twice in one reply', [`${earlier} ${apart} [here](${href})`], 'here'],
  ]) {
    stub.rows = text.map((words, i) => reply(i + 1, words));
    await library();
    await until(() => ev((n) => document.querySelectorAll('.transcript .bubble[data-role=assistant]').length === n, text.length), 10000, 'the linked replies');
    const keys = await ev(() => [...document.querySelectorAll('.transcript .bubble[data-role=assistant]')].map((b) => b.closest('[data-key]')?.dataset.key));
    precondition(`${what}: every reply has its own key`, keys.every(Boolean) && new Set(keys).size === text.length, keys);
    for (const query of ['budget', 'budget example.org', name, '9f3a', 'calendar']) {
      await ev(() => { const f = document.querySelector('.lib-search-field'); f.focus(); f.select(); });
      await type(query);
      await until(() => ev((q) => document.querySelector('.lib-search-field')?.value === q, query), 3000, 'the new query');
      const hit = await look(), title = query === 'calendar' ? 'Calendar' : name;
      const spoken = await ev(() => document.querySelector('a.library-item')?.getAttribute('aria-label'));
      check(`${what}: "${query}" finds exactly the right page by its latest name`, hit.links.length === 1
        && hit.links[0].href === (query === 'calendar' ? other : href) && hit.names.join() === title && spoken === `Open ${title}`, { hit, spoken });
      if (query === 'budget') {
        await ev(() => document.querySelector('.library-items .library-show')?.click());
        const focused = () => ev(() => document.activeElement?.dataset.key);
        await until(async () => (await focused()) === keys.at(-1), 2000, 'the last mention focused').catch(() => {});
        check(`${what}: Show in conversation for the old name reaches the last mention`, (await focused()) === keys.at(-1), { keys, focused: await focused() });
      }
    }
    await ev(() => document.querySelector('.lib-search-close').click());
    await until(async () => (await look()).names.length === 2, 3000, 'both pages back').catch(() => {});
    const full = await look();
    check(`${what}: clearing Search keeps the newest position and one row per address`,
      full.names.join() === [name, 'Calendar'].join() && full.links.map((l) => l.href).join() === [href, other].join(), full);
  }

  // Two distinct file links used to have the same name in Library.
  stub.rows = [reply(1, `[sales_q1.csv](${href}) [salesq1.csv](${other})`)];
  await library();
  await until(async () => (await look()).links.length === 2, 5000, 'both file links');
  const files = await look();
  check('Library keeps the underscore on the right file link',
    files.names.join() === 'salesq1.csv,sales_q1.csv' && files.links[0].href === other && files.links[1].href === href, files);

  // Start the search before the stream opens. Read the first drawing with a kind filter:
  // now there really is an item, but the quiet second has not gone by yet.
  const held = stub.headersHeld;
  stub.holdHeaders = 1;
  stub.holdMs = 3000;
  stub.rows = [reply(1, `${apart} and \`https://example.net/budget\``)];
  await library();
  await until(() => stub.headersHeld > held, 5000, 'the stream held');
  await type('budget');
  const waiting = await ev(() => !!document.querySelector('.library[aria-busy=true]') && document.querySelector('.lib-search-field')?.value === 'budget');
  precondition('the query is in place before the first stored row', waiting, await look());
  await ev(() => {
    const panel = document.querySelector('.library');
    const observer = new MutationObserver(() => {
      if (!panel.querySelector('.library-kinds')) return;
      window.__partialLibrary = { stored: document.querySelector('.share')?.dataset.stored, empty: panel.querySelector('.library-empty p')?.textContent ?? null, rows: panel.querySelectorAll('.library-item').length };
      observer.disconnect();
    });
    observer.observe(panel, { subtree: true, childList: true });
  });
  await until(() => ev(() => !!window.__partialLibrary), 10000, 'the unrelated link drawn');
  const partial = await ev(() => window.__partialLibrary);
  precondition('the first item was drawn while the stream was still settling', partial.stored === 'waiting', partial);
  check('an unrelated item during replay is no reason to announce a miss', partial.rows === 0 && partial.empty === null, partial);
  await until(async () => (await look()).empty !== null, 5000, 'the same query settled').catch(() => {});
  const settled = await look();
  check('without another row or key the settled miss appears, and a URL in code stays out',
    !settled.names.length && settled.empty === 'No matches for “budget”', settled);
}
