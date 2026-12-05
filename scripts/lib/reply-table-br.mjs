// A reply's table cell breaks its line at <br>, <br/> or <br /> (a cell cannot hold a newline; app/src/components/Transcript.tsx Inline br):
// "one<br>two" and "x<br/>y" each draw a br element and no "<br" text. Control: "<br>" inside a `code` span in a cell stays literal.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTableBr({ check, precondition, ev, open, base, until, stub }) {
  const table = ['| h1 | h2 |', '|---|---|', '| one<br>two | x<br/>y |', '| `a<br>b` | p<br />q |'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'br in cells' },
    { seq: 2, role: 'assistant', source_markdown: table },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const t = document.querySelector('.bubble[data-role="assistant"] table');
    const cell = (td) => ({ text: td.textContent, brs: td.querySelectorAll('br').length, code: [...td.querySelectorAll('code')].map((c) => c.textContent) });
    return { shown: !!t, body: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(cell)) : [] };
  });
  await until(async () => (await read()).shown, 30000, 'the stored table').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply\'s table with 2 rows of 2 cells', r.shown && r.body.length === 2 && r.body.every((row) => row.length === 2), { r });
  const [[one, xy], [code, pq]] = r.body;
  check('a table cell one<br>two draws one br element between one and two, and no <br text',
    one.brs === 1 && one.text === 'onetwo', { one });
  check('a table cell x<br/>y and p<br />q each draw one br element, and no <br text',
    xy.brs === 1 && xy.text === 'xy' && pq.brs === 1 && pq.text === 'pq', { xy, pq });
  check('control: <br> inside a code span in a cell stays literal text, no br element',
    code.brs === 0 && JSON.stringify(code.code) === '["a<br>b"]', { code });
  stub.rows = [];
}
