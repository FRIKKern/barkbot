// Library lists the web pages the bot's replies linked (app/src/chat/links.ts), newest first, each
// once, by their link words or by host and path; a link is an anchor that opens its page in a new tab
// with no opener. Search matches a link's name or address. GitHub pull requests and issues stay in
// Activity's Open work and are not repeated here.
// Control: a link in the person's own message is not listed.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryItems).
export async function libraryLinks({ check, precondition, ev, open, base, until, stub, click, page }) {
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    links: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => ({ name: a.querySelector('.library-name')?.textContent ?? null, href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
  }));

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'my notes are at https://example.net/mine' },
    { seq: 2, role: 'assistant', source_markdown: 'Read [Docs](https://example.com/docs), then https://example.org/a. I opened https://github.com/acme/app/pull/12 too.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length >= 2, 5000, 'the Library links').catch(() => {});
  const listed = await look();
  precondition('the stored reply is on the page with the Library open', listed.reply && listed.tab === 'Library', listed);
  check('a stored reply with [Docs](https://example.com/docs), https://example.org/a and a GitHub pull link: Library lists example.org/a then Docs, and no pull request row',
    JSON.stringify(listed.names) === JSON.stringify(['example.org/a', 'Docs']), listed);
  check('control: a link in the person\'s own message (example.net/mine) is not listed', !listed.names.some((n) => /example\.net/.test(n)), listed);
  const docs = listed.links.find((l) => l.name === 'Docs');
  check('a link row is an anchor to its page that opens in a new tab with no opener', docs?.href === 'https://example.com/docs' && docs.target === '_blank' && /noopener/.test(docs.rel ?? ''), listed.links);

  const search = await ev(() => { const r = document.querySelector('aside.details .details-head button[aria-label="Search"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (search) await click(...search);
  await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
  await type('docs');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const narrowed = await look();
  check('typing docs in Library search leaves Docs alone (control: two before)', listed.names.length === 2 && JSON.stringify(narrowed.names) === JSON.stringify(['Docs']), narrowed);
  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.select());
  await type('example.com');
  await until(async () => (await look()).names.length === 1, 3000, 'the address filter').catch(() => {});
  const byAddress = await look();
  check('a link matches by its address too: example.com leaves Docs', JSON.stringify(byAddress.names) === JSON.stringify(['Docs']), byAddress);
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Close search"]')?.click());

  stub.rows = [];
}
