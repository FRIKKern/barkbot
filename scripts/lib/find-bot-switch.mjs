// With the find bar open, picking another bot searches that bot's conversation at once
// (app/src/components/FindBar.tsx): the pick draws the page anew with the bar still open on its
// words, and the bar watches the new transcript. Before, the bar closed with the old page, and while
// open it watched only the transcript it opened on. Ada has oak twice and Bea once: Command+F oak reads 1 of 2;
// pick Bea and, with no key pressed, within 2 s it reads 1 of 1 with one mark, in Bea's transcript.
// Control: typing more on Ada still recounts. Read on the live page with two bots, `first` (Ada, its
// conversation `session`) and `second` (Bea, hers).
export async function findBotSwitch({ check, precondition, ev, open, base, until, wait, page, click, stub, first, second }) {
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: 'Is oak hard?' }, { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts.' }]);
  stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: 'Pine or birch?' }, { seq: 2, role: 'assistant', source_markdown: 'Birch, or oak if you can.' }]);
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  // The bar, its count, and every mark: how many, and how many sit in the transcript on screen now.
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const log = document.querySelector('.transcript');
    const marks = reg ? [...(reg.get('find') ?? [])].map((r) => r.startContainer) : [...document.querySelectorAll('.find-mark')];
    return {
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      words: log?.textContent ?? '',
      bar: !!document.querySelector('.find-bar'),
      value: document.querySelector('.find-field')?.value ?? null,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: marks.length,
      inLog: marks.filter((n) => n.isConnected && !!log?.contains(n)).length,
    };
  });
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const field = () => ev(() => document.querySelector('.find-field')?.select());

  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const s = await read(); return s.header === first.name && /oak floor/.test(s.words) && !!(await tileOf(second.name)); }, 15000, `${first.name}'s rows`).catch(() => {});
    await wait(300);
    const start = await read();
    precondition(`${first.name}'s page shows her rows with oak twice, ${second.name}'s tile is there, and no find bar`,
      start.header === first.name && /Is oak hard\?/.test(start.words) && /oak floor/.test(start.words) && !start.bar && !!(await tileOf(second.name)), start);

    await ev(() => document.querySelector('.transcript')?.focus());
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await ev(() => document.activeElement?.classList.contains('find-field'))) === true, 3000, 'the find field').catch(() => {});
    // The bar selects its field a frame after it opens: typed before that, the words would be selected.
    await wait(200);
    await page.send('Input.insertText', { text: 'oak' });
    await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2').catch(() => {});
    const onFirst = await read();

    // Control: typing more on the same bot still recounts (oak f: the floor only), then back to oak.
    await page.send('Input.insertText', { text: ' f' });
    await until(async () => (await read()).count === '1 of 1', 3000, '1 of 1 for oak f').catch(() => {});
    const more = await read();
    await field();
    await page.send('Input.insertText', { text: 'oak' });
    await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2 again').catch(() => {});
    const again = await read();
    check(`control: on ${first.name}'s page oak reads 1 of 2 with 2 marks, and typing more (oak f) recounts to 1 of 1`,
      onFirst.count === '1 of 2' && onFirst.marked === 2 && onFirst.inLog === 2 && more.value === 'oak f' && more.count === '1 of 1' && more.marked === 1 && again.count === '1 of 2',
      { onFirst, more, again });

    // Bea picked with the bar open: no key pressed after.
    const at = await tileOf(second.name);
    if (at) await click(...at);
    await until(async () => { const s = await read(); return s.header === second.name && /Birch, or oak/.test(s.words); }, 10000, `${second.name}'s rows`).catch(() => {});
    const shown = await read();
    await until(async () => { const s = await read(); return s.count === '1 of 1' && s.marked === 1 && s.inLog === 1; }, 2000, `1 of 1 in ${second.name}'s transcript`).catch(() => {});
    const onSecond = await read();
    check(`with the find bar open, picking ${second.name} searches her conversation at once: within 2 s oak reads 1 of 1 with one mark, in her transcript`,
      !!at && shown.header === second.name && /Birch, or oak/.test(shown.words) && !/oak floor/.test(shown.words)
        && onSecond.bar && onSecond.value === 'oak' && onSecond.count === '1 of 1' && onSecond.marked === 1 && onSecond.inLog === 1,
      { tile: !!at, shown, onSecond });

    await press('Escape', 'Escape', 27);
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  } finally {
    stub.rowsBy.set(first.session, keptA);
    stub.rowsBy.set(second.session, keptB);
  }
}
