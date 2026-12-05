// A reply's [words](url) link keeps a balanced (...) in its address (app/src/components/Transcript.tsx
// MARK and MD_LINK), so [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) opens Foo_(bar) and leaves no
// stray ) after Foo. Control: a plain [a](https://example.com/x) link is unchanged.
// Run inside the stand-in's open conversation (behaviour.mjs, beside reply-markdown).
export async function replyLinkParens({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'links please' },
    { seq: 2, role: 'assistant', source_markdown: 'See [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) and [a](https://example.com/x).' },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return {
      shown: !!a,
      links: a ? [...a.querySelectorAll('a')].map((x) => ({ href: x.getAttribute('href'), text: x.textContent })) : [],
      text: a?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  stub.rows = [];
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a reply with [Foo](https://en.wikipedia.org/wiki/Foo_(bar)): the first link\'s href ends in Foo_(bar) and no ) follows Foo in the text',
    r.links[0]?.href === 'https://en.wikipedia.org/wiki/Foo_(bar)' && r.links[0]?.text === 'Foo' && r.text.includes('See Foo and a.') && !r.text.includes('Foo)'), { r });
  check('control: the plain [a](https://example.com/x) link is unchanged',
    r.links.length === 2 && r.links[1]?.href === 'https://example.com/x' && r.links[1]?.text === 'a', { r });
}
