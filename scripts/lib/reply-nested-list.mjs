// A reply's nested lists (app/src/components/Transcript.tsx blocks/ListView): an item indented under another
// shows as a list inside that item, so "1. step", "   - detail", "2. next" is one ol of 2 whose first li holds a ul of 1.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyNestedList({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['Steps:', '1. Open the **file**', '   - check the name', '2. Save it'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const tops = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const ol = tops[0];
    const lis = ol ? [...ol.children].filter((e) => e.tagName === 'LI') : [];
    const inner = lis[0] ? [...lis[0].children].filter((e) => e.matches('ul, ol')) : [];
    return {
      shown: !!a,
      tops: tops.map((e) => e.tagName.toLowerCase()),
      items: lis.length,
      inner: inner.map((e) => [e.tagName.toLowerCase(), e.querySelectorAll(':scope > li').length, e.textContent]),
      bold: lis[0]?.querySelector(':scope > strong')?.textContent ?? null,
      second: lis[1]?.textContent ?? '',
      text: a?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a stored reply with 1. / 2. steps and an indented - bullet under step 1 shows one ol of 2 items whose first li holds a ul of 1',
    JSON.stringify(r.tops) === '["ol"]' && r.items === 2
      && JSON.stringify(r.inner) === '[["ul",1,"check the name"]]' && r.bold === 'file'
      && r.second === 'Save it' && !r.text.includes('- check'), { r });
  stub.rows = [];
}
