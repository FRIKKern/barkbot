// Your own message's links and code (app/src/components/OwnText.tsx): an http(s) address is a link that
// opens in a new tab and lines between ``` fences are one pre; nothing else is read, so **words** stay as typed.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function ownMessageLinks({ check, precondition, ev, open, base, until, stub }) {
  const mine = ['see https://example.com/a', '```', 'line one', '  line two', '```', '**not bold**'].join('\n');
  const ada = `${base}/?bot=ada`, bo = `${base}/?bot=bo`;
  const prose = [
    `"${ada}","${bo}"`,
    'See `https://example.com/a` “https://example.com/b” https://example.com/c。下一句 https://example.com/d—more **https://example.com/e**.',
    '- HTTP://example.com/app/[id]/page.tsx (https://example.com/Bash_(Unix_shell))',
    "https://example.com/Murphy's_law https://example.com/snake_case https://example.com/end_ https://example.com/a?b=1&c=2#d",
  ].join('\n');
  const urls = [
    ada, bo,
    ...['a', 'b', 'c', 'd', 'e'].map((p) => `https://example.com/${p}`),
    'HTTP://example.com/app/[id]/page.tsx', 'https://example.com/Bash_(Unix_shell)', "https://example.com/Murphy's_law",
    'https://example.com/snake_case', 'https://example.com/end_', 'https://example.com/a?b=1&c=2#d',
  ];
  const code = 'https://example.com/in-code';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: mine },
    { seq: 2, role: 'assistant', source_markdown: 'Noted.' },
    { seq: 3, role: 'user', source_markdown: [prose, '```', code, '```'].join('\n') },
  ];
  await open(`${base}/`);
  const read = (seq) => ev((id) => {
    const u = document.querySelector(`[data-key="seq-${id}"] .bubble[data-role="user"] .bubble-text`);
    return {
      shown: !!u,
      prose: u?.querySelector('p')?.textContent,
      links: u ? [...u.querySelectorAll('a')].map((x) => ({ href: x.getAttribute('href'), target: x.target, rel: x.rel, text: x.textContent })) : [],
      pre: u ? [...u.querySelectorAll('pre')].map((x) => x.textContent) : [],
      strong: u ? u.querySelectorAll('strong, b, h1, h2, h3, li').length : 0,
      text: u?.textContent ?? '',
    };
  }, seq);
  await until(async () => (await read(3)).shown, 30000, 'both stored messages').catch(() => {});
  const r = await read(1), marked = await read(3);
  precondition('the live page shows both stored messages of your own', r.shown && marked.shown, { r, marked });
  check('a stored user row reading see https://example.com/a and a ``` block of two lines shows one link with that href and target _blank and one pre holding both lines',
    r.links.length === 1 && r.links[0].href === 'https://example.com/a' && r.links[0].text === 'https://example.com/a'
      && r.links[0].target === '_blank' && /\bnoopener\b/.test(r.links[0].rel)
      && JSON.stringify(r.pre) === JSON.stringify(['line one\n  line two']) && !r.text.includes('```'), { r });
  check('control: **not bold** in your own message stays as typed', r.strong === 0 && r.text.includes('**not bold**'), { r });
  check('each link ends at its address, with the quotes, backticks, sentence and emphasis marks left in your words',
    marked.links.length === urls.length && marked.links.every((a, i) => a.href === urls[i] && a.text === urls[i]
      && a.target === '_blank' && /\bnoopener\b/.test(a.rel) && /\bnoreferrer\b/.test(a.rel)) && marked.prose === prose, marked);
  check('control: no bold or list, and the address in a closed fence is code alone',
    marked.strong === 0 && marked.pre.length === 1 && marked.pre[0] === code && !marked.links.some((a) => a.href === code), marked);
  stub.rows = [];
}
