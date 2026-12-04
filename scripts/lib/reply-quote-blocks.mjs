// A reply's quote holds blocks (app/src/components/Transcript.tsx Rich): its lines are read as a reply is,
// so "> - a", "> - b" is a list in the quote and "> ```sh" fences a code block with its Copy button.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyQuoteBlocks({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['The log said:', '> Two steps:', '> - a', '> - b', '> ```sh', '> npm run gate', '> ```', '', 'Then it stopped.'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what broke?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const q = a ? [...a.querySelectorAll('blockquote')] : [];
    const b = q[0];
    return {
      shown: !!a,
      quotes: q.length,
      lists: b ? b.querySelectorAll('ul').length : -1,
      items: b ? [...b.querySelectorAll('ul > li')].map((li) => li.textContent) : [],
      boxes: b ? b.querySelectorAll('.code-box').length : -1,
      code: b?.querySelector('.code-box code')?.textContent ?? null,
      copy: !!b?.querySelector('.code-box .code-copy'),
      text: b?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a quote holding - a, - b and a ```sh fence shows one ul of 2 li and one .code-box, with no - or ``` left in its text',
    r.quotes === 1 && r.lists === 1 && JSON.stringify(r.items) === JSON.stringify(['a', 'b'])
      && r.boxes === 1 && r.code === 'npm run gate' && r.copy
      && !r.text.includes('```') && !/(^|\n)- /.test(r.text) && !r.text.includes('- a'), { r });
  stub.rows = [];
}
