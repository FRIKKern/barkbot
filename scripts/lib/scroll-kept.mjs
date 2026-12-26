// Coming back to a bot opens its conversation where you left it scrolled (app/src/chat/scroll-kept.ts,
// Transcript.tsx's `place`): Ada's forty stored rows scrolled so the 10th sits at the top, Bea picked
// and Ada again, show the 10th at the same top within 4 px, with Jump to latest. Before this a pick
// remounted the transcript pinned to its end. Control: left at its end, Ada opens at its end.
// Read on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea).
//
// And what else scrolls: both bots have the same reply, two code blocks of the same words and a wide table, and a panel lower than
// what it holds. Ada's are scrolled and Bea is picked: hers stand at their start. The router gives a page it goes to the scroll places
// of the page it left, by the spot in the page, so without a name of their own (app/src/components/ownPlace.ts, Details.tsx) they
// stood where Ada's had. Bea is seen once before: only then are her words there as the router gives the places out.
// Control: the browser's Back gives Ada's their places again, each block its own. That holds for two messages with the same blocks too,
// each scrolled to a column of its own, and once more after the page has read its rows again.
//
// A draft of 30 lines waits in Ada's box while Bea is open, and opens at its end (Composer.tsx); control: Back gives the box its own place.
// And a pick held by Ada's first message, still on its way: Bea's panel stands at its top meanwhile and once it has gone (Details.tsx `between`),
// Ada's is where she had it when the pick is taken back, and Back gives it that place too (Shell.tsx `page`), also when Bea's was scrolled
// meanwhile and then was too short to be scrolled at all.
// Last, a reload. The router's script puts the panel back in the server's page, before the app has it: it stays there, over what a change of
// tab goes to (right under the tabs, the height of .who) and under it, and a pick held and taken back finds it there. Controls: Back to that
// deep a place, and to a panel that no longer holds so much, which then stands at its end.
export async function scrollKept({ check, precondition, ev, open, base, until, wait, click, stub, page, reload, first, second }) {
  const kept = stub.rowsBy.get(first.session);
  stub.rowsBy.set(first.session, Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.` })));
  const ROW = 'Stored row 10:';
  const read = () => ev((row) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = [...document.querySelectorAll('.transcript .bubble')].find((x) => x.textContent.includes(row));
    ok({
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      bubbles: document.querySelectorAll('.transcript .bubble').length,
      top: el && b ? b.getBoundingClientRect().top - el.getBoundingClientRect().top : null,
      gap: el ? el.scrollHeight - el.scrollTop - el.clientHeight : null,
      button: !!document.querySelector('button[aria-label="Jump to latest"]'),
    });
  }))), ROW);
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot, rows) => {
    const at = await tileOf(bot.name);
    if (at) await click(...at);
    await until(async () => { const s = await read(); return s.bot === bot.id && s.header === bot.name && s.bubbles >= rows; }, 10000, `${bot.name}'s page`).catch(() => {});
    await wait(800);
    return read();
  };
  const scroll = (to) => ev((to) => { const el = document.querySelector('.transcript'); el.scrollTop = to === 'end' ? el.scrollHeight : el.scrollTop + to; el.dispatchEvent(new Event('scroll')); }, to);

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await read()).bubbles >= 40 && !!(await tileOf(second.name)), 15000, `${first.name}'s forty rows`).catch(() => {});
  await wait(500);
  const start = await read();
  precondition(`${first.name}'s forty stored rows overflow the transcript, pinned to its end, with ${second.name}'s tile`, start.header === first.name && start.bubbles >= 40 && start.gap < 2 && start.top !== null && start.top < -400 && !!(await tileOf(second.name)), start);

  // The 10th row at the top, 12 px below the transcript's top edge.
  await scroll(start.top - 12);
  await wait(400);
  const left = await read();
  await pick(second, 2);
  const back = await pick(first, 40);
  check(`${first.name}'s forty rows scrolled to the 10th, ${second.name} picked and ${first.name} again: the 10th row is at the same top within 4 px, with Jump to latest`,
    left.top !== null && Math.abs(left.top - 12) < 2 && left.gap > 400 && back.header === first.name && back.top !== null && Math.abs(back.top - left.top) <= 4 && back.button, { left, back });

  // Control: left at its end, it opens at its end.
  await scroll('end');
  await wait(400);
  const end = await read();
  await pick(second, 2);
  const again = await pick(first, 40);
  check(`control: ${first.name} left at its end opens at its end after ${second.name}, with no Jump to latest`,
    end.gap < 2 && again.header === first.name && again.gap < 2 && !again.button, { end, again });

  // The panel, the code blocks and the table.
  const other = stub.prefs.get(`barkbot.bot.${second.id}`)?.session_id, keptOther = stub.rowsBy.get(other);
  const fence = `\`\`\`text\n${'made up words on one long line, '.repeat(12)}\n\`\`\``;
  const columns = Array.from({ length: 10 }, (_, i) => `Madeupcolumn${i}`);
  const table = [columns, columns.map(() => '---'), columns.map((_, i) => `cell${i}`)].map((r) => `| ${r.join(' | ')} |`).join('\n');
  const reply = [fence, 'The same once more:', fence, 'And a table:', table].join('\n\n');
  const same = () => [{ seq: 1, role: 'user', source_markdown: 'Show me the made-up lines.' }, { seq: 2, role: 'assistant', source_markdown: reply }];
  const places = () => ev(() => {
    const codes = [...document.querySelectorAll('.transcript .bubble-text pre')], wide = document.querySelector('.transcript .table-box'), panel = document.querySelector('.details-body');
    return {
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      at: { code: codes[0]?.scrollLeft ?? null, second: codes[1]?.scrollLeft ?? null, table: wide?.scrollLeft ?? null, panel: panel?.scrollTop ?? null },
      room: [...codes, wide].map((x) => (x ? x.scrollWidth - x.clientWidth : 0)).concat(panel ? panel.scrollHeight - panel.clientHeight : 0),
    };
  });
  const near = (a, b) => a !== null && Math.abs(a - b) <= 1;
  const scrolls = (p, bot) => p.header === bot.name && p.room.length === 4 && p.room.every((n) => n >= 120);
  // The message box: its lines, where it is scrolled, and how far that is from its end.
  const draft = () => ev(() => {
    const p = document.querySelector('main .prompt');
    return {
      bot: new URLSearchParams(location.search).get('bot'), lines: (p?.innerText ?? '').split('\n').filter((l) => l.trim()).length,
      at: p?.scrollTop ?? null, room: p ? p.scrollHeight - p.clientHeight : 0, toEnd: p ? p.scrollHeight - p.clientHeight - p.scrollTop : null,
    };
  });
  const paste = (text) => ev((text) => {
    const p = document.querySelector('main .prompt'), d = new DataTransfer();
    d.setData('text/plain', text);
    p.focus();
    p.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  }, text);
  const emptyBox = async () => {
    await ev(() => { const p = document.querySelector('main .prompt'); if (p) { p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); } });
    await wait(400);
  };
  const goBack = async () => {
    await ev(() => history.back());
    await until(async () => { const s = await read(); return s.bot === first.id && s.header === first.name; }, 10000, `Back to ${first.name}`).catch(() => {});
    await wait(800);
    return draft();
  };
  let sheet = null;
  const KEY = `barkbot.bot.${first.id}`, record = structuredClone(stub.prefs.get(KEY)), made0 = stub.made.length, sent0 = stub.sent.length, to0 = stub.to.length;
  try {
    stub.rowsBy.set(first.session, same());
    stub.rowsBy.set(other, same());
    await open(`${base}/?bot=${first.id}`);
    // A low panel, as in a low window. The style stays through a pick.
    await ev(() => document.head.append(Object.assign(document.createElement('style'), { textContent: '.details-body { flex: none !important; height: 200px !important; }' })));
    await until(async () => scrolls(await places(), first), 15000, `${first.name}'s reply`).catch(() => {});
    await pick(second, 2);
    const seen = await places();
    await pick(first, 2);
    const before = await places();
    precondition(`${first.name}'s and ${second.name}'s two code blocks, table and panel all have 120 px to scroll`, !!other && scrolls(seen, second) && scrolls(before, first), { other, seen, before });

    await ev(() => {
      document.querySelectorAll('.transcript .bubble-text pre')[1].scrollLeft = 110;
      document.querySelector('.transcript .table-box').scrollLeft = 90;
      document.querySelector('.details-body').scrollTop = 70;
    });
    await wait(400);
    const set = await places();
    precondition(`${first.name}'s second code block, table and panel are scrolled`, near(set.at.second, 110) && near(set.at.table, 90) && near(set.at.panel, 70) && near(set.at.code, 0), set);

    await pick(second, 2);
    const picked = await places();
    check(`${first.name}'s panel scrolled and ${second.name} picked: her panel stands at its top`, scrolls(picked, second) && near(picked.at.panel, 0), { set, picked });
    check(`${first.name}'s code block and table scrolled aside and ${second.name} picked: hers stand at their start`, scrolls(picked, second) && near(picked.at.code, 0) && near(picked.at.second, 0) && near(picked.at.table, 0), { set, picked });

    await ev(() => history.back());
    await until(async () => (await places()).header === first.name, 10000, `Back to ${first.name}`).catch(() => {});
    await wait(800);
    const again2 = await places();
    check(`control: Back gives ${first.name}'s panel, second code block and table their places again, and her first block, of the same words, stands at its start`,
      scrolls(again2, first) && near(again2.at.panel, 70) && near(again2.at.second, 110) && near(again2.at.table, 90) && near(again2.at.code, 0), { set, again2 });

    // The same reply twice in her conversation: six things to scroll, in twos of the same words.
    stub.rowsBy.set(first.session, [...same(), { seq: 3, role: 'user', source_markdown: 'And once more, please.' }, { seq: 4, role: 'assistant', source_markdown: reply }]);
    await open(`${base}/?bot=${first.id}`);
    const aside = () => ev(() => { const all = [...document.querySelectorAll('.transcript .bubble-text :is(pre, .table-box)')]; return { header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null, at: all.map((x) => x.scrollLeft), room: all.map((x) => x.scrollWidth - x.clientWidth), names: all.map((x) => x.dataset.scrollRestorationId ?? null) }; });
    await until(async () => (await aside()).room.length === 6, 15000, 'the reply twice').catch(() => {});
    await wait(500);
    const COLUMNS = [0, 110, 90, 60, 30, 45];
    await ev((to) => [...document.querySelectorAll('.transcript .bubble-text :is(pre, .table-box)')].forEach((x, i) => { x.scrollLeft = to[i]; }), COLUMNS);
    await wait(400);
    const six = await aside(), stand = (s) => s.header === first.name && s.at.length === 6 && s.at.every((n, i) => near(n, COLUMNS[i]));
    precondition(`${first.name}'s two equal replies: four code blocks and two tables have 120 px to scroll, each in a column of its own`, stand(six) && six.room.every((n) => n >= 120), six);
    const home6 = [];
    for (let i = 0; i < 2; i++) {
      await pick(second, 2);
      await ev(() => history.back());
      await until(async () => (await aside()).header === first.name, 10000, `Back to ${first.name}`).catch(() => {});
      await wait(800); // her rows have been read again
      home6.push(await aside());
    }
    check(`two messages of ${first.name}'s with the same code blocks and table, scrolled aside: Back gives each its own column again`, stand(home6[0]), { six, home: home6[0] });
    check('and Back once more, after her rows were read again', stand(home6[1]), { six, home: home6[1] });
    check('each has a name of its own for the router, the same before and after', new Set(six.names).size === 6 && !six.names.includes(null) && home6.every((s) => s.names.join() === six.names.join()), { six: six.names, home: home6.map((s) => s.names) });

    // A long draft waits in Ada's box while Bea is open.
    await emptyBox();
    await paste(Array.from({ length: 30 }, (_, i) => `line ${i + 1} of a made-up draft`).join('\n'));
    await wait(600); // the box is 300 ms on its way (boxMoves.ts)
    const wrote = await draft();
    precondition(`${first.name}'s box holds 30 lines and has 100 px or more to scroll`, wrote.bot === first.id && wrote.lines === 30 && wrote.room >= 100, wrote);
    const hers = (await pick(second, 2), await draft());
    const waited = (await pick(first, 2), await draft());
    check(`30 lines written to ${first.name}, ${second.name} picked and ${first.name} again: the box opens at the end of the draft, the last line in sight`,
      hers.bot === second.id && hers.lines === 0 && waited.bot === first.id && waited.lines === 30 && waited.room >= 100 && waited.toEnd <= 4, { wrote, hers, waited });

    await ev(() => { document.querySelector('main .prompt').scrollTop = 40; });
    await wait(400);
    const up = await draft();
    await pick(second, 2);
    const backUp = await goBack();
    check(`control: ${first.name}'s draft scrolled to 40, ${second.name} picked and the browser's Back: the box stands at 40 again`,
      near(up.at, 40) && backUp.bot === first.id && backUp.lines === 30 && near(backUp.at, 40), { up, backUp });
    await emptyBox();

    // A pick held by a first message whose conversation is still being made (routes/index.tsx `parked`): the panel is Bea's before the
    // router leaves Ada's page. Something tall stands in the panel, as Ada has no reply here to fill it.
    stub.prefs.set(KEY, { ...record, session_id: null });
    await open(`${base}/?bot=${first.id}`);
    await ev(() => document.head.append(Object.assign(document.createElement('style'), { textContent: '.details-body { flex: none !important; height: 200px !important; } .details-body::after { content: ""; display: block; flex: none; height: 600px; }' })));
    await until(async () => (await places()).header === first.name && !!(await tileOf(second.name)), 15000, `${first.name}'s page`).catch(() => {});
    await wait(500);
    await pick(second, 2);
    await pick(first, 0);
    await ev(() => { document.querySelector('.details-body').scrollTop = 70; });
    await paste('hello');
    await wait(400);
    const low = { ...(await places()), bot: (await read()).bot };
    const made = stub.made.length;
    stub.createDelay = 3500; // time for a pick, one taken back and one more, and less than the page holds one (PICK_HOLD_MS)
    await ev(() => document.querySelector('main .composer button[aria-label="Send message"]')?.click());
    await until(async () => stub.made.length > made, 5000, 'the conversation being made').catch(() => {});
    const now = async () => {
      await wait(100); // a scroll is told in the next frame
      return { ...(await places()), bot: (await read()).bot };
    };
    const press = async (bot, what) => {
      const tile = await tileOf(bot.name);
      if (tile) await click(...tile);
      await until(async () => (await places()).header === bot.name, 3000, what).catch(() => {});
      return now();
    };
    const held = await press(second, 'the held pick');
    const taken = await press(first, 'the pick taken back');
    const held2 = await press(second, 'the held pick once more');
    // Bea's panel scrolled by hand while the pick waits, and then with nothing in it to scroll, until the page has gone.
    await ev(() => { document.querySelector('.details-body').scrollTop = 40; });
    const moved = await now();
    await ev(() => document.head.append(Object.assign(document.createElement('style'), { id: 'short-panel', textContent: '.details-body > *, .details-body::after { display: none !important; }' })));
    const short = await now();
    stub.createDelay = 0;
    const waits = (p) => p.header === second.name && p.bot === first.id;
    precondition(`${first.name}'s panel is at 70 and the pick of ${second.name} is held, twice: her name is over the conversation, the address is still ${first.name}'s, and her panel has 120 px to scroll, is scrolled to 40, and then has none`,
      low.bot === first.id && near(low.at.panel, 70) && stub.made.length === made + 1 && [held, held2, moved].every((p) => waits(p) && p.room.at(-1) >= 120) && near(moved.at.panel, 40) && waits(short) && short.room.at(-1) === 0, { low, held, held2, moved, short });
    check(`${first.name}'s panel scrolled and a pick of ${second.name} held: her panel stands at its top while the pick is on its way`, near(held.at.panel, 0) && near(held2.at.panel, 0), { low, held, held2 });
    check(`control: that pick taken back: ${first.name}'s panel is where it was`, taken.header === first.name && taken.bot === first.id && near(taken.at.panel, 70), { low, held, taken });
    await until(async () => (await read()).bot === second.id, 15000, 'the pick to go').catch(() => {});
    await ev(() => document.getElementById('short-panel')?.remove());
    await wait(800);
    const landed = { ...(await places()), bot: (await read()).bot };
    check(`${first.name}'s panel scrolled and a held pick of ${second.name} gone through: her panel stands at its top`, landed.bot === second.id && landed.header === second.name && landed.room[3] >= 120 && near(landed.at.panel, 0), { held, landed });
    await goBack();
    const home = { ...(await places()), bot: (await read()).bot };
    check(`Back after that held pick gives ${first.name}'s panel its place again`, home.bot === first.id && home.header === first.name && near(home.at.panel, 70), { low, moved, short, home });

    // A reload. The low panel has to be so in the server's page too, before anything of the app runs: a sheet the document has from its start.
    await page.send('Page.enable');
    ({ identifier: sheet } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (window.top === window) { const s = new CSSStyleSheet(); s.replaceSync('.details-body { flex: none !important; height: 200px !important; } .details-body::after { content: ""; display: block; flex: none; height: 600px; }'); document.adoptedStyleSheets = [s]; }` }));
    const adas = async (id) => { await until(async () => { const p = await places(); return p.header === first.name && p.room.at(-1) >= 300 && !!(await tileOf(second.name)); }, 15000, id).catch(() => {}); await wait(500); };
    const under = () => ev(() => document.querySelector('.details-body .who')?.offsetHeight ?? null); // where a tab opens at most: right under the tabs' own place
    for (const [side, by] of [['under', 40], ['over', -40]]) {
      stub.createDelay = 0;
      stub.prefs.set(KEY, { ...record, session_id: null });
      await open(`${base}/?bot=${first.id}`);
      await adas(`${first.name}'s page`);
      const border = await under(), to = border + by;
      await ev((to) => { document.querySelector('.details-body').scrollTop = to; }, to);
      await wait(400);
      const put = await now();
      await reload();
      await adas('the reload');
      const loaded = await now();
      precondition(`${first.name}'s panel is scrolled 40 ${side} where a tab opens, and the page loaded again`, border > 60 && near(put.at.panel, to) && put.bot === first.id && loaded.header === first.name && loaded.room.at(-1) >= 300, { border, put, loaded });
      check(`a reload with ${first.name}'s panel 40 ${side} where a tab opens: it stands where it was left`, near(loaded.at.panel, to), { border, put, loaded });
      await paste('hello');
      await wait(400);
      const made1 = stub.made.length, gone = stub.sent.length;
      stub.createDelay = 3500;
      await ev(() => document.querySelector('main .composer button[aria-label="Send message"]')?.click());
      await until(async () => stub.made.length > made1, 5000, 'the conversation being made').catch(() => {});
      const waits1 = await press(second, 'the held pick after a reload'), taken1 = await press(first, 'that pick taken back');
      precondition(`the pick of ${second.name} is held after the reload, her panel at its top`, waits(waits1) && near(waits1.at.panel, 0), { waits1 });
      check(`and a pick of ${second.name} held then and taken back: ${first.name}'s panel is there still`, taken1.header === first.name && taken1.bot === first.id && near(taken1.at.panel, to), { border, to, waits1, taken1 });
      stub.createDelay = 0;
      await until(async () => stub.sent.length > gone, 10000, 'the message to go').catch(() => {});
      await wait(300);
    }
    stub.prefs.set(KEY, record);
    await open(`${base}/?bot=${first.id}`);
    await adas(`${first.name}'s page`);
    const low2 = (await under()) + 40;
    await ev((to) => { document.querySelector('.details-body').scrollTop = to; }, low2);
    await wait(400);
    const put2 = await places();
    await pick(second, 2);
    await goBack();
    const deep = await places();
    check(`control: Back to ${first.name}'s panel left 40 under where a tab opens: it stands there`, near(put2.at.panel, low2) && deep.header === first.name && near(deep.at.panel, low2), { low2, put2, deep });
    await pick(second, 2);
    await ev(() => document.head.append(Object.assign(document.createElement('style'), { id: 'short-panel', textContent: '.details-body > :not(.who) { display: none !important; } .details-body::after { height: 140px !important; }' })));
    await goBack();
    const less = await places();
    check(`control: Back to it when it holds less than that: it stands at its end`, less.header === first.name && less.room.at(-1) > 0 && less.room.at(-1) < low2 - 20 && near(less.at.panel, less.room.at(-1)), { low2, less });
  } finally {
    stub.createDelay = 0;
    if (sheet) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sheet }).catch(() => {});
    await ev(() => document.getElementById('short-panel')?.remove()).catch(() => {});
    await emptyBox().catch(() => {});
    if (record) stub.prefs.set(KEY, record);
    stub.sessions = stub.sessions.filter((s) => !stub.made.slice(made0).includes(s.id));
    stub.sent.splice(sent0);
    stub.to.splice(to0);
    stub.rowsBy.set(first.session, kept);
    if (other) stub.rowsBy.set(other, keptOther);
  }
}
