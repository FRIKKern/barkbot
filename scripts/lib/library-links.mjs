// Library lists the web pages the bot's replies linked (app/src/chat/links.ts), newest first, each
// once, by their link words or host and path, as links that open in a new tab with no opener. A
// GitHub pull request stays in Activity's Open work and is not repeated here. Search matches a
// link's name or its address.
// Control: a link in the person's own message is not listed.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryItems).
export async function libraryLinks({ check, precondition, ev, open, base, until, stub, click, page }) {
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
  await until(async () => (await look()).names.length === 0, 3000, 'the filter').catch(() => {});
  const address = await look();
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Close search"]')?.click());

  stub.rows = [];
  check('a query neither link\'s name nor address fits lists none', address.names.length === 0 && address.empty === 'No matches for “docszzqx”', address);
}
