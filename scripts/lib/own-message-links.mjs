// Your own message's links and code (app/src/components/OwnText.tsx): an http(s) address is a link that
// opens in a new tab and lines between ``` fences are one pre; nothing else is read, so **words** stay as typed.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function ownMessageLinks({ check, precondition, ev, open, base, until, stub }) {
  const mine = ['see https://example.com/a', '```', 'line one', '  line two', '```', '**not bold**'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: mine },
    { seq: 2, role: 'assistant', source_markdown: 'Noted.' },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const u = document.querySelector('.bubble[data-role="user"] .bubble-text');
    return {
      shown: !!u,
      links: u ? [...u.querySelectorAll('a')].map((x) => ({ href: x.getAttribute('href'), target: x.target, rel: x.rel, text: x.textContent })) : [],
      pre: u ? [...u.querySelectorAll('pre')].map((x) => x.textContent) : [],
      strong: u ? u.querySelectorAll('strong, b, h1, h2, h3, li').length : 0,
      text: u?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored message').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored message of your own', r.shown, { r });
  check('a stored user row reading see https://example.com/a and a ``` block of two lines shows one link with that href and target _blank and one pre holding both lines',
    r.links.length === 1 && r.links[0].href === 'https://example.com/a' && r.links[0].text === 'https://example.com/a'
      && r.links[0].target === '_blank' && /\bnoopener\b/.test(r.links[0].rel)
      && JSON.stringify(r.pre) === JSON.stringify(['line one\n  line two']) && !r.text.includes('```'), { r });
  check('control: **not bold** in your own message stays as typed', r.strong === 0 && r.text.includes('**not bold**'), { r });
  stub.rows = [];
}
