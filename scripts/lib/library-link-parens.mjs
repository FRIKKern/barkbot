// Library's web links keep a balanced (...) that belongs to the address (app/src/chat/links.ts), in
// both [words](url) and a bare url, so a Wikipedia link like .../Foo_(bar) opens the right page.
// Control: a bare url inside a parenthesis, (see https://example.com/a), leaves the closing ) out.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinks).
export async function libraryLinkParens({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    hrefs: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => a.getAttribute('href')),
  }));

  stub.rows = [
    { seq: 1, role: 'assistant', source_markdown: 'Read [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) and https://de.wikipedia.org/wiki/Foo_(bar). (see https://example.com/a)' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).hrefs.length >= 3, 5000, 'the Library links').catch(() => {});
  const listed = await look();
  stub.rows = [];

  precondition('the stored reply is on the page with the Library open', listed.reply && listed.tab === 'Library', listed);
  const sorted = [...listed.hrefs].sort();
  check('a reply row holding both forms: Library\'s rows link to an address ending Foo_(bar)', JSON.stringify(sorted.filter((h) => /wikipedia/.test(h))) === JSON.stringify([
    'https://de.wikipedia.org/wiki/Foo_(bar)',
    'https://en.wikipedia.org/wiki/Foo_(bar)',
  ]), listed);
  check('control: (see https://example.com/a) gives https://example.com/a with no )', listed.hrefs.includes('https://example.com/a') && !listed.hrefs.some((h) => /example\.com\/a\)/.test(h)), listed);
}
