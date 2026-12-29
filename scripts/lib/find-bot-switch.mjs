// With the find bar open, picking another bot searches that bot's conversation at once
// (app/src/components/FindBar.tsx): the pick draws the page anew with the bar still open on its
// words, and the bar watches the new transcript. Before, the bar closed with the old page, and while
// open it watched only the transcript it opened on. Ada has oak twice and Bea once: Command+F oak reads 1 of 2;
// pick Bea and, with no key pressed, within 2 s it reads 1 of 1 with one mark, in Bea's transcript.
// Control: typing more on Ada still recounts. Read on the live page with two bots, `first` (Ada, its
// conversation `session`) and `second` (Bea, hers).
export async function findBotSwitch({ check, precondition, ev, open, base, until, page, click, stub, first, second }) {
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  const key = `barkbot.bot.${second.id}`, saved = stub.prefs.get(key), sessions = stub.sessions;
  precondition('two saved conversations and no hold or failure on the second', keptA && keptB && saved?.session_id === second.session &&
    sessions.some((s) => s.id === second.session) && !stub.slow.has(second.session) && !stub.failShow.has(second.session) && !stub.holdHosts);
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
      selected: document.querySelector('.rail-tile[aria-current="page"]')?.getAttribute('aria-label').split(', ')[0],
      address: new URL(location.href).searchParams.get('bot'), bot: log?.dataset.botId,
      stored: document.querySelector('.share')?.dataset.stored,
      rows: log?.querySelectorAll('.bubble').length,
      words: log?.textContent ?? '',
      bar: !!document.querySelector('.find-bar'),
      value: document.querySelector('.find-field')?.value ?? null,
      count: document.querySelector('.find-bar .find-count[aria-live="polite"]')?.textContent ?? null,
      marked: marks.length,
      inLog: marks.filter((n) => n.isConnected && !!log?.contains(n)).length,
    };
  });
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const field = () => ev(() => document.querySelector('.find-field')?.select());
  const on = (s, bot) => s.bot === bot.id && s.address === bot.id && s.selected === bot.name && s.header === bot.name;
  const see = async (what, fits, ms = 15000) => {
    let state;
    await until(async () => fits(state = await read()), ms, what);
    return state;
  };
  const find = async (bot, text, beforeTyping) => {
    await open(`${base}/?bot=${bot.id}`);
    await see(`${bot.name}'s page without Find`, (s) => on(s, bot) && !s.bar);
    await ev(() => document.querySelector('.transcript')?.focus());
    await press('f', 'KeyF', 70, modifiers);
    await until(() => ev(() => document.activeElement?.classList.contains('find-field')), 10000, 'the find field');
    // The bar selects its field a frame after it opens: typed before that, the words would be selected.
    await ev(() => new Promise((done) => requestAnimationFrame(() => done(true))));
    await beforeTyping?.();
    await page.send('Input.insertText', { text });
    await see(text, (s) => on(s, bot) && s.value === text && s.count !== null);
  };
  // Watch the whole page from the click or input, since a pick replaces the live region itself.
  // Include text replaced again before the observer runs.
  const watch = (event = 'click') => ev((event) => {
    const line = '.find-count[aria-live="polite"]', said = [], changes = [];
    const note = (s) => { if (typeof s === 'string' && said.at(-1) !== s) said.push(s); };
    const observer = new MutationObserver((edits) => {
      for (const e of edits) {
        if (e.type === 'characterData' && e.target.parentElement?.matches(line)) note(e.oldValue);
        if (e.type === 'childList') for (const n of [...e.removedNodes, ...e.addedNodes]) {
          if (e.target.matches?.(line) || n.matches?.(line)) note(n.textContent);
          else note(n.querySelector?.(line)?.textContent);
        }
      }
      const current = document.querySelector('.find-bar ' + line)?.textContent;
      note(current);
      if (event === 'input') {
        const state = document.querySelector('.share')?.dataset.stored + '/' + current;
        if (changes.at(-1) !== state) changes.push(state);
      }
    });
    const begin = () => observer.observe(document.body, { subtree: true, childList: true, characterData: true, characterDataOldValue: true, attributeFilter: ['data-stored'] });
    document.addEventListener(event, begin, { capture: true, once: true });
    window.__findPick = { said, changes, stop() { document.removeEventListener(event, begin, true); observer.disconnect(); } };
  }, event);
  const stop = () => ev(() => { window.__findPick?.stop(); delete window.__findPick; });
  const pick = async (holdRead) => {
    const at = await tileOf(second.name), before = await read();
    precondition('oak on the first bot and a tile to pick', at && on(before, first) && before.value === 'oak' && before.count === '1 of 2', before);
    await watch();
    if (!holdRead) return click(...at);
    let resume;
    const prior = stub.holdHosts;
    stub.holdHosts = new Promise((ok) => { resume = ok; });
    try {
      await click(...at);
      if (holdRead === 'placeholder') {
        const held = await see('the picked heading over the empty placeholder', (s) =>
          s.header === second.name && s.selected === second.name && !s.bot && s.stored === 'waiting' && s.rows === 0 && s.value === 'oak' &&
          s.marked === 0 && s.count !== '1 of 2');
        check('the held pick clears the previous count without announcing a miss', held.count === '', held);
      }
      return stub.shown.length; // the session check runs only after the host read is released
    } finally { stub.holdHosts = prior; resume(); }
  };
  const backToFirst = async () => {
    const back = await tileOf(first.name);
    precondition('the first tile is available for the return', !!back);
    await click(...back);
    return see('both original rows and marks', (s) => on(s, first) && s.value === 'oak' &&
      /Is oak hard\?/.test(s.words) && /oak floor/.test(s.words) && s.count === '1 of 2');
  };
  try {
    stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: 'Is oak hard?' }, { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts.' }]);
    stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: 'Pine or birch?' }, { seq: 2, role: 'assistant', source_markdown: 'Birch, or oak if you can.' }]);
    const without = sessions.filter((s) => s.id !== second.session);
    try {
      stub.sessions = without;
      stub.failShow.set(second.session, 503);
      await find(first, 'walrus');
      await see('a real miss despite another bot failing its check', (s) => on(s, first) && s.stored === 'known' && /oak floor/.test(s.words) && s.count === 'No matches');
      await field();
      await page.send('Input.insertText', { text: 'oak' });
      await see('both hits before the pick', (s) => s.value === 'oak' && s.count === '1 of 2');
      const since = await pick('placeholder');
      const failed = await see('the selected bot and the result of its read', (s) => on(s, second) && s.value === 'oak' && !!s.count);
      const said = await ev(() => window.__findPick.said);
      precondition('the pick asked for the missing session', stub.shown.slice(since).includes(second.session));
      check('503 on the selected bot’s own read leaves it selected and says only Not loaded',
        failed.count === 'Not loaded' && failed.rows === 0 && failed.marked === 0 && said.includes('Not loaded') && !said.includes('No matches'), { failed, said });
    } finally { stub.sessions = sessions; stub.failShow.delete(second.session); await stop(); }

    // Return without reloading. A cached failed read must not turn the restored session into a new one.
    const onFirst = await backToFirst();

    // Control: typing more on the same bot still recounts (oak f: the floor only), then back to oak.
    await ev(() => {
      const f = document.querySelector('.find-field');
      f.focus();
      f.setSelectionRange(f.value.length, f.value.length);
    });
    await page.send('Input.insertText', { text: ' f' });
    const more = await see('1 of 1 for oak f', (s) => s.value === 'oak f' && s.count === '1 of 1');
    await field();
    await page.send('Input.insertText', { text: 'oak' });
    const again = await see('1 of 2 again', (s) => s.value === 'oak' && s.count === '1 of 2');
    check(`control: on ${first.name}'s page oak reads 1 of 2 with 2 marks, and typing more (oak f) recounts to 1 of 1`,
      onFirst.count === '1 of 2' && onFirst.marked === 2 && onFirst.inLog === 2 && more.value === 'oak f' && more.count === '1 of 1' && more.marked === 1 && again.count === '1 of 2',
      { onFirst, more, again });

    // Bea picked with the bar open: no key pressed after.
    stub.slow.add(second.session);
    await pick();
    const waiting = await see('the second transcript before its stream is released', (s) =>
      on(s, second) && s.rows === 0 && s.value === 'oak' && (s.stored === 'waiting' || s.count === 'No matches'));
    stub.slow.delete(second.session);
    const shown = await see(`${second.name}'s rows`, (s) => on(s, second) && /Birch, or oak/.test(s.words));
    const onSecond = await see('the first matching row marked', (s) => s.count === '1 of 1' && s.marked === 1 && s.inLog === 1, 2000);
    const said = await ev(() => window.__findPick.said);
    check('the polite region stays clear through the pick until the first hit',
      waiting.stored === 'waiting' && waiting.count === '' && said.includes('') && said.includes('1 of 1') && !said.includes('No matches'), { waiting, said });
    check(`with the find bar open, picking ${second.name} searches her conversation at once: within 2 s oak reads 1 of 1 with one mark, in her transcript`,
      on(onSecond, second) && shown.header === second.name && /Birch, or oak/.test(shown.words) && !/oak floor/.test(shown.words)
        && onSecond.bar && onSecond.value === 'oak' && onSecond.count === '1 of 1' && onSecond.marked === 1 && onSecond.inLog === 1,
      { shown, onSecond });

    await press('Escape', 'Escape', 27);
    await see('the bar closed', (s) => !s.bar && s.marked === 0);
    await stop();

    // A real empty stream settles with no further key or row. A reconnect leaves the miss in place.
    stub.rowsBy.set(second.session, []);
    stub.slow.add(second.session);
    await find(second, 'oak', () => watch('input'));
    const empty = await see('an empty, waiting transcript', (s) => s.stored === 'waiting' && s.rows === 0);
    const old = new Set(stub.streams);
    stub.slow.delete(second.session);
    const settled = await see('the empty stream settled', (s) => s.stored === 'known' && s.count === 'No matches');
    const fresh = () => stub.streams.filter((s) => s.sid === second.session && !old.has(s) && !s.destroyed);
    await until(() => fresh().length === 1, 15000, 'a single fresh stream for the selected conversation');
    const [initial] = fresh();
    for (const s of stub.streams) old.add(s);
    initial.destroy();
    await until(() => fresh().length === 1, 15000, 'the replacement stream');
    const [againOpen] = fresh();
    const row = (r) => againOpen.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`);
    row({ seq: 1, role: 'user', source_markdown: 'Any trees?' });
    const reconnected = await see('the first row on the replacement stream', (s) => s.words.includes('Any trees?'));
    const changes = await ev(() => window.__findPick.changes);
    const late = { seq: 2, role: 'assistant', source_markdown: 'A late oak.' };
    row(late);
    const hit = await see('a late hit in place of the miss', (s) => s.words.includes(late.source_markdown) && s.count === '1 of 1' && s.inLog === 1);
    check('only the settled stream gives a miss, kept through reconnect until a late hit',
      empty.count === '' && settled.rows === 0 && reconnected.rows === 1 && changes.at(-1) === 'known/No matches' &&
      !changes.includes('waiting/No matches') && changes.indexOf('known/No matches') === changes.length - 1 &&
      [settled, reconnected].every((s) => on(s, second) && s.value === 'oak' && s.count === 'No matches') &&
      on(hit, second) && hit.value === 'oak', { empty, settled, reconnected, changes, hit });
    await stop();

    stub.sessions = without;
    stub.prefs.set(key, { ...saved, session_id: null });
    const noConversation = async (what) => {
      const none = await see(what, (s) => on(s, second) && s.value === 'oak' && !!s.count);
      check(what, none.rows === 0 && none.stored === 'known' && none.count === 'No matches' && none.marked === 0, none);
    };
    try {
      await find(second, 'oak');
      await noConversation('the same bot with no saved conversation really has no matches');
      await backToFirst();
      await pick();
      await noConversation('returning with no conversation still gives No matches without another key');
      await stop();

      // Bea's page had no session. While we are at Ada, Bea gets her first conversation.
      await backToFirst();
      stub.sessions = sessions;
      stub.prefs.set(key, saved);
      stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: 'A new oak sapling.' }]);
      stub.slow.add(second.session);
      // Count only checks after the click. A cached page can already have replaced the placeholder.
      const since = await pick('refresh');
      const held = await see('the new conversation checked with its rows held back', (s) =>
        stub.shown.slice(since).includes(second.session) && on(s, second) && s.rows === 0 && s.value === 'oak' &&
        (s.stored === 'waiting' || s.count === 'No matches'));
      const opened = stub.opened.length;
      stub.slow.delete(second.session);
      const found = await see('the new row and its one mark without another key', (s) =>
        stub.opened.slice(opened).includes(second.session) && on(s, second) && s.rows === 1 && s.words.includes('A new oak sapling.') &&
        s.value === 'oak' && s.count === '1 of 1' && s.marked === 1 && s.inLog === 1);
      const reports = await ev(() => window.__findPick.said);
      check('returning to a conversation begun since the first visit gives no false miss before the hit',
        held.stored === 'waiting' && held.count === '' && held.marked === 0 &&
        reports.includes('') && !reports.includes('No matches') && reports.includes('1 of 1'), { held, reports, found });
    } catch (error) {
      check(`find-bot-switch with no conversation on first visit: ${error.message}`, false);
    }
  } finally {
    stub.slow.delete(second.session);
    stub.sessions = sessions;
    stub.prefs.set(key, saved);
    stub.rowsBy.set(first.session, keptA);
    stub.rowsBy.set(second.session, keptB);
    await stop();
    await ev(() => document.querySelector('.find-close')?.click());
  }
  // Start the focus and saved-place checks with both conversations restored.
  await findOnReturn({ check, precondition, ev, open, base, until, page, click, stub, first, second });
}
async function findOnReturn({ check, precondition, ev, open, base, until, page, click, stub, first, second }) {
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  // The bar, its count, and every mark: how many, and how many sit in the transcript on screen now.
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const log = document.querySelector('.transcript');
    const field = document.querySelector('.find-field');
    const marks = reg ? [...(reg.get('find') ?? [])].map((r) => r.startContainer) : [...document.querySelectorAll('.find-mark')];
    return {
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      words: log?.textContent ?? '',
      bar: !!document.querySelector('.find-bar'),
      value: field?.value ?? null, focused: !!field && field === document.activeElement,
      start: field?.selectionStart, end: field?.selectionEnd,
      current: reg ? reg.get('find-current')?.size ?? 0 : document.querySelectorAll('.find-current').length,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: marks.length,
      inLog: marks.filter((n) => n.isConnected && !!log?.contains(n)).length,
    };
  });
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const field = () => ev(() => document.querySelector('.find-field')?.select());

  try {
    stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: 'Is oak hard?' }, { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts.' }]);
    stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: 'Pine or birch?' }, { seq: 2, role: 'assistant', source_markdown: 'Birch, or oak if you can.' }]);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const s = await read(); return s.header === first.name && /oak floor/.test(s.words) && !!(await tileOf(second.name)); }, 15000, `${first.name}'s rows`);
    const start = await read();
    precondition(`${first.name}'s page shows her rows with oak twice, ${second.name}'s tile is there, and no find bar`,
      start.header === first.name && /Is oak hard\?/.test(start.words) && /oak floor/.test(start.words) && !start.bar && !!(await tileOf(second.name)), start);

    precondition('no Find marks and the transcript has focus before opening', !start.current && !start.marked &&
      await ev(() => { const log = document.querySelector('.transcript'); log.focus(); return document.activeElement === log; }), start);
    await press('f', 'KeyF', 70, modifiers);
    await until(() => ev(() => document.activeElement?.classList.contains('find-field')), 10000, 'the find field');
    // The bar selects its field a frame after it opens: typed before that, the words would be selected.
    await ev(() => new Promise((done) => requestAnimationFrame(() => done(true))));
    const blank = await read();
    precondition('Find is empty', blank.focused && blank.value === '' && blank.count === '' && blank.marked === 0 && !blank.current, blank);
    await page.send('Input.insertText', { text: 'oak' });
    await until(async () => (await read()).count === '1 of 2', 10000, '1 of 2');
    const onFirst = await read();

    // Control: typing more on the same bot still recounts (oak f: the floor only), then back to oak.
    precondition('two oak marks before extending the query', onFirst.focused && onFirst.start === 3 && onFirst.end === 3 &&
      onFirst.value === 'oak' && onFirst.count === '1 of 2' && onFirst.marked === 2 && onFirst.inLog === 2 && onFirst.current === 1, onFirst);
    await page.send('Input.insertText', { text: ' f' });
    await until(async () => (await read()).count === '1 of 1', 10000, '1 of 1 for oak f');
    const more = await read();
    await field();
    const selected = await read();
    precondition('one oak f mark before replacing it', more.value === 'oak f' && more.marked === 1 && selected.value === 'oak f' &&
      selected.count === '1 of 1' && selected.inLog === 1 && selected.marked === 1 && selected.current === 1 &&
      selected.focused && selected.start === 0 && selected.end === 5, selected);
    await page.send('Input.insertText', { text: 'oak' });
    await until(async () => (await read()).count === '1 of 2', 10000, '1 of 2 again');
    const again = await read();
    check(`control: on ${first.name}'s page oak reads 1 of 2 with 2 marks, and typing more (oak f) recounts to 1 of 1`,
      onFirst.count === '1 of 2' && onFirst.marked === 2 && onFirst.inLog === 2 && more.value === 'oak f' && more.count === '1 of 1' && more.marked === 1 && again.count === '1 of 2',
      { onFirst, more, again });

    // Bea picked with the bar open: no key pressed after.
    const at = await tileOf(second.name);
    precondition('two marks on the first bot before picking the second', at && again.header === first.name && again.value === 'oak' &&
      again.count === '1 of 2' && again.marked === 2 && again.inLog === 2 && again.current === 1 && !/Birch, or oak/.test(again.words), again);
    await click(...at);
    await until(async () => { const s = await read(); return s.header === second.name && /Birch, or oak/.test(s.words); }, 10000, `${second.name}'s rows`);
    const shown = await read();
    await until(async () => { const s = await read(); return s.count === '1 of 1' && s.marked === 1 && s.inLog === 1; }, 2000, `1 of 1 in ${second.name}'s transcript`);
    const onSecond = await read();
    check(`with the find bar open, picking ${second.name} searches her conversation at once: within 2 s oak reads 1 of 1 with one mark, in her transcript`,
      !!at && shown.header === second.name && /Birch, or oak/.test(shown.words) && !/oak floor/.test(shown.words)
        && onSecond.bar && onSecond.value === 'oak' && onSecond.count === '1 of 1' && onSecond.marked === 1 && onSecond.inLog === 1,
      { tile: !!at, shown, onSecond });

    precondition('the bar is open before Escape', onSecond.bar && onSecond.header === second.name && onSecond.value === 'oak' &&
      onSecond.count === '1 of 1' && onSecond.marked === 1 && onSecond.inLog === 1 && onSecond.current === 1, onSecond);
    await press('Escape', 'Escape', 27);
    await until(async () => { const s = await read(); return !s.bar && !s.marked && !s.current; }, 10000, 'the bar and marks gone');
  } finally {
    stub.rowsBy.set(first.session, keptA);
    stub.rowsBy.set(second.session, keptB);
    await ev(() => document.querySelector('.find-close')?.click());
  }
  await findDuringReturn({ check, precondition, ev, open, base, until, page, click, stub, first, second, press, modifiers, tileOf });
}

// Leave at 500. On the way back only 1–200 are available until the bar has finished moving.
async function findDuringReturn({ check, precondition, ev, open, base, until, page, click, stub, first, second, press, modifiers, tileOf }) {
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  const short = Array.from({ length: 800 }, (_, i) => ({
    seq: i + 1, role: 'assistant', source_markdown: `Reply ${i + 1}: ${({ 20: 'oak', 70: 'elm', 140: 'elm' })[i + 1] ?? 'pine'}.`,
  }));
  // Keep the only "o" in oak. Measure the far rows themselves so reading them won't lay out their children.
  const long = short.map((r) => r.seq < 8 || r.seq > 19 ? r : {
    ...r, source_markdown: Array.from({ length: 18 }, (_, i) => `Reply ${r.seq}, paragraph ${i + 1}: pine.`).join('\n\n'),
  });
  const heights = () => ev(() => Array.from({ length: 12 }, (_, i) => {
    const row = document.querySelector(`.transcript .turn.far[data-key="seq-${i + 8}"]`);
    return row?.querySelectorAll('.bubble-text p').length === 18 ? row.getBoundingClientRect().height : null;
  }));
  const read = () => ev(async (session) => {
    const { keptAt } = await import('/src/chat/scroll-kept.ts');
    const log = document.querySelector('.transcript'), field = document.querySelector('.find-field');
    const view = log.getBoundingClientRect(), row = log.querySelector('[data-key="seq-500"]');
    const oak = log.querySelector('[data-key="seq-20"]'), elm = log.querySelector('[data-key="seq-70"]');
    const reg = globalThis.CSS?.highlights;
    const marks = reg ? [...(reg.get('find') ?? [])] : [...document.querySelectorAll('.find-mark')];
    const active = reg ? [...(reg.get('find-current') ?? [])] : [...document.querySelectorAll('.find-current')];
    const key = (m) => {
      const node = m.startContainer?.parentElement ?? m;
      return log.contains(node) ? node.closest('[data-key]')?.dataset.key : null;
    };
    const rect = active[0]?.getBoundingClientRect(), saved = keptAt(session);
    const kept = saved && log.querySelector(`[data-key="${saved.key}"]`);
    return {
      bot: log.dataset.botId, rows: log.querySelectorAll('[data-key]').length,
      middle: log.querySelector('[data-key="seq-200"] .bubble-text')?.textContent,
      last: log.querySelector('[data-key="seq-800"] .bubble-text')?.textContent,
      top: row ? row.getBoundingClientRect().top - view.top : null, saved: saved?.key, offset: saved?.offset, through: saved?.last,
      gap: log.scrollHeight - log.clientHeight - log.scrollTop,
      oakTop: oak ? oak.getBoundingClientRect().top - view.top : null,
      keptTop: kept ? kept.getBoundingClientRect().top - view.top : null,
      above: !!oak && oak.textContent.includes('oak') && oak.getBoundingClientRect().bottom < view.top,
      elmAbove: !!elm && elm.textContent.includes('elm') && elm.getBoundingClientRect().bottom < view.top,
      bar: !!document.querySelector('.find-bar'), logFocused: document.activeElement === log,
      query: field?.value ?? null, focused: !!field && document.activeElement === field,
      start: field?.selectionStart, end: field?.selectionEnd,
      count: document.querySelector('.find-count')?.textContent, marks: marks.length,
      keys: marks.map(key).join(','), words: marks.map((m) => m.textContent ?? m.toString()).join(','),
      active: active.length, current: active.length === 1 ? key(active[0]) : null,
      visible: !!rect && rect.height > 0 && rect.width > 0 && rect.top >= view.top + 100 && rect.bottom <= view.bottom - 80,
    };
  }, first.session);
  const see = async (what, fits) => {
    let state;
    await until(async () => fits(state = await read()), 20000, what);
    return state;
  };
  // centerInTranscript makes at most twelve corrections. Start counting only after the hit or last row exists.
  const settle = () => ev(async () => {
    for (let i = 0; i < 14; i++) await new Promise(requestAnimationFrame);
    return true;
  });
  const pick = async (from, to, ready) => {
    const tile = await tileOf(to.name), before = await read();
    precondition(`ready to leave ${from.name} for ${to.name}`, tile && before.bot === from.id && ready(before), before);
    const old = new Set(stub.streams);
    await click(...tile);
    return old;
  };
  const full = (s) => s.bot === first.id && s.rows === 800 && s.top !== null && s.last === 'Reply 800: pine.';
  const saved = (s) => s.saved === 'seq-500' && s.through === 'seq-800' && Math.abs(s.offset + 4) <= 4;
  const at500 = (s) => full(s) && Math.abs(s.top + 4) <= 4 && saved(s) && Math.abs(s.top - s.offset) < 2;
  const elm = (s, n = 1) => s.query === 'elm' && s.count === `${n} of 2` && s.marks === 2 && s.current === `seq-${70 * n}`
    && s.keys === 'seq-70,seq-140' && s.words === 'elm,elm';
  const oak = (s, word = 'oak') => s.query === word && s.count === '1 of 1' && s.marks === 1 && s.current === 'seq-20'
    && s.keys === 'seq-20' && s.words === word && s.visible && s.focused;
  const clear = (s) => s.marks === 0 && !s.current && s.active === 0;
  const empty = (s) => !s.bar && s.query === null && clear(s);
  const blank = (s) => s.bar && s.focused && s.query === '' && s.count === '' && clear(s);
  const find = async (where, opened = where) => {
    await ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
    const before = await read();
    precondition('the transcript has focus, no field or marks before Find', where(before) && before.logFocused && empty(before), before);
    await press('f', 'KeyF', 70, modifiers);
    await see('Find focused', (s) => opened(s) && s.focused);
    await ev(() => new Promise((done) => requestAnimationFrame(() => done(true))));
  };
  try {
    stub.rowsBy.set(second.session, [{ seq: 1, role: 'assistant', source_markdown: 'One elm.' }]);
    for (const mode of ['closed', 'carried', 'typed', 'miss', 'cleared', 'wheel', 'reopen']) {
      const tall = mode === 'miss' || mode === 'cleared';
      const rows = tall ? long : short;
      stub.rowsBy.set(first.session, rows);
      const carried = mode === 'carried' || mode === 'typed';
      if (!carried) {
        await open(`${base}/?bot=${first.id}`);
        await see('the full history without Find', (s) => full(s) && empty(s) && !s.saved);
      }
      await settle();
      // A previous return may itself have left 500 saved. Clear it before making a new place.
      await ev(() => {
        const log = document.querySelector('.transcript');
        log.scrollTop = log.scrollHeight;
        log.dispatchEvent(new Event('scroll'));
      });
      await see('at the end without a saved row', (s) => full(s) && Math.abs(s.gap) < 2 && !s.saved && s.top < -100 &&
        (mode === 'typed' ? elm(s) : empty(s)));
      // The first move can replace estimated heights. Measure again once the row has laid out.
      await ev(async () => {
        const log = document.querySelector('.transcript'), row = log.querySelector('[data-key="seq-500"]');
        for (let i = 0; i < 3; i++) {
          log.scrollTop += row.getBoundingClientRect().top - log.getBoundingClientRect().top + 4;
          log.dispatchEvent(new Event('scroll'));
          await new Promise(requestAnimationFrame);
        }
      });
      const left = await see('row 500 kept by the page', at500);
      await pick(first, second, (s) => at500(s) && (mode === 'typed' ? elm(s) : empty(s)));
      const other = (s) => s.bot === second.id && s.rows === 1 && s.top === null && !s.middle && !s.last && saved(s);
      const oneElm = (s) => other(s) && s.query === 'elm' && s.count === '1 of 1' && s.marks === 1 &&
        s.current === 'seq-1' && s.keys === 'seq-1' && s.words === 'elm';
      await see('the other bot alone', other);
      if (mode === 'carried' || mode === 'reopen') {
        await find(other);
        await see('empty focused Find before typing elm', (s) => other(s) && blank(s));
        await page.send('Input.insertText', { text: 'elm' });
        if (mode === 'reopen') {
          await see('one elm before closing on the second bot', (s) => oneElm(s) && s.focused);
          await press('Escape', 'Escape', 27);
        }
      }
      const ready = (s) => carried ? oneElm(s) : other(s) && empty(s);
      await see('the other bot before returning', ready);
      stub.rowsBy.set(first.session, rows.slice(0, 200));
      const old = await pick(second, first, ready);
      const streams = () => stub.streams.filter((s) => s.sid === first.session && !old.has(s) && !s.destroyed);
      const partial = (s) => s.bot === first.id && s.rows === 200 && s.middle === 'Reply 200: pine.' && s.top === null && !s.last;
      await see('only the first 200 rows, with the saved row still pending', (s) =>
        partial(s) && saved(s) && streams().length === 1 && (carried ? elm(s) && !s.focused : empty(s)));
      const [stream] = streams();
      const same = () => !!stream && streams().length === 1 && streams()[0] === stream;
      const miss = (s) => s.focused && s.query === 'oz' && s.count === 'No matches' && clear(s);
      let wheeled;
      const aligned = (s) => s.keptTop !== null && Math.abs(s.keptTop - s.offset) < 2;
      const atWheel = (s) => wheeled && s.above && aligned(s) && s.saved === wheeled.saved &&
        Math.abs(s.offset - wheeled.offset) < 2 && Math.abs(s.oakTop - wheeled.oakTop) < 2;
      if (mode === 'typed') {
        await ev(() => {
          const field = document.querySelector('.find-field');
          field.focus();
          field.select();
        });
        const before = await read();
        precondition('two elm marks and oak above the view before typing', same() && partial(before) && elm(before) &&
          before.above && before.focused && before.start === 0 && before.end === 3 && saved(before), before);
        await page.send('Input.insertText', { text: 'oak' });
        await see('oak on row 20 in sight with Find focused', (s) => partial(s) && oak(s));
      } else if (tall || mode === 'wheel') {
        await find((s) => partial(s) && saved(s) && s.above && same());
        const estimated = tall && await heights();
        if (tall) precondition('twelve long replies above oak still include one-line estimates',
          estimated.length === 12 && estimated.every((h) => h > 0) && estimated.some((h) => h < 80), estimated);
        await see('blank field at the loaded end with oak offscreen and 500 pending', (s) =>
          partial(s) && saved(s) && s.above && Math.abs(s.gap) < 2 && blank(s) && same());
        await page.send('Input.insertText', { text: 'o' });
        await see('o moved to the first letter of oak', (s) => partial(s) && oak(s, 'o'));
        await settle();
        if (tall) {
          await until(async () => {
            const actual = await heights();
            return actual.length === 12 && actual.every((h) => h > 280) && actual.some((h, i) => h > estimated[i] + 200);
          }, 20000, 'rows 8–19 all tall and the estimated heights replaced after Find moved');
        }
        const prefix = await read();
        precondition('one visible o with the caret after it', same() && partial(prefix) && oak(prefix, 'o') &&
          prefix.start === 1 && prefix.end === 1 && prefix.gap > 100 && prefix.saved && prefix.saved !== 'seq-500', prefix);
        if (mode !== 'cleared') {
          await page.send('Input.insertText', { text: 'z' });
          const before = await see('oz has no marks and the original place has not returned', (s) =>
            partial(s) && miss(s) && s.gap > 100 && s.saved === prefix.saved && same());
          if (mode === 'wheel') {
            const point = await ev(() => {
              const log = document.querySelector('.transcript'), r = log.getBoundingClientRect();
              const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
              return log.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
            });
            const deltaY = Math.ceil(before.oakTop) + 160;
            precondition('wheel over the transcript with oak in view and space below', point && !before.above &&
              before.oakTop > 0 && before.gap > deltaY + 100, before);
            await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY });
            wheeled = await see('the wheel moved oak above the view and saved a different row', (s) =>
              same() && partial(s) && miss(s) && s.above && s.gap > 100 && Math.abs(before.oakTop - s.oakTop - deltaY) < 2 &&
              aligned(s) && s.saved !== before.saved && s.saved !== 'seq-500');
          }
          await press('Escape', 'Escape', 27);
          await see('Escape closed Find and returned focus to the transcript', (s) =>
            partial(s) && empty(s) && s.logFocused && same());
        } else {
          await press('Backspace', 'Backspace', 8);
          await see('no word, count or marks after Backspace', (s) => partial(s) && blank(s) && s.gap > 100);
        }
      }
      await settle();
      const held = await read();
      const readyForTail = {
        closed: empty(held) && saved(held),
        carried: elm(held) && !held.focused && saved(held),
        typed: oak(held),
        miss: empty(held) && held.logFocused,
        wheel: empty(held) && held.logFocused && atWheel(held),
        cleared: blank(held) && held.gap > 100,
        reopen: empty(held) && saved(held),
      };
      precondition(`${mode}: the same stream still lacks 500 and 800 before release`, same() && partial(held) && readyForTail[mode], held);
      // Score this separately so even a lost return is followed through to the actual row after replay.
      if (mode === 'miss') check('Escape on oz returns to the loaded end with row 500 pending again',
        Math.abs(held.gap) < 2 && saved(held) && held.offset === left.offset, { left, held });
      for (const r of rows.slice(200)) stream.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`);
      await see('all 800 rows after releasing the tail', full);
      await settle();
      let back = await read();
      precondition('all rows came on the same stream', same() && full(back), back);
      stub.rowsBy.set(first.session, rows);
      if (mode === 'cleared') {
        const point = await ev(() => {
          const r = document.querySelector('.find-close')?.getBoundingClientRect();
          return r && r.width && r.height ? [r.x + r.width / 2, r.y + r.height / 2] : null;
        });
        precondition('the empty field is still open with 500 below before Close find', point && blank(back) && back.top > 1000, back);
        await click(...point);
        await see('Close find returned focus to the transcript', (s) => full(s) && empty(s) && s.logFocused);
        await settle();
        back = await read();
      }
      if (mode === 'typed') {
        check('Find keeps the selected oak in sight and the field focused after row 500 returns', full(back) && oak(back), { held, back });
      } else if (mode === 'wheel') {
        check('control: after a wheel scroll, Escape and replay leave the reader where they scrolled',
          full(back) && empty(back) && back.logFocused && back.top > 1000 && atWheel(back), { wheeled, held, back });
      } else if (tall) {
        check(`Find ${mode}: closing without a hit returns to the saved row even across replay`,
          at500(back) && Math.abs(back.top - left.offset) < 2 && empty(back) && back.logFocused, { left, held, back });
      } else {
        check(`control: Find ${mode}, row 500 returns to its saved top`,
          at500(back) && (mode === 'carried' ? elm(back) && !back.focused && !back.visible : empty(back)), { held, back });
      }
      if (mode === 'reopen') {
        await find((s) => at500(s) && s.elmAbove, full);
        await see('the old query selected with fresh marks on this bot', (s) => full(s) && elm(s) && s.focused && s.start === 0 && s.end === 3);
        await settle();
        const reopened = await read();
        check('reopening Find brings the first elm into view before any Enter', full(reopened) && elm(reopened) &&
          reopened.visible && reopened.focused && reopened.start === 0 && reopened.end === 3, { back, reopened });
      }
      if (mode === 'carried') {
        await ev(() => document.querySelector('.find-field').focus());
        for (const next of [2, 1]) {
          const before = await read();
          precondition('the other elm is current before stepping', full(before) && before.focused && elm(before, 3 - next), before);
          await press('Enter', 'Enter', 13, next === 2 ? 0 : 8);
          const step = await see(`elm ${next} in sight`, (s) => full(s) && elm(s, next) && s.visible);
          check(`control: stepping to elm ${next} keeps focus in Find`, step.focused, step);
        }
      }
    }
  } finally {
    stub.rowsBy.set(first.session, keptA);
    stub.rowsBy.set(second.session, keptB);
    await open(`${base}/?bot=${first.id}`);
  }
}
