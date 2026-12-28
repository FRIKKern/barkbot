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
}
