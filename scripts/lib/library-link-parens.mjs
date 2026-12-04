// Library's web links (app/src/chat/links.ts) keep a balanced (...) that belongs to the address, in
// a [words](url) link and a bare one alike, so a Wikipedia link opens the right page.
// Control: a ) that closes the text around a bare address, as in (see https://example.com/a), is
// left out of it.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinks).
export async function libraryLinkParens({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    hrefs: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => a.getAttribute('href')),
  }));

  stub.rows = [
    { seq: 1, role: 'assistant', source_markdown: 'See [Foo](https://en.wikipedia.org/wiki/Foo_(bar)), https://en.wikipedia.org/wiki/Bar_(baz). Also (see https://example.com/a).' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).hrefs.length >= 3, 5000, 'the Library links').catch(() => {});
  const got = await look();
  stub.rows = [];

  precondition('the stored reply is on the page with the Library open', got.reply && got.tab === 'Library', got);
  check('a reply row holding both forms: Library\'s rows link to an address ending Foo_(bar)', got.hrefs.includes('https://en.wikipedia.org/wiki/Foo_(bar)'), got);
  check('a bare https://en.wikipedia.org/wiki/Bar_(baz) keeps its (baz)', got.hrefs.includes('https://en.wikipedia.org/wiki/Bar_(baz)'), got);
  check('control: (see https://example.com/a) gives https://example.com/a with no )', got.hrefs.includes('https://example.com/a') && got.hrefs.length === 3, got);
}
