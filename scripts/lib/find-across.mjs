// Find in the conversation (app/src/components/FindBar.tsx) finds words that cross formatting: a
// reply with **Oak** floor and a ```ts fence holding const a = 1 (const in its own keyword span,
// highlight.ts): finding 'oak floor' and 'const a' each shows '1 of 1', the mark holding the whole
// phrase. Control (passes before and after): 'oak' alone still finds its one match. Run on the live
// page against the stand-in.
export async function findAcross({ check, precondition, ev, open, base, until, stub, key, page }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'What should I lay?' },
    { seq: 2, role: 'assistant', source_markdown: ['**Oak** floor, it lasts.', '', '```ts', 'const a = 1', '```'].join('\n') },
  ];
  await open(`${base}/`);
  const shaped = () => ev(() => {
    const reply = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return !!reply?.querySelector('strong') && !!reply.querySelector('pre code .tok-kw') && !document.querySelector('.find-bar');
  });
  await until(shaped, 30000, 'the stored reply with its bold word and coloured code').catch(() => {});
  precondition('the live page shows the stored reply with **Oak** in bold, a coloured ```ts block, and no find bar', await shaped(), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  await ev(() => document.querySelector('.transcript')?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  await until(async () => await ev(() => document.activeElement?.classList.contains('find-field') ?? false), 3000, 'the find field').catch(() => {});

  // The count, and each marked match's text (the highlight's Ranges; without them, the <mark>s).
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    return {
      count: document.querySelector('.find-count')?.textContent ?? null,
      marks: reg ? [...(reg.get('find') ?? [])].map((r) => r.toString()) : [[...document.querySelectorAll('.find-mark')].map((m) => m.textContent).join('')],
    };
  });
  // Replace the field's words with these and wait for '1 of 1' with that one mark (each search
  // before this one also showed '1 of 1', so the count alone could be the last search's).
  const holds = (r, mark) => r.count === '1 of 1' && JSON.stringify(r.marks) === JSON.stringify([mark]);
  const search = async (words, mark) => {
    await ev(() => document.querySelector('.find-field')?.select());
    await page.send('Input.insertText', { text: words });
    await until(async () => holds(await read(), mark), 3000, `1 of 1 for ${words}`).catch(() => {});
    return read();
  };

  const bold = await search('oak floor', 'Oak floor');
  check("finding 'oak floor' across the bold Oak shows '1 of 1', the mark holding Oak floor", holds(bold, 'Oak floor'), { bold });

  const code = await search('const a', 'const a');
  check("finding 'const a' across the keyword span in the ```ts block shows '1 of 1', the mark holding const a", holds(code, 'const a'), { code });

  const alone = await search('oak', 'Oak');
  check("control: 'oak' alone still finds its one match, '1 of 1'", holds(alone, 'Oak'), { alone });

  await key('Escape');
  await until(async () => !(await ev(() => !!document.querySelector('.find-bar'))), 3000, 'the bar closed').catch(() => {});
  stub.rows = [];
}
