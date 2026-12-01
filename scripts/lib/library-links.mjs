// Library lists the web pages the bot's replies linked (app/src/chat/links.ts), beside its pictures and
// files: newest first, each once, by link words or host and path, as anchors opening a new tab with
// no opener. A GitHub pull request stays in Open work only; Search matches a link's name or address.
// Control: a link only the person typed lists nothing, and the Library keeps its empty line.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryItems).
export async function libraryLinks({ check, precondition, ev, open, base, until, stub, click, page }) {
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    links: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => [a.getAttribute('href'), a.target, a.rel]),
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
  }));
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };
  const mid = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);

  // Control: only the person's own message has a link.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'my notes are at https://example.net/mine' },
    { seq: 2, role: 'assistant', source_markdown: 'Thanks, noted.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await toLibrary();
  const own = await look();
  precondition('the control reply is on the page with the Library open', own.reply && own.tab === 'Library', own);
  check('control: a link in your own message is not listed; the Library keeps its empty line', own.names.length === 0 && own.empty === 'Pages, files, and apps this Bot makes show up here', own);

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'see https://example.net/mine' },
    { seq: 2, role: 'assistant', source_markdown: 'Read [Docs](https://example.com/docs), then https://example.org/a. Opened https://github.com/acme/app/pull/12 too.' },
    { seq: 3, role: 'assistant', source_markdown: 'Again: <https://example.org/a>' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored replies').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).names.length >= 2, 5000, 'the Library links').catch(() => {});
  const listed = await look();
  precondition('the stored replies are on the page with the Library open', listed.reply && listed.tab === 'Library', listed);
  check('a stored reply with [Docs](https://example.com/docs), https://example.org/a and a GitHub pull link shows example.org/a (once, at its newest place) and Docs in Library and no pull request row; your own link is not listed',
    JSON.stringify(listed.names) === JSON.stringify(['example.org/a', 'Docs']) && listed.empty === null, listed);
  check('each link row is an anchor to its page, opening a new tab with no opener',
    JSON.stringify(listed.links) === JSON.stringify([['https://example.org/a', '_blank', 'noopener noreferrer'], ['https://example.com/docs', '_blank', 'noopener noreferrer']]), listed);

  const search = await mid('aside.details .details-head button[aria-label="Search"]');
  if (search) await click(...search);
  await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
  await type('docs');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const docs = await look();
  check('typing docs in Library search leaves Docs alone (control: two before)', listed.names.length === 2 && JSON.stringify(docs.names) === JSON.stringify(['Docs']), docs);

  // By address only: no name holds "example.com", Docs's address does.
  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.select());
  await type('example.com');
  await until(async () => (await look()).names.length === 1, 3000, 'the address filter').catch(() => {});
  const byAddress = await look();
  check('Library search matches a link by its address: example.com leaves Docs alone', JSON.stringify(byAddress.names) === JSON.stringify(['Docs']), byAddress);
  const closeSearch = await mid('aside.details .details-head button[aria-label="Close search"]');
  if (closeSearch) await click(...closeSearch);

  stub.rows = [];
}
