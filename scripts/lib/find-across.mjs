// Find in the conversation (app/src/components/FindBar.tsx) finds words that cross formatting: a
// reply with **Oak** floor and a ```ts fence holding const a = 1 (const in its own keyword span,
// highlight.ts): finding 'oak floor' and 'const a' each shows '1 of 1', the mark holding the whole
// phrase. Control (passes before and after): 'oak' alone still finds its one match. Run on the live
// page against the stand-in.
// And it goes across: a match far to the right in a long line of code, or in a wide table, is scrolled into
// sight in its own box. Before, only the conversation moved, up and down: '1 of 1', and the word nowhere.
export async function findAcross({ check, precondition, ev, open, base, until, stub, key, page }) {
  const cell = 'a_very_long_cell_that_will_not_wrap_'.repeat(4);
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'What should I lay?' },
    { seq: 2, role: 'assistant', source_markdown: ['**Oak** floor, it lasts.', '', '```ts', 'const a = 1', '```'].join('\n') },
    { seq: 3, role: 'user', source_markdown: 'And something wide?' },
    { seq: 4, role: 'assistant', source_markdown: ['```', `linnet ${'. '.repeat(120)}heron`, '```', '', '| One | Two | Three |', '|---|---|---|', `| ${cell} | ${cell} | plover |`].join('\n') },
  ];
  await open(`${base}/`);
  const shaped = () => ev(() => {
    const reply = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return !!reply?.querySelector('strong') && !!reply.querySelector('pre code .tok-kw') && !document.querySelector('.find-bar');
  });
  await until(shaped, 30000, 'the stored reply with its bold word and coloured code').catch(() => {});
  precondition('the live page shows the stored reply with **Oak** in bold, a coloured ```ts block, and no find bar', await shaped(), {});
  const boxes = () => ev(() => { const reply = [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1); return [reply?.querySelector('pre'), reply?.querySelector('.table-box')].map((b) => b && { over: b.scrollWidth - b.clientWidth, at: b.scrollLeft }); });
  const wide = await boxes();
  precondition('the last reply has a line of code and a table each more than 200 wider than its box, both at their start', wide.every((b) => b && b.over > 200 && b.at === 0), { wide });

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

  // How far the word stands inside its own box's edges, from the text itself and not from the mark: below 0 it is cut or out of sight.
  const where = (word) => ev((w) => {
    const reply = [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1), walk = document.createTreeWalker(reply, NodeFilter.SHOW_TEXT);
    let n = walk.nextNode();
    while (n && !n.data.includes(w)) n = walk.nextNode();
    const box = n?.parentElement.closest('pre, .table-box');
    if (!box) return null;
    const r = document.createRange();
    r.setStart(n, n.data.indexOf(w)); r.setEnd(n, n.data.indexOf(w) + w.length);
    const m = r.getBoundingClientRect(), v = box.getBoundingClientRect();
    return { left: Math.round(m.left - v.left), right: Math.round(v.right - m.right), wide: Math.round(m.width), at: Math.round(box.scrollLeft) };
  }, word);
  const sees = (p) => !!p && p.wide > 5 && p.left >= 0 && p.right >= 0;
  const comes = (word) => until(async () => sees(await where(word)), 3000, `${word} in sight in its box`).catch(() => {});

  const hid = await where('heron');
  const heron = await search('heron', 'heron');
  await comes('heron');
  const far = await where('heron');
  check("finding 'heron', far to the right in a long line of code, scrolls the code to it, so the whole word is in sight (control: it was out of sight before)", !!hid && !sees(hid) && hid.at === 0 && holds(heron, 'heron') && sees(far) && far.at > 200, { hid, heron, far });

  // The code put back at its start by hand stays there; Enter, with the one match, goes to it again.
  await ev(() => { [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1).querySelector('pre').scrollLeft = 0; });
  await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  const back = await where('heron');
  await key('Enter');
  await comes('heron');
  const again = await where('heron');
  check('the code scrolled back by hand stays where it was put, and Enter goes to the word once more', !!back && back.at === 0 && !sees(back) && sees(again), { back, again });

  const linnet = await search('linnet', 'linnet');
  await comes('linnet');
  const home = await where('linnet');
  check("then finding 'linnet', at the start of that line, scrolls the code back to it", holds(linnet, 'linnet') && sees(home) && home.at < far?.at, { linnet, home });

  const out = await where('plover');
  const plover = await search('plover', 'plover');
  await comes('plover');
  const last = await where('plover');
  check("finding 'plover', in the last column of a wide table, scrolls the table to it (control: it was out of sight before)", !!out && !sees(out) && holds(plover, 'plover') && sees(last), { out, plover, last });

  await key('Escape');
  await until(async () => !(await ev(() => !!document.querySelector('.find-bar'))), 3000, 'the bar closed').catch(() => {});
  stub.rows = [];
}
