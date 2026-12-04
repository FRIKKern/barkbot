// Library's web links (app/src/chat/links.ts) keep a balanced (…) pair that belongs to the address,
// in both a [words](url) link and a bare url, so a Wikipedia page like Foo_(bar) opens the right page.
// Control: a ) that closes an outer ( is left out, so (see https://example.com/a) links to /a.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinks).
export async function libraryLinkParens({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    hrefs: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => a.getAttribute('href')),
  }));

  stub.rows = [
    { seq: 1, role: 'assistant', source_markdown: 'Read [Foo](https://en.wikipedia.org/wiki/Foo_(bar)), https://de.wikipedia.org/wiki/Foo_(bar) (see https://example.com/a).' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).hrefs.length >= 3, 5000, 'the Library links').catch(() => {});
  const seen = await look();
  stub.rows = [];

  precondition('the stored reply is on the page with the Library open', seen.reply && seen.tab === 'Library', seen);
  const hrefs = [...seen.hrefs].sort();
  check('a reply row holding both forms: Library\'s rows link to an address ending Foo_(bar)', JSON.stringify(hrefs.filter((h) => /wikipedia/.test(h))) === JSON.stringify([
    'https://de.wikipedia.org/wiki/Foo_(bar)',
    'https://en.wikipedia.org/wiki/Foo_(bar)',
  ]), seen);
  check('control: (see https://example.com/a) gives https://example.com/a with no )', hrefs.includes('https://example.com/a') && !hrefs.some((h) => /example\.com\/a\)/.test(h)) && hrefs.length === 3, seen);
}
