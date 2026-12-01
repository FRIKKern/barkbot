// A reply's table lines up each column as its rule line says (app/src/components/Transcript.tsx blocks/Rich):
// ":---" or "---" left, ":---:" centre, "---:" right, header and body alike.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTableAlign({ check, precondition, ev, open, base, until, stub }) {
  const table = ['| a | b | c |', '|:--|:-:|--:|', '| 1 | 2 | 3 |', '| 10 | 20 | 30 |'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'line them up' },
    { seq: 2, role: 'assistant', source_markdown: table },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const t = document.querySelector('.bubble[data-role="assistant"] table');
    const align = (cells) => [...cells].map((x) => getComputedStyle(x).textAlign);
    return {
      shown: !!t,
      head: t ? align(t.querySelectorAll('thead th')) : [],
      rows: t ? [...t.querySelectorAll('tbody tr')].map((r) => align(r.querySelectorAll('td'))) : [],
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored table').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply\'s table', r.shown, { r });
  const want = '["left","center","right"]';
  check('a stored reply with | a | b | c | over |:--|:-:|--:| shows cells whose computed text-align is left, center and right, header and body alike',
    JSON.stringify(r.head) === want && r.rows.length === 2 && r.rows.every((x) => JSON.stringify(x) === want), { r });
  stub.rows = [];
}
