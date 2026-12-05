// A reply's [words](url "title") link takes a quoted title after its address (app/src/components/Transcript.tsx
// MARK and MD_LINK): [docs](https://x.com "Docs") is one link reading docs, opening https://x.com/, with
// Docs as its tooltip, and no [ or quote is left in the text. Control: [docs](https://x.com) is unchanged.
// Run inside the stand-in's open conversation (behaviour.mjs, beside reply-link-parens).
export async function replyLinkTitle({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'links please' },
    { seq: 2, role: 'assistant', source_markdown: 'See [docs](https://x.com "Docs") and [docs](https://x.com).' },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return {
      shown: !!a,
      links: a ? [...a.querySelectorAll('a')].map((x) => ({ href: x.href, text: x.textContent, title: x.getAttribute('title') })) : [],
      text: a?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  stub.rows = [];
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a reply with [docs](https://x.com "Docs") shows one link reading docs with href https://x.com/ and title Docs, and no [ or quote left',
    r.links[0]?.href === 'https://x.com/' && r.links[0]?.text === 'docs' && r.links[0]?.title === 'Docs'
      && r.text.includes('See docs and docs.') && !r.text.includes('[') && !r.text.includes('"'), { r });
  check('control: [docs](https://x.com) is unchanged: one link reading docs, href https://x.com/, no title',
    r.links.length === 2 && r.links[1]?.href === 'https://x.com/' && r.links[1]?.text === 'docs' && r.links[1]?.title === null, { r });
}
