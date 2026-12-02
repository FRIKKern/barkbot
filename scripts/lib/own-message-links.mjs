// Your own message (app/src/components/OwnText.tsx): an http(s) address is a link that opens in a new
// tab with no opener, and lines between ``` fences are one code block, as in a reply. Control: nothing
// else is read from your words, so **not bold** stays as typed, with its stars.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section, after replyMarkdown).
export async function ownMessageLinks({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'see https://example.com/a\n```\nline one\nline two\n```\n**not bold**' },
    { seq: 2, role: 'assistant', source_markdown: 'Noted.' },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const u = document.querySelector('.bubble[data-role="user"] .bubble-text');
    return u ? {
      links: [...u.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel, text: a.textContent })),
      pre: [...u.querySelectorAll('pre')].map((p) => p.textContent),
      strong: u.querySelectorAll('strong').length,
      paras: [...u.querySelectorAll('p')].map((p) => p.textContent),
    } : null;
  });
  await until(async () => !!(await read()), 30000, 'your stored message').catch(() => {});
  const r = await read();
  precondition('the live page shows your stored message', !!r, { r });
  check('a stored user row reading see https://example.com/a and a ``` block of two lines shows one link with that href and target _blank and one pre holding both lines',
    JSON.stringify(r?.links) === JSON.stringify([{ href: 'https://example.com/a', target: '_blank', rel: 'noopener noreferrer', text: 'https://example.com/a' }])
      && JSON.stringify(r?.pre) === JSON.stringify(['line one\nline two']) && !r.paras.some((t) => t.includes('```')), { r });
  check('control: **not bold** in your own message stays as typed', r?.strong === 0 && r.paras.at(-1) === '**not bold**', { r });
  stub.rows = [];
}
