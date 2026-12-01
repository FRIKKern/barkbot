// A reply's table lines its columns up as the rule line says (app/src/components/Transcript.tsx blocks/Rich):
// "|:--|:-:|--:|" draws the first column left, the second centred and the third right, header and cells alike;
// a bare "---" stays left. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTableAlign({ check, precondition, ev, open, base, until, stub }) {
  const table = ['| a | b | c | d |', '|:--|:-:|--:|---|', '| 1 | 2 | 3 | 4 |', '| 10 | 20 | 30 | 40 |'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'line them up' },
    { seq: 2, role: 'assistant', source_markdown: table },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const t = document.querySelector('.bubble[data-role="assistant"] table');
    const align = (x) => getComputedStyle(x).textAlign;
    return {
      shown: !!t,
      th: t ? [...t.querySelectorAll('thead th')].map(align) : [],
      rows: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(align)) : [],
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored table').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply\'s table', r.shown && r.th.length === 4 && r.rows.length === 2, { r });
  const want = JSON.stringify(['left', 'center', 'right', 'left']);
  check('a stored reply with | a | b | c | over |:--|:-:|--:| shows cells whose computed text-align is left, center and right, header and body alike',
    JSON.stringify(r.th) === want && r.rows.every((row) => JSON.stringify(row) === want), { r });
  stub.rows = [];
}
