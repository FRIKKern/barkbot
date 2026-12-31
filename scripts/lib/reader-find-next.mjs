// Command+G and Shift+Command+G (Ctrl off a Mac) in the text reader's own find: with the focus in the text they step to the next
// match and the one before, off the drawn lines too, and from the find's field one press is one step. Called in readerFind
// (reader-find.mjs) with "oak floor" in the find, 2 of 2, on line 48000 of 50,000. It leaves the find as it found it.

export async function readerFindNext({ check, ev, until, press, mods }) {
  const state = () => ev(() => {
    const box = document.querySelector('.text-reader .reader-text'), mark = box?.querySelector('mark.find-current');
    const v = box?.getBoundingClientRect(), r = mark?.getBoundingClientRect();
    return {
      count: document.querySelector('.text-reader .reader-find .find-count')?.textContent ?? null,
      line: mark?.closest('.reader-line').querySelector('.reader-num').textContent ?? null,
      inView: !!r && r.top >= v.top && r.bottom <= v.bottom + 1,
      focus: document.activeElement === box ? 'text' : document.activeElement?.matches('.reader-find input') ? 'field' : 'elsewhere',
    };
  });
  const focus = (q) => ev((q) => document.querySelector(q)?.focus(), q);
  const is = (s, count, line, on) => s.count === count && s.line === line && s.inView && s.focus === on;
  // Each step is waited for by its own count and line, which the step before did not have.
  const step = async (back, count, line, on) => {
    await press(back ? 'G' : 'g', 'KeyG', 71, mods + (back ? 8 : 0));
    await until(async () => is(await state(), count, line, on), 15000, `${back ? 'Shift+' : ''}Command+G in the reader, the focus in the ${on}: ${count} on line ${line}`);
    return state();
  };
  try {
    await focus('.text-reader .reader-text');
    const start = await state();
    check('before Command+G the second match is the current one and the focus is in the text', is(start, '2 of 2', '48000', 'text'), start);
    const before = await step(true, '1 of 2', '40000', 'text');
    const next = await step(false, '2 of 2', '48000', 'text');
    check('the focus in the text: Shift+Command+G goes to the match before, Command+G to the next, each marked and in view, and the focus stays',
      is(before, '1 of 2', '40000', 'text') && is(next, '2 of 2', '48000', 'text'), { before, next });
    await focus('.text-reader .reader-find input');
    // Two matches: a press that stepped twice would end where it began.
    const once = await step(false, '1 of 2', '40000', 'field');
    const back = await step(true, '2 of 2', '48000', 'field');
    check('the focus in the find field: one Command+G is one step, and Shift+Command+G one back', is(once, '1 of 2', '40000', 'field') && is(back, '2 of 2', '48000', 'field'), { once, back });
  } finally {
    await focus('.text-reader .reader-find input');
  }
}
