// A reply's quotes (app/src/components/Transcript.tsx blocks/Rich): a run of "> " lines shows as one
// blockquote holding its lines without the marks, bold and code still marked; a ">" mid-line stays text.
// Your own message stays as typed. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyQuote({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['It said:', '> Error: **disk** full', '> at `write()`', '', 'So 2 > 1 here.'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: '> my own line' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const at = (role) => document.querySelector(`.bubble[data-role="${role}"] .bubble-text`);
    const a = at('assistant'), u = at('user');
    const q = a ? [...a.querySelectorAll('blockquote')] : [];
    return {
      shown: !!a && !!u,
      quotes: q.map((b) => b.textContent),
      bold: q[0]?.querySelector('strong')?.textContent ?? null,
      code: q[0]?.querySelector('code')?.textContent ?? null,
      paras: a ? [...a.querySelectorAll(':scope > p')].map((p) => p.textContent) : [],
      own: u?.textContent ?? '',
      ownQuotes: u ? u.querySelectorAll('blockquote').length : -1,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored message and reply', r.shown, { r });
  check('two stored > lines are one blockquote holding both lines without the >, a > mid-line stays text',
    JSON.stringify(r.quotes) === JSON.stringify(['Error: disk full\nat write()']) && r.bold === 'disk' && r.code === 'write()'
      && JSON.stringify(r.paras) === JSON.stringify(['It said:', 'So 2 > 1 here.'])
      && r.own === '> my own line' && r.ownQuotes === 0, { r });
  stub.rows = [];
}
