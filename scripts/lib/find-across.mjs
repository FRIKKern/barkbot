// Find in the conversation (app/src/components/FindBar.tsx) reads each bubble's text nodes as one
// string, so a match may cross bold, a link or a code block's coloured words: in a reply holding
// '**Oak** floor' and a ```ts fence 'const a = 1', 'oak floor' and 'const a' each show '1 of 1' and
// mark the whole words. Control (passes before and after): 'oak' alone still finds its one match, and
// 'pinewood' over two paragraphs (Pine, wood) finds none. Run on the live page against the stand-in.
export async function findAcross({ check, precondition, ev, open, base, until, stub, page }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Which floor?' },
    { seq: 2, role: 'assistant', source_markdown: ['**Oak** floor lasts.', '', '```ts', 'const a = 1', '```', '', 'Pine', '', 'wood'].join('\n') },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 2, 30000, 'the two stored rows').catch(() => {});
  precondition('the live page shows the two stored rows, the reply with bold Oak and a coloured ts block, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 2 && !!document.querySelector('.bubble-text strong') && !!document.querySelector('.bubble-text pre code .tok-kw') && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await until(async () => (await ev(() => document.activeElement?.classList.contains('find-field') ?? false)), 3000, 'the find field').catch(() => {});

  // The count and the text of each marked match (a Range's own text, or the marks of one match joined).
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const marked = reg ? [...(reg.get('find') ?? [])].map((r) => r.toString()) : [[...document.querySelectorAll('.find-mark')].map((m) => m.textContent).join('')];
    return { count: document.querySelector('.find-count')?.textContent ?? null, marked };
  });
  const search = async (text, want) => {
    await ev(() => document.querySelector('.find-field')?.select());
    await page.send('Input.insertText', { text });
    await until(async () => (await read()).count === want, 3000, want).catch(() => {});
    return read();
  };

  const bold = await search('oak floor', '1 of 1');
  check("'oak floor' across bold Oak and the plain ' floor' shows '1 of 1' and marks 'Oak floor'",
    bold.count === '1 of 1' && bold.marked.length === 1 && bold.marked[0] === 'Oak floor', { bold });
  const code = await search('const a', '1 of 1');
  check("'const a' across the ts block's coloured const and the plain ' a' shows '1 of 1' and marks 'const a'",
    code.count === '1 of 1' && code.marked.length === 1 && code.marked[0] === 'const a', { code });
  const apart = await search('pinewood', 'No matches');
  check("control: 'pinewood' over two paragraphs (Pine, wood) says No matches: a paragraph's end does not join the next",
    apart.count === 'No matches' && apart.marked.every((t) => !t), { apart });
  const alone = await search('oak', '1 of 1');
  check("control: 'oak' alone still shows '1 of 1' and marks Oak", alone.count === '1 of 1' && alone.marked.length === 1 && alone.marked[0] === 'Oak', { alone });

  await ev(() => document.querySelector('.find-close')?.click());
  await until(async () => !(await ev(() => !!document.querySelector('.find-bar'))), 3000, 'the bar closed').catch(() => {});
  stub.rows = [];
}
