// the two waiting names must be readable through North and South.
// While you were away (components/Away.tsx) forgets a bot once it is opened any way, not only by a
// press on its own row, and stops saying waiting once that bot is no longer blocked. Before, opening
// a bot from the rail only hid its entry while it was open; moving on brought it back as replied, and
// a waiting line stayed after the fleet said idle. `first` is open; document.hasFocus is stubbed and
// Date.now skewed as in away-card.mjs. Control: a bot not opened stays on the card while another is.
// With both waiting, one leaves and asks again. The visible list and the polite status must both come back.
export async function awayCardStale({ check, precondition, ev, open, base, until, wait, live, flip, say, page, stub, main, first, second }) {
  const sid = stub.prefs.get(`barkbot.bot.${first.id}`)?.session_id;
  const before = new Map([sid, second.session].map((id) => [id, stub.stateBy.get(id)]));
  const tile = async (name, suffix = '') => (await live()).tiles.includes(name + suffix);
  const card = () => ev(() => {
    const c = document.querySelector('.away');
    return c && { rows: [...c.querySelectorAll('.away-bot')].map((b) => b.textContent) };
  });
  const status = () => ev(() => ({
    text: document.querySelector('.away-said')?.textContent, changes: window.__away.changes,
    line: document.querySelector('.away-line')?.textContent,
    rows: [...document.querySelectorAll('.away-bot')].map((b) => b.querySelector('.away-name').textContent + ' ' + b.querySelector('.away-did').textContent),
  }));
  const setup = () => ev(() => {
    const focus = Object.getOwnPropertyDescriptor(document, 'hasFocus'), now = Date.now;
    const a = window.__away = { focused: true, skew: 0, changes: 0 };
    const observer = new MutationObserver((records) => { a.changes += records.length; });
    a.restore = () => {
      observer.disconnect();
      Date.now = now;
      if (focus) Object.defineProperty(document, 'hasFocus', focus); else delete document.hasFocus;
      delete window.__away;
      window.dispatchEvent(new Event(document.hasFocus() ? 'focus' : 'blur'));
    };
    observer.observe(document.querySelector('.away-said[role=status][aria-live=polite]'), { childList: true, characterData: true, subtree: true });
    document.hasFocus = () => a.focused;
    Date.now = () => now() + a.skew;
    window.dispatchEvent(new Event('focus'));
  });
  const leave = () => ev(() => { window.__away.focused = false; window.dispatchEvent(new Event('blur')); });
  const back = () => ev(() => { window.__away.skew += 130000; window.__away.focused = true; window.dispatchEvent(new Event('focus')); });
  const pick = async (from, n) => {
    const start = await live();
    precondition(`on ${from} with ${n} in the rail`, start.header === from && start.tiles.some((s) => s.split(', ')[0] === n), start.tiles);
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n).click(), n);
    await until(async () => (await live()).header === n && await ev((name) => document.title === name + ' · BarkBot', n), 10000, `${n}'s page`);
    return { header: (await live()).header, card: await card() };
  };
  const lists = (c, word) => !!c && c.rows.length === 1 && c.rows[0].includes(second.name) && c.rows[0].includes(word);
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && await tile(second.name) && stub.fleets.length > 0, 15000, `${first.name}'s page`);
    precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && stub.rowsBy.has(second.session), { header: (await live()).header });
    await setup();
    precondition('both sessions start idle with an empty status', sid && sid !== second.session && stub.rowsBy.has(sid) &&
      [...before.values()].every((state) => (state ?? stub.fleet) === 'idle') && !(await card()) && (await status()).text === '', await status());

    // Away two minutes while the second bot ends a turn: the card names it as replied.
    await leave();
    flip(second.session, 'working');
    await until(() => tile(second.name, ', Working'), 5000, `${second.name}'s Working`);
    flip(second.session, 'idle');
    await until(() => tile(second.name, ', Unread activity'), 5000, `${second.name}'s turn to end`);
    await back();
    const reply = `While you were away: ${second.name} replied`;
    await until(async () => (await status()).text === reply && await tile(second.name), 5000, 'the away card and its announcement');
    const shown = await card();
    precondition(`away 2 min while ${second.name} ends a turn, the card names ${second.name} as replied`, lists(shown, 'replied'), shown);

    // Control: opening another bot from the rail leaves the second bot on the card.
    const other = await pick(first.name, main.name);
    check(`control: opening ${main.name} from the rail keeps ${second.name} on the While you were away card`, other.header === main.name && lists(other.card, 'replied'), other);

    // A later turn while focused changes the preview on that same row.
    const rows = stub.rowsBy.get(second.session), line = 'The pears are ready.';
    await until(async () => !!(await status()).line && await tile(second.name), 8000, 'the original preview');
    const old = await status();
    precondition('one reply with a different preview', old.text === reply && old.changes === 1 && old.line !== line && Number.isFinite(rows.at(-1)?.seq), old);
    const refresh = async (preview) => {
      flip(second.session, 'working');
      await until(() => tile(second.name, ', Working'), 5000, 'another turn while focused');
      flip(second.session, 'idle');
      await until(async () => (await status()).line === preview && await tile(second.name), 8000, 'the refreshed preview in the card');
    };
    try {
      stub.rowsBy.set(second.session, [...rows, { seq: rows.at(-1).seq + 1, role: 'assistant', source_markdown: line }]);
      await refresh(line);
    } finally {
      stub.rowsBy.set(second.session, rows);
    }
    await refresh(old.line);
    const refreshed = await status();
    check('a new preview leaves the announcement alone', refreshed.text === reply && refreshed.changes === old.changes, refreshed);

    // Open the second bot from the rail, then move on: it does not come back.
    const seenIt = await pick(main.name, second.name);
    await until(async () => !(await card()) && (await status()).text === '', 5000, 'the reply cleared');
    const after = await pick(second.name, first.name);
    check(`${second.name} opened from the rail, then ${first.name}: the card no longer lists ${second.name}`, seenIt.header === second.name && after.header === first.name && after.card === null, { seenIt, after });

    // Away while the second bot stops to ask: waiting; then the fleet says idle, and the line goes.
    await leave();
    flip(second.session, 'blocked');
    await until(async () => await tile(second.name, ', Waiting for you') && await ev(() => document.title.startsWith('(1) ')), 5000, `${second.name}'s Waiting for you`);
    await back();
    const waiting = (name) => `${name} is waiting for you`;
    await until(async () => (await status()).text === `While you were away: ${waiting(second.name)}`, 5000, 'one waiting bot announced');
    const asking = await card();
    precondition(`away 2 min while ${second.name} stops to ask, the card says ${second.name} is waiting for you`, lists(asking, 'is waiting for you'), asking);
    flip(second.session, 'idle');
    await until(async () => await tile(second.name) && !(await card()) && (await status()).text === '', 5000, 'the last row and status cleared');
    const idle = await card();
    check(`${second.name} flipped from blocked to idle: the card no longer says ${second.name} is waiting for you`, !idle?.rows.some((r) => r.includes('is waiting for you')), idle);

    await pick(first.name, main.name);
    const empty = await status();
    precondition('neither bot waiting or listed', await tile(first.name) && await tile(second.name) && !empty.rows.length && empty.text === '', empty);
    const pair = [waiting(first.name), waiting(second.name)].join(', '), words = 'While you were away: ' + pair;
    const bothWaiting = async () => await tile(first.name, ', Waiting for you') && await tile(second.name, ', Waiting for you') &&
      await ev(() => document.title.startsWith('(2) '));
    await leave();
    flip(sid, 'blocked');
    flip(second.session, 'blocked');
    await until(bothWaiting, 5000, 'both questions before the first return');
    const pending = await status();
    precondition('no rows or announcement before focus returns', !pending.rows.length && pending.text === '' && pending.changes === empty.changes, pending);
    await back();
    await until(async () => (await status()).text === words, 5000, 'the two waiting bots announced');
    const both = await status();
    check('one announcement for the two new rows', both.rows.join(', ') === pair && both.changes === empty.changes + 1, both);

    // Measure both real waiting buttons with the same long prefix. Restore their text before the next flip.
    const ends = await ev(() => {
      const names = [...document.querySelectorAll('.away-bot .away-name')];
      const original = names.map((el) => el.firstChild.data);
      try {
        names.forEach((el, i) => { el.firstChild.data = 'QuarterlyWarehouseInventoryReview' + (i ? 'South' : 'North'); });
        return names.map((el) => {
          const tail = document.createRange(), text = el.firstChild;
          tail.setStart(text, text.length - 5);
          tail.setEnd(text, text.length);
          const box = el.getBoundingClientRect(), rects = [...tail.getClientRects()];
          return { end: tail.toString(), visible: rects.length > 0 && rects.every((r) =>
            r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1 &&
            el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) };
        });
      } finally {
        names.forEach((el, i) => { el.firstChild.data = original[i]; });
      }
    });
    check('both waiting bots can be told apart by the end of their names before a press',
      ends.length === 2 && ends.every((e) => e.visible), ends);

    flip(sid, 'idle');
    const alone = (s) => s.rows.length === 1 && s.rows[0] === waiting(second.name);
    await until(async () => await tile(first.name) && alone(await status()) && await ev(() => document.title.startsWith('(1) ')), 5000, 'only the second bot still waiting');
    await leave();
    flip(sid, 'blocked');
    await until(bothWaiting, 5000, 'a fresh question while away again');
    const left = await status();
    check('removing one row clears the old announcement while the other row stays', alone(left) && left.text === '' && left.changes === both.changes + 1, left);
    await back();
    await until(async () => (await status()).rows.join(', ') === pair && (await status()).text === words, 5000, 'the same rows and words again');
    const again = await status();
    check('the returning bot triggers one fresh announcement', alone(left) && again.rows.join(', ') === pair && again.changes === left.changes + 1 && again.text === words, again);

    flip(sid, 'idle');
    flip(second.session, 'idle');
    await until(async () => await tile(first.name) && await tile(second.name) && !(await card()) && (await status()).text === '', 5000, 'both idle and the status empty');
    await pick(main.name, first.name);
    const done = await status();
    check('only one clear after the last announcement', !done.rows.length && done.text === '' && done.changes === again.changes + 1, done);

    // Start each opening at the end of a short, already read conversation. A fresh page
    // also drops the in-memory scroll saved when leaving the previous long answer.
    const original = stub.rowsBy.get(sid), otherRows = stub.rowsBy.get(second.session);
    const bots = stub.prefs.get('barkbot.bots'), sessions = stub.sessions;
    const cy = 'c3d4e5f6-a7b8-49c0-8d1e-2f3a4b5c6d7e', third = '00000000-0000-4000-8000-0000000000c3';
    const question = { seq: 1, role: 'user', source_markdown: 'Count the apples.' };
    const answer = Array.from({ length: 60 }, (_, i) => 'Apple line ' + (i + 1)).join('\n\n');
    const pears = [...otherRows, { seq: otherRows.at(-1).seq + 1, role: 'assistant', source_markdown: 'Pears counted.' }];
    const measure = () => ev(() => {
      const box = document.querySelector('.transcript'), mark = box.querySelector('.new-line');
      const card = document.querySelector('.away'), bot = card?.querySelector('.away-bot');
      const hit = (el, r = el.getBoundingClientRect()) => el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      const words = box.querySelector('.bubble-assistant .bubble-text');
      const range = document.createRange();
      const text = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
      range.selectNodeContents(text.nextNode());
      const first = range.getClientRects()[0];
      while (text.nextNode()) range.selectNodeContents(text.currentNode);
      const reading = words.querySelectorAll('p')[19];
      return {
        reading: reading.getBoundingClientRect().top, visible: reading.textContent === 'Apple line 20' && hit(reading),
        jump: !!document.querySelector('.jump-latest'), dot: !!document.querySelector('.jump-latest .jump-dot'),
        card: card?.getBoundingClientRect().bottom ?? null,
        other: bot && !bot.disabled && hit(bot) && bot.querySelector('.away-name').textContent,
        count: document.querySelectorAll('.away-bot').length,
        top: mark?.getBoundingClientRect().top, newHit: !!mark && hit(mark.querySelector('span')),
        first: first.top, firstHit: hit(words, first), last: range.getBoundingClientRect().bottom,
        boxTop: box.getBoundingClientRect().top, bottom: box.getBoundingClientRect().bottom,
        padding: parseFloat(getComputedStyle(box).paddingTop),
      };
    });
    // Compare the same visible words, even when the amount scrolled can change.
    const read = async () => {
      await ev(() => {
        const box = document.querySelector('.transcript');
        box.scrollTop += box.querySelectorAll('.bubble-assistant .bubble-text p')[19].getBoundingClientRect().top - 380;
      });
      await until(() => ev(() => !!document.querySelector('.jump-latest')), 5000, 'above the end');
      await wait(300);
      const r = await measure();
      precondition('reading Apple line 20 above the end', r.visible && r.jump && Math.abs(r.reading - 380) < 1, r);
      return r;
    };
    const still = (a, b) => b.visible && b.jump && Math.abs(b.reading - a.reading) < 1;
    try {
      await ev(() => window.__away.restore());
      for (const [count, height] of [[2, 440], [2, 720], [1, 720], [3, 720]]) {
        await page.send('Emulation.setDeviceMetricsOverride', { width: 960, height, deviceScaleFactor: 0, mobile: false });
        const twoReplies = count >= 2, asking = count === 3;
        if (asking) {
          stub.sessions = [...sessions, { ...sessions.find((s) => s.id === sid), id: third }];
          stub.prefs.set('barkbot.bots', { ids: [...bots.ids, cy] });
          stub.prefs.set(`barkbot.bot.${cy}`, { ...stub.prefs.get(`barkbot.bot.${first.id}`), name: 'Cy', session_id: third });
          stub.rowsBy.set(third, [question]);
        }
        stub.rowsBy.set(sid, [question]);
        stub.rowsBy.set(second.session, otherRows);
        await open(`${base}/?bot=${first.id}`);
        await until(async () => (await live()).header === first.name && await tile(second.name) &&
          await ev((id) => localStorage.getItem('barkbot.seen.' + id) === '1', sid), 15000, 'the question read');
        await setup();
        await pick(first.name, main.name);
        await ev(() => { if (!document.querySelector('.app[data-panel=open]')) document.querySelector('.bot-pill').click(); });
        await until(() => ev(() => !!document.querySelector('.app[data-panel=open]')), 5000, 'the details panel open');
        await leave();
        flip(sid, 'working');
        if (twoReplies) flip(second.session, 'working');
        if (asking) flip(third, 'blocked');
        await until(async () => await tile(first.name, ', Working') && (!twoReplies || await tile(second.name, ', Working')), 5000, 'working while away');
        stub.rowsBy.set(sid, [question, { seq: 2, role: 'assistant', source_markdown: answer }]);
        if (twoReplies) stub.rowsBy.set(second.session, pears);
        flip(sid, 'idle');
        if (twoReplies) flip(second.session, 'idle');
        await until(async () => await tile(first.name, ', Unread activity') && (!twoReplies || await tile(second.name, ', Unread activity')), 5000, 'replies before return');
        if (asking) await until(() => tile('Cy', ', Waiting for you'), 5000, 'Cy waiting before return');
        await back();
        const expected = [first.name + ' replied', ...(twoReplies ? [second.name + ' replied'] : []), ...(asking ? [waiting('Cy')] : [])].join(', ');
        await until(async () => (await status()).rows.join(', ') === expected, 8000, expected);
        const scene = await ev(() => [innerWidth, innerHeight, document.querySelector('.app').dataset.panel]);
        precondition(`960 x ${height} with details open`, scene.join() === `960,${height},open`, scene);
        await ev(() => document.querySelector('.away-bot').click());
        await until(async () => (await live()).header === first.name &&
          await ev(() => document.querySelector('.transcript .bubble-assistant .bubble-text')?.textContent.includes('Apple line 60')), 15000, 'the long answer');
        await wait(350); // let the bubble finish entering
        const shown = await measure();
        check('the last line is still below the transcript window', shown.last > shown.bottom, shown);
        if (height === 440) {
          // Wait for the card to stand below Find before asking for a line far down the answer.
          const modifiers = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform) ? 4 : 2);
          for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
          await until(() => ev(() => document.activeElement?.matches('.find-field') &&
            document.querySelector('.away')?.getBoundingClientRect().top > document.querySelector('.find-bar').getBoundingClientRect().bottom), 5000, 'card below Find');
          await page.send('Input.insertText', { text: 'Apple line 30' });
          await until(() => ev(() => document.querySelector('.find-count')?.textContent === '1 of 1'), 5000, 'one match in the long reply');
          await wait(300);
          const found = await ev(() => {
            const current = [...(CSS.highlights?.get('find-current') ?? [])][0] ?? document.querySelector('.find-current');
            const r = current.getBoundingClientRect(), c = document.querySelector('.away').getBoundingClientRect();
            const box = document.querySelector('.transcript').getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { top: r.top, bottom: r.bottom, card: c.bottom, foot: box.bottom,
              coveredMiddle: r.left < c.right && r.right > c.left && c.top < box.y + box.height / 2 && c.bottom > box.y + box.height / 2,
              readable: !!hit?.closest('.bubble-assistant .bubble-text') };
          });
          precondition('the remaining card covers the middle of the reply column', found.coveredMiddle, found);
          check('Find shows Apple line 30 below the remaining card', found.top >= found.card && found.bottom <= found.foot && found.readable, found);
        } else if (twoReplies) {
          check('the remaining reply can still be pressed', shown.count === count - 1 && shown.other === second.name, shown);
          check('New and the first line of the answer are below the remaining card and take a hit',
            shown.card !== null && shown.top >= shown.card && shown.first >= shown.card && shown.newHit && shown.firstHit, shown);
          if (asking) {
            const up = await read();
            flip(third, 'idle');
            await until(async () => (await status()).rows.join() === second.name + ' replied', 5000, 'only Bea left');
            await wait(150);
            const shrank = await measure();
            check('Cy stops waiting while reading Ada: the card shrinks and the same words stay put',
              shrank.card !== null && shrank.card < up.card && still(up, shrank), { up, shrank });
            const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
            for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
            await until(() => ev(() => !!document.querySelector('.find-field')), 5000, 'Find open');
            await wait(300);
            const find = await measure();
            check('Find moves the card down and leaves the words in place', find.card > shrank.card && still(up, find), { shrank, find });
            await ev(() => document.querySelector('.find-close').click());
            await wait(300);
            const closed = await measure();
            check('closing Find moves only the card back', closed.card === shrank.card && still(up, closed), { find, closed });
          }
          const beforeDismiss = await measure();
          await ev(() => document.querySelector('.away-dismiss')?.click());
          await until(async () => !(await card()), 5000, 'Dismiss closes the card');
          await wait(150);
          const dismissed = await measure();
          if (asking) check('Dismiss keeps the reading place', still(beforeDismiss, dismissed), { beforeDismiss, dismissed });
          else check('Dismiss keeps the first line in place', dismissed.padding === 76 && dismissed.firstHit && Math.abs(dismissed.first - shown.first) < 1, { shown, dismissed });
        } else {
          check('one reply: the card is gone and New opens at the usual 76 px',
            shown.card === null && shown.padding === 76 && Math.abs(shown.top - shown.boxTop - 76) < 1 && shown.newHit && shown.firstHit, shown);
        }
        await ev(() => window.__away.restore());
      }

      // Ada is already open and scrolled up. Her live reply creates New while hidden.
      // Bea's row appears only on return, after the reader's place has been chosen.
      stub.rowsBy.set(sid, [question, { seq: 2, role: 'assistant', source_markdown: answer }, { seq: 3, role: 'user', source_markdown: 'Any more?' }]);
      stub.rowsBy.set(second.session, otherRows);
      await open(`${base}/?bot=${first.id}`);
      await until(async () => stub.streams.some((s) => s.sid === sid) && await tile(second.name) &&
        await ev(() => document.querySelector('.transcript')?.textContent.includes('Any more?')), 15000, 'Ada open with the old answer');
      await setup();
      await wait(300); // the stored answer has finished entering
      const up = await read();
      precondition('no New line or card before leaving', up.top == null && up.card === null && !up.dot, up);
      await leave();
      await ev(() => {
        Object.defineProperties(document, { hidden: { configurable: true, value: true }, visibilityState: { configurable: true, value: 'hidden' } });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      try {
        flip(second.session, 'working');
        await until(() => tile(second.name, ', Working'), 5000, 'Bea working while hidden');
        const item = { native: { params: { item: { type: 'text' } } } };
        say('turn_started');
        say('item_started', item);
        say('text_delta', { native: { delta: 'Three more apples.' } });
        say('item_completed', item);
        say('turn_completed');
        stub.rowsBy.set(second.session, pears);
        flip(second.session, 'idle');
        await until(async () => await tile(second.name, ', Unread activity') &&
          await ev(() => document.querySelector('.new-line ~ .turn')?.textContent.includes('Three more apples.')), 8000, 'both replies while hidden');
      } finally {
        await ev(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
      }
      await back();
      await until(async () => (await status()).rows.join() === second.name + ' replied', 8000, 'Bea on return');
      await wait(350);
      const backUp = await measure();
      check('return scrolled up: Bea appears, Ada has New and a dot, and the same words stay put',
        backUp.card !== null && backUp.top > backUp.bottom && backUp.dot && still(up, backUp), { up, backUp });
      await ev(() => document.querySelector('.away-dismiss').click());
      await until(async () => !(await card()), 5000, 'Dismiss after returning');
      await wait(150);
      const dismissed = await measure();
      check('Dismiss after returning keeps the original reading place', still(up, dismissed), { up, dismissed });
    } finally {
      stub.sessions = sessions;
      stub.prefs.set('barkbot.bots', bots);
      stub.prefs.delete(`barkbot.bot.${cy}`);
      stub.rowsBy.delete(third);
      stub.stateBy.delete(third);
      stub.rowsBy.set(sid, original);
      stub.rowsBy.set(second.session, otherRows);
      await page.send('Emulation.clearDeviceMetricsOverride');
    }
  } catch (e) {
    check('the away-card-stale checks ran to their end', false, String(e));
  } finally {
    try {
      for (const [id, state] of before) if (id && stub.stateBy.get(id) !== state) {
        flip(id, state ?? stub.fleet);
        if (state === undefined) stub.stateBy.delete(id);
      }
    } finally {
      await ev(() => window.__away?.restore());
    }
  }
}
