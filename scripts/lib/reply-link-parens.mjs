// A reply's [words](url) link keeps a balanced (...) in its address (app/src/components/Transcript.tsx
// MARK and MD_LINK), so [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) opens Foo_(bar) and leaves no
// stray ) after Foo. Control: a plain [a](https://example.com/x) link is unchanged.
// A bare address ends before a long dash or a ] that stands right behind it (scripts/reply-address-ends.test.mjs has the other marks).
// Run inside the stand-in's open conversation (behaviour.mjs, beside reply-markdown).
import { landedReplies } from './copy-code.mjs';

export async function replyLinkParens({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'links please' },
    { seq: 2, role: 'assistant', source_markdown: 'See [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) and [a](https://example.com/x).\n\nIt is in https://example.com/docs—read it [from https://example.com/b].' },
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
    r.links.length === 4 && r.links[1]?.href === 'https://example.com/x' && r.links[1]?.text === 'a', { r });
  check('a bare address with a long dash or a ] right behind it is a link of the address alone, and the words after it stay',
    JSON.stringify(r.links.slice(2)) === JSON.stringify(['https://example.com/docs', 'https://example.com/b'].map((x) => ({ href: x, text: x })))
      && r.text.includes('It is in https://example.com/docs—read it [from https://example.com/b].'), { r });
  const route = '[`app/[id]/page.tsx`](https://example.com/a)';
  const denied = ['javascript:alert(1)', 'data:text/plain,x', 'mailto:a@example.com', 'file:///a', '//host', './file'].map((s) => `[[1]](${s})`).join(' ');
  const reply = ['[[1]](https://example.com/a)', route, String.raw`[x](https://example.com/F_\(b\))`,
    '[<b>"[2]" &</b>](https://example.com/a?q="a"&x=2 "Read")', denied, '`https://example.com/code` ![](https://example.com/p.png)'].join('\n\n');
  const html = await landedReplies({ check, precondition, ev, open, base, until, stub }, reply, 'Read [[1]](pending', [route, 'code', 'app/[id]/page.tsx', '`app/[id]/page.tsx`']);
  const page = await ev(() => {
    const box = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const links = [...box.querySelectorAll('a')];
    return { labels: links.map((a) => a.textContent), hrefs: links.map((a) => a.getAttribute('href')), path: links[2]?.pathname,
      safe: links.every((a) => a.target === '_blank' && a.rel === 'noopener noreferrer') && !box.querySelector('a a, img, b, code a'),
      title: links[3]?.title, code: links[1]?.querySelector('code')?.textContent, denied: box.querySelectorAll('p')[4]?.textContent };
  });
  check('the citation and code filename each label one safe link, and the path has ordinary parentheses',
    page.safe && page.code === 'app/[id]/page.tsx' && page.labels.join('|') === '[1]|app/[id]/page.tsx|x|<b>"[2]" &</b>|image'
      && page.hrefs.join('|') === 'https://example.com/a|https://example.com/a|https://example.com/F_(b)|https://example.com/a?q="a"&x=2|https://example.com/p.png'
      && page.path === '/F_(b)' && page.title === 'Read' && page.denied === denied
      && html.includes('<a href="https://example.com/F_(b)">x</a>') && html.includes('<a href="https://example.com/a"><code>app/[id]/page.tsx</code></a>')
      && html.includes('&lt;b&gt;&quot;[2]&quot; &amp;&lt;/b&gt;') && html.includes(denied) && !html.includes('<img'), { page, html });
}
