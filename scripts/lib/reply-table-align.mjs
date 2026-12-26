// A reply's table lines its columns up as its rule line says (app/src/components/Transcript.tsx blocks/Rich):
// "|:--|:-:|--:|" draws the first column left, the second centred and the third right, header and body alike;
// a plain "---" column stands on the side its words begin, the left for these. ":--" over Arabic: text-rtl.mjs. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTableAlign({ check, precondition, ev, open, base, until, stub }) {
  const table = ['| a | b | c | d |', '|:--|:-:|--:|---|', '| 1 | 2 | 3 | 4 |', '| 10 | 20 | 30 | 40 |'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'line them up' },
    { seq: 2, role: 'assistant', source_markdown: table },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const t = document.querySelector('.bubble[data-role="assistant"] table');
    // The side it is drawn on: `start` (transcript.css) is the left for words read from the left, the right for the others.
    const side = (x) => { const s = getComputedStyle(x); return s.textAlign !== 'start' ? s.textAlign : s.direction === 'rtl' ? 'right' : 'left'; };
    return {
      shown: !!t,
      head: t ? [...t.querySelectorAll('thead th')].map(side) : [],
      body: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(side)) : [],
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored table').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply\'s table', r.shown && r.head.length === 4 && r.body.length === 2, { r });
  const want = '["left","center","right","left"]';
  check('a stored reply with | a | b | c | over |:--|:-:|--:| shows cells whose words stand left, center and right, header and body alike',
    JSON.stringify(r.head) === want && r.body.every((row) => JSON.stringify(row) === want), { r });
  stub.rows = [];
}
