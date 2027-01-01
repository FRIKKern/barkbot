// A code block under a numbered step (app/src/components/Transcript.tsx blocks/ListView): "1. Install:", an indented
// ```sh fence, then "2. Run" is one ol of 2 whose first li holds the .code-box, and Copy gives "npm i" without the
// step's indent. The step's words after its code, and after a list in it, stand below those, as the bot wrote them: before,
// they stood above the code. "3. ```sh", a fence on the step's own line, is that step's code box, at its number: before, its
// closing line opened a block that took the rest of the reply. Control: a fence after the list with no indent is its own block.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
const STEP = ['Install:', 'npm i', 'Then wait.', 'one thing', 'Go on.'];

export async function replyListCode({ check, precondition, ev, open, base, until, stub }) {
  const python = 'def total(items):\n  return sum(items)';
  const reply = ['Steps:', '1. Install:', '   ```sh', '   npm i', '   ```', '   Then wait.', '   - one thing', '', '   Go on.', '2. Run', '3. ```sh', '   npm test', '   ```',
    '4. Add this function:', '   ```python', python, '   ```', '', '```', 'done', '```'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev((step) => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const tops = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const lis = tops[0] ? [...tops[0].children].filter((e) => e.tagName === 'LI') : [];
    // Where the step's words are drawn, line by line: the code's own text can be in several nodes, so its box is asked.
    const place = (words) => {
      const all = lis[0] ? document.createTreeWalker(lis[0], NodeFilter.SHOW_TEXT) : null;
      for (let n = all?.nextNode(); n; n = all.nextNode()) {
        const code = n.parentElement.closest('pre');
        if (!(code ? code.textContent === words : n.data.includes(words))) continue;
        const range = document.createRange(); range.selectNodeContents(code ?? n);
        const r = range.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), high: r.height > 5 };
      }
      return null;
    };
    return {
      shown: !!a?.querySelector('.code-box'),
      tops: tops.map((e) => e.tagName.toLowerCase()),
      items: lis.length,
      inFirst: lis[0] ? lis[0].querySelectorAll('.code-box').length : 0,
      inSecond: lis[1] ? lis[1].querySelectorAll('.code-box').length : 0,
      boxes: a ? a.querySelectorAll('.code-box').length : 0,
      lastOut: !!a?.lastElementChild && !a.lastElementChild.closest('li') && !!(a.lastElementChild.matches('.code-box') || a.lastElementChild.querySelector('.code-box')),
      second: lis[1]?.textContent ?? '',
      // The step whose code opens on its own line: its box, that box's code, and how far under the step's top it stands.
      third: ((li, box) => (box ? { boxes: li.querySelectorAll('.code-box').length, code: box.querySelector('pre')?.textContent, words: li.textContent.includes('`'), under: Math.round(box.getBoundingClientRect().top - li.getBoundingClientRect().top) } : null))(lis[2], lis[2]?.querySelector('.code-box')),
      places: step.map(place),
    };
  }, STEP);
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
  check('four steps draw one ol with the .code-box inside the first li and none in the second',
    JSON.stringify(r.tops) === '["ol"]' && r.items === 4 && r.inFirst === 1 && r.inSecond === 0 && r.second === 'Run', { r });
  check('"3. ```sh" is a step with its code box and no words of the fence, the box at the step\'s own top',
    r.third?.boxes === 1 && r.third.code === 'npm test' && !r.third.words && Math.abs(r.third.under) <= 2, { third: r.third });
  check("the step's words after its code and after its list are drawn below those, each part under the one before it",
    r.places.length === STEP.length && r.places.every((p, i) => p?.high && (i === 0 || (!!r.places[i - 1] && p.top >= r.places[i - 1].bottom - 1))), { step: STEP, places: r.places });
  check("Copy on the step's code block gives exactly npm i, without the step's indent", JSON.stringify(copied) === '["npm i"]', { copied });
  const shown = await ev(() => {
    const box = document.querySelector('.bubble[data-role="assistant"] .bubble-text ol > li:nth-child(4) .code-box');
    box?.querySelector('button[aria-label="Copy code"]')?.click();
    return box?.querySelector('pre')?.textContent;
  });
  const pasted = await ev(() => window.__copied.slice(1));
  check('when def starts flush left under a step, the code box and Copy both keep the two spaces before return',
    shown === python && pasted.length === 1 && pasted[0] === python, { shown, pasted });
  check('control: an unindented fence after the list is still its own block, outside the list', r.boxes === 4 && r.lastOut, { r });
  stub.rows = [];
}
