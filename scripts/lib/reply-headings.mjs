// A reply's headings and rules (app/src/components/Transcript.tsx blocks/Rich): a "# ", "## " or "### "
// line shows as an h1, h2 or h3 without its hash marks, and a line of only --- or *** as an hr.
// Your own message stays as typed. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyHeadings({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['# Big **title**', 'Some words.', '', '## Part two', '---', '### Small', 'More words.', '***', '#not a heading'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: '# my own line\n---' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const at = (role) => document.querySelector(`.bubble[data-role="${role}"] .bubble-text`);
    const a = at('assistant'), u = at('user');
    const heads = a ? [...a.querySelectorAll('h1, h2, h3')].map((h) => [h.tagName.toLowerCase(), h.textContent]) : [];
    return {
      shown: !!a && !!u,
      heads,
      bold: a?.querySelector('h1 strong')?.textContent ?? null,
      hrs: a ? a.querySelectorAll('hr').length : 0,
      sizes: a ? [...a.querySelectorAll('h1, h2, h3')].map((h) => parseFloat(getComputedStyle(h).fontSize)) : [],
      text: a?.textContent ?? '',
      own: u?.textContent ?? '',
      ownMarks: u ? u.querySelectorAll('h1, h2, h3, hr').length : -1,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored message and reply', r.shown, { r });
  check('a stored reply\'s # and ## lines are h-level headings without hash marks, a --- line is an hr, your own # line stays text',
    JSON.stringify(r.heads) === '[["h1","Big title"],["h2","Part two"],["h3","Small"]]' && r.bold === 'title'
      && r.hrs === 2 && r.sizes.length === 3 && r.sizes[0] > r.sizes[1] && r.sizes[1] > r.sizes[2]
      && r.text.includes('#not a heading') && !r.text.includes('# Big') && !r.text.includes('---')
      && r.own === '# my own line\n---' && r.ownMarks === 0, { r });
  stub.rows = [];
}
