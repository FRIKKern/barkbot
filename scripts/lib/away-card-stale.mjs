// the two waiting names must be readable through North and South.
// While you were away (components/Away.tsx) forgets a bot once it is opened any way, not only by a
// press on its own row, and stops saying waiting once that bot is no longer blocked. Before, opening
// a bot from the rail only hid its entry while it was open; moving on brought it back as replied, and
// a waiting line stayed after the fleet said idle. `first` is open; document.hasFocus is stubbed and
// Date.now skewed as in away-card.mjs. Control: a bot not opened stays on the card while another is.
// With both waiting, one leaves and asks again. The visible list and the polite status must both come back.
export async function awayCardStale({ check, precondition, ev, open, base, until, live, flip, stub, main, first, second }) {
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
