// An indented paragraph after a blank line under a list item (app/src/components/Transcript.tsx blocks): "1. Step",
// blank, "   More about it", blank, "2. Next" is one ol of 2 whose first li holds "More about it" without its indent.
// Control: an unindented paragraph after a blank line still ends the list. Run inside the stand-in's open
// conversation (behaviour.mjs, the stored-rows section).
export async function replyListPara({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['1. Step', '', '   More about it', '', '2. Next', '', 'Done here.'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const tops = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const lis = tops[0] ? [...tops[0].children].filter((e) => e.tagName === 'LI') : [];
    const last = a?.lastElementChild;
    return {
      shown: !!a && (a.textContent ?? '').includes('Done here.'),
      tops: tops.map((e) => e.tagName.toLowerCase()),
      items: lis.length,
      first: lis[0]?.textContent ?? '',
      second: lis[1]?.textContent ?? '',
      last: last && !last.closest('li') && !last.matches('ul, ol') ? last.textContent : null,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a reply with "1. Step", blank, "   More about it", blank, "2. Next" draws one ol of 2 items, the first holding More about it with no leading space',
    JSON.stringify(r.tops) === '["ol"]' && r.items === 2 && /\nMore about it$/.test(r.first) && !/ More about it/.test(r.first) && r.second === 'Next', { r });
  check('control: an unindented paragraph after a blank line still ends the list', r.last === 'Done here.', { r });
  stub.rows = [];
}
