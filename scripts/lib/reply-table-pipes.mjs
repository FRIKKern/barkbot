// A reply's table cell keeps a pipe that sits inside a `code` span or after a backslash (app/src/components/Transcript.tsx cells):
// "| `a|b` | c |" is two cells, `a|b` and c, and "| x \| y | z |" is two cells, x | y and z. Control: a plain row still parts at its pipes.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTablePipes({ check, precondition, ev, open, base, until, stub }) {
  const table = ['| h1 | h2 |', '|---|---|', '| `a|b` | c |', '| x \\| y | z |', '| p | q |'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'pipes in cells' },
    { seq: 2, role: 'assistant', source_markdown: table },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const t = document.querySelector('.bubble[data-role="assistant"] table');
    return {
      shown: !!t,
      head: t ? [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim()) : [],
      body: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map((x) => x.textContent.trim())) : [],
      code: t ? [...t.querySelectorAll('tbody td code')].map((x) => x.textContent) : [],
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored table').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply\'s 2-column table with 3 rows', r.shown && r.head.length === 2 && r.body.length === 3, { r });
  check('a table row | `a|b` | c | has 2 cells reading a|b (in code) and c',
    JSON.stringify(r.body[0]) === '["a|b","c"]' && r.code[0] === 'a|b', { r });
  check('a table row | x \\| y | z | has 2 cells reading x | y and z, no stray backslash',
    JSON.stringify(r.body[1]) === '["x | y","z"]', { r });
  check('control: a plain row | p | q | still parts at its pipes into 2 cells p and q',
    JSON.stringify(r.body[2]) === '["p","q"]', { r });
  stub.rows = [];
}
