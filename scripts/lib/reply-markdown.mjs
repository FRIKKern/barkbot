// A reply's links, lists and code blocks (app/src/components/Transcript.tsx Rich): a link opens in a
// new tab, "- " and "1. " lines show as list items, and a ``` fence keeps its lines in a block. A
// link of any other scheme stays text, and your own message stays as typed (only its bare address links).
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyMarkdown({ check, precondition, ev, open, base, until, stub }) {
  const reply = [
    'See [the docs](https://example.com/docs) or https://example.com/faq.',
    '',
    '- first point',
    '- second point',
    '',
    '1. step one',
    '2. step two',
    '',
    '```',
    'line one',
    '  line two',
    '```',
    '',
    '- a',
    '  which goes on here',
    '- b',
    '',
    'Not this [one](javascript:alert(1)) either.',
    '',
    'a \\*star\\* and <https://example.com/x>',
    '',
    'Read https://en.wikipedia.org/wiki/Bash_(Unix_shell) (see https://example.com/a).',
    '',
    'A picture: ![diagram](https://example.com/d.png) and ![](https://example.com/e.png).',
  ].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: '- my own line\n[mine](https://example.com/mine)' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const at = (role) => document.querySelector(`.bubble[data-role="${role}"] .bubble-text`);
    const a = at('assistant'), u = at('user');
    return {
      shown: !!a && !!u,
      links: a ? [...a.querySelectorAll('a')].map((x) => ({ href: x.getAttribute('href'), target: x.target, rel: x.rel, text: x.textContent })) : [],
      ul: a ? [...(a.querySelector('ul')?.children ?? [])].map((x) => x.textContent) : [],
      uls: a ? [...a.querySelectorAll('ul')].map((u) => [...u.children].map((x) => x.textContent)) : [],
      paras: a ? [...a.querySelectorAll('p')].map((x) => x.textContent) : [],
      ol: a ? [...a.querySelectorAll('ol > li')].map((x) => x.textContent) : [],
      pre: a ? [...a.querySelectorAll('pre')].map((x) => x.textContent) : [],
      text: a?.textContent ?? '',
      em: a ? a.querySelectorAll('em').length : 0,
      imgs: a ? a.querySelectorAll('img').length : 0,
      mine: u ? { text: u.textContent, links: u.querySelectorAll('a').length, linkText: u.querySelector('a')?.textContent ?? null, items: u.querySelectorAll('li').length } : null,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored message and reply', r.shown, { r });
  const web = r.links.filter((l) => /^https:/.test(l.href));
  check('a stored reply with a link, a list and a code block shows an a[target=_blank], li items and a pre with its newlines',
    JSON.stringify(web.slice(0, 3).map((l) => [l.href, l.text])) === JSON.stringify([['https://example.com/docs', 'the docs'], ['https://example.com/faq', 'https://example.com/faq'], ['https://example.com/x', 'https://example.com/x']])
      && web.every((l) => l.target === '_blank' && l.rel === 'noopener noreferrer')
      && JSON.stringify(r.ul) === '["first point","second point"]' && JSON.stringify(r.ol) === '["step one","step two"]'
      && JSON.stringify(r.pre) === JSON.stringify(['line one\n  line two']) && !r.text.includes('```'), { r });
  check('a bare link keeps a (...) pair inside it, and one wrapped in parentheses ends before the )',
    JSON.stringify(web.slice(3, 5).map((l) => l.href)) === JSON.stringify(['https://en.wikipedia.org/wiki/Bash_(Unix_shell)', 'https://example.com/a'])
      && r.text.includes('(see https://example.com/a).'), { r });
  check('a stored reply of - a / indented continuation / - b is one ul of 2 li, the first holding both lines',
    JSON.stringify(r.uls.slice(1)) === JSON.stringify([['a\nwhich goes on here', 'b']]) && !r.paras.some((t) => t.includes('which goes on here')), { r });
  check('control: a javascript: link stays text, no link', r.links.length === 7 && !r.links.some((l) => /^javascript:/i.test(l.href ?? '')) && r.text.includes('[one](javascript:alert(1))'), { r });
  check('an escaped mark shows without its backslash and an <https://...> link without its brackets',
    r.text.includes('a *star* and https://example.com/x') && !r.text.includes('\\') && !r.text.includes('<https') && r.em === 0, { r });
  check('a picture ![alt](url) shows as a link of its alt words (image when empty), no ! and no img',
    JSON.stringify(web.slice(5).map((l) => [l.href, l.text])) === JSON.stringify([['https://example.com/d.png', 'diagram'], ['https://example.com/e.png', 'image']])
      && r.text.includes('A picture: diagram and image.') && !r.text.includes('!') && r.imgs === 0, { r });
  // Your own words are not read as markdown: no list and no [words](url) link; only the bare address links (own-message-links.mjs).
  check('control: your own message stays as typed (no list, no [words](url) link)', r.mine?.links === 1 && r.mine?.linkText === 'https://example.com/mine' && r.mine?.items === 0 && r.mine?.text === '- my own line\n[mine](https://example.com/mine)', { r });
  stub.rows = [];
}
