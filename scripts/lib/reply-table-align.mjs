// A reply's table lines up each column as its rule line says (app/src/components/Transcript.tsx blocks/Rich):
// ":---:" centres the column and "---:" puts it right, header and body alike; "---" and ":---" stay left.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTableAlign({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'line them up' },
    { seq: 2, role: 'assistant', source_markdown: ['| a | b | c | d |', '|:--|:-:|--:|---|', '| 1 | 2 | 3 | 4 |'].join('\n') },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const t = document.querySelector('.bubble[data-role="assistant"] table');
    const aligns = (sel) => (t ? [...t.querySelectorAll(sel)].map((x) => getComputedStyle(x).textAlign) : []);
    return { shown: !!t, th: aligns('thead th'), td: aligns('tbody td') };
  });
  await until(async () => (await read()).shown, 30000, 'the stored table').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored table', r.shown, { r });
  const want = '["left","center","right","left"]';
  check('a stored reply with | a | b | c | over |:--|:-:|--:| shows cells whose computed text-align is left, center and right, header and body alike',
    JSON.stringify(r.th) === want && JSON.stringify(r.td) === want, { r });
  stub.rows = [];
}
