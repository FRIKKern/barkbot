// Library's web links (app/src/chat/links.ts) drop the emphasis marks that wrap a bare address, so a
// bold **https://example.com/a** or italic _https://example.org/b_ opens the page the bubble links.
// Control: underscores inside a path, as in https://example.com/snake_case_path, stay.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinkParens).
export async function libraryLinkMarks({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    links: [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text a')].map((a) => a.getAttribute('href')),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    hrefs: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => a.getAttribute('href')),
  }));
  const select = (name) => ev((name) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === name).click(), name);
  async function inspect(markdown, count) {
    const rows = stub.rows;
    let before;
    try {
      stub.rows = [{ seq: 1, role: 'assistant', source_markdown: markdown }];
      await open(`${base}/`);
      await until(async () => {
        const { links, tab } = await look();
        return links.length >= count && tab === 'Activity';
      }, 30000, 'the stored reply and Activity');
      before = await look();
      precondition('Activity is open with no previous Library rows', before.tab === 'Activity' && !before.hrefs.length, before);
      await select('Library');
      await until(async () => (await look()).hrefs.length >= count, 30000, 'the Library links');
      const got = await look();
      precondition('the stored reply is on the page with the Library open', got.reply && got.tab === 'Library', got);
      return got;
    } finally {
      stub.rows = rows;
      if (before?.tab === 'Activity') {
        await select('Activity');
        await until(async () => (await look()).tab === 'Activity', 30000, 'Activity restored');
      }
    }
  }

  const got = await inspect('Read **https://example.com/a** and _https://example.org/b_. Also https://example.com/snake_case_path for the rest.', 3);
  check('a reply with **https://example.com/a**: Library links to https://example.com/a with no *', got.hrefs.includes('https://example.com/a') && !got.hrefs.some((h) => h.includes('*')), got);
  check('a reply with _https://example.org/b_: Library links to https://example.org/b with no _', got.hrefs.includes('https://example.org/b') && !got.hrefs.some((h) => h.startsWith('https://example.org/b_')), got);
  check('control: https://example.com/snake_case_path keeps its underscores', got.hrefs.includes('https://example.com/snake_case_path') && got.hrefs.length === 3, got);

  const marked = await inspect([
    '**Read https://example.com/guide**',
    '**Read https://example.com/middle first**',
    '**https://example.com/start comes first**',
    '*Read https://example.com/italic*',
    '***Read https://example.com/both***',
    '_Read https://example.com/under_',
    '~~Read https://example.com/old~~',
    '**Read https://example.com/stop.**',
    'Keep https://example.com/star*',
  ].join('\n\n'), 9);
  const paths = ['guide', 'middle', 'start', 'italic', 'both', 'under', 'old', 'stop', 'star*'];
  check('each address occurs once in the reply and once in Library', marked.links.length === 9 && marked.hrefs.length === 9, marked);
  paths.forEach((path, i) => {
    const url = `https://example.com/${path}`;
    check(`the reply and Library both open ${url}`, marked.links[i] === url && marked.hrefs[paths.length - 1 - i] === url, marked);
  });
}
