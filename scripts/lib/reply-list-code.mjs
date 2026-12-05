// A code block under a numbered step (app/src/components/Transcript.tsx blocks/ListView): "1. Install:", an indented
// ```sh fence, then "2. Run" is one ol of 2 whose first li holds the .code-box, and Copy gives "npm i" without the
// step's indent. Control: a fence after the list with no indent is its own block. Run inside the stand-in's open
// conversation (behaviour.mjs, the stored-rows section).
export async function replyListCode({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['Steps:', '1. Install:', '   ```sh', '   npm i', '   ```', '2. Run', '', '```', 'done', '```'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const tops = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const lis = tops[0] ? [...tops[0].children].filter((e) => e.tagName === 'LI') : [];
    return {
      shown: !!a?.querySelector('.code-box'),
      tops: tops.map((e) => e.tagName.toLowerCase()),
      items: lis.length,
      inFirst: lis[0] ? lis[0].querySelectorAll('.code-box').length : 0,
      inSecond: lis[1] ? lis[1].querySelectorAll('.code-box').length : 0,
      boxes: a ? a.querySelectorAll('.code-box').length : 0,
      lastOut: !!a?.lastElementChild && !a.lastElementChild.closest('li') && !!(a.lastElementChild.matches('.code-box') || a.lastElementChild.querySelector('.code-box')),
      second: lis[1]?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply with its code blocks', r.shown, { r });
  // A stub clipboard: the page's own writeText, recorded.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await ev(() => document.querySelector('.bubble[data-role="assistant"] .bubble-text li .code-box button[aria-label="Copy code"]')?.click());
  await until(async () => (await ev(() => window.__copied.length)) > 0, 3000, 'copied').catch(() => {});
  const copied = await ev(() => window.__copied);
  check('a reply with "1. Install:", an indented ```sh fence and "2. Run" draws one ol of 2 items with the .code-box inside the first li',
    JSON.stringify(r.tops) === '["ol"]' && r.items === 2 && r.inFirst === 1 && r.inSecond === 0 && r.second === 'Run', { r });
  check("Copy on the step's code block gives exactly npm i, without the step's indent", JSON.stringify(copied) === '["npm i"]', { copied });
  check('control: an unindented fence after the list is still its own block, outside the list', r.boxes === 2 && r.lastOut, { r });
  stub.rows = [];
}
