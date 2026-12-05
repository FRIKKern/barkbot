// Library's web links (app/src/chat/links.ts) leave out an address that appears only inside code: a
// curl line in a ``` fence or a `code span` is code the bubble shows as code, not a link the reader
// was given. Control: the reply's prose link stays listed.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinks).
export async function libraryLinksCode({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => ({
    reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    hrefs: [...document.querySelectorAll('aside.details .library-items a.library-item')].map((a) => a.getAttribute('href')),
  }));

  stub.rows = [
    {
      seq: 1,
      role: 'assistant',
      source_markdown: 'The guide is at https://example.com/doc.\n\n```sh\ncurl http://localhost:3000/x\n```\n\nOr run `curl http://localhost:3000/x` from a shell.',
    },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).hrefs.length >= 1, 5000, 'the Library links').catch(() => {});
  const got = await look();
  stub.rows = [];

  precondition('the stored reply is on the page with the Library open', got.reply && got.tab === 'Library', got);
  check('a reply with http://localhost:3000/x in a fence and a code span: no Library row links to it', !got.hrefs.some((h) => h.includes('localhost')), got);
  check('control: the prose link https://example.com/doc stays listed, alone', got.hrefs.includes('https://example.com/doc') && got.hrefs.length === 1, got);
}
