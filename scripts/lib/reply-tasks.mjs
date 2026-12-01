// A reply's task list (app/src/components/Transcript.tsx blocks/ListView): "- [ ] a" and "- [x] b" show as
// list items with a drawn box, open or done, and no brackets; a "[ ]" mid-line stays text.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyTasks({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['Plan:', '- [ ] a', '- [x] b', '', 'keep [ ] here'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'plan?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const uls = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const lis = uls[0] ? [...uls[0].children].filter((e) => e.tagName === 'LI') : [];
    return {
      shown: !!a,
      lists: uls.map((e) => e.tagName.toLowerCase()),
      items: lis.map((li) => {
        const box = li.querySelector(':scope > .task-box');
        return [li.textContent, box ? box.getAttribute('aria-label') : null, box ? box.hasAttribute('data-done') : null, li.querySelectorAll('input').length];
      }),
      last: a?.lastElementChild?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a stored reply with - [ ] a and - [x] b shows one ul of 2 li, each with a box (one marked done, aria-label Done / Not done) and text a and b without brackets',
    JSON.stringify(r.lists) === '["ul"]'
      && JSON.stringify(r.items) === '[["a","Not done",false,0],["b","Done",true,0]]'
      && r.last === 'keep [ ] here', { r });
  stub.rows = [];
}
