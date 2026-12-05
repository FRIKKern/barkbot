// Library's web links (app/src/chat/links.ts) drop the emphasis marks that wrap a bare address, so a
// bold **https://example.com/a** or italic _https://example.org/b_ opens the page the bubble links.
// Control: underscores inside a path, as in https://example.com/snake_case_path, stay.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinkParens).
export async function libraryLinkMarks({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    hrefs: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => a.getAttribute('href')),
  }));

  stub.rows = [
    { seq: 1, role: 'assistant', source_markdown: 'Read **https://example.com/a** and _https://example.org/b_. Also https://example.com/snake_case_path for the rest.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).hrefs.length >= 3, 5000, 'the Library links').catch(() => {});
  const got = await look();
  stub.rows = [];

  precondition('the stored reply is on the page with the Library open', got.reply && got.tab === 'Library', got);
  check('a reply with **https://example.com/a**: Library links to https://example.com/a with no *', got.hrefs.includes('https://example.com/a') && !got.hrefs.some((h) => h.includes('*')), got);
  check('a reply with _https://example.org/b_: Library links to https://example.org/b with no _', got.hrefs.includes('https://example.org/b') && !got.hrefs.some((h) => h.startsWith('https://example.org/b_')), got);
  check('control: https://example.com/snake_case_path keeps its underscores', got.hrefs.includes('https://example.com/snake_case_path') && got.hrefs.length === 3, got);
}
