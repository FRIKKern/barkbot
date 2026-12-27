// Coming back after two minutes or more away shows While you were away (components/Away.tsx),
// naming each other bot that finished a turn meanwhile; a press on it opens that bot. `first` is
// open; document.hasFocus is stubbed and Date.now skewed in the page (the clock advanced 130 s).
// Control first: the same working-to-idle flip of `second` with the window focused shows no card.
// A second control: away for under two minutes, no card. It leaves the page's clock and focus as found.
export async function awayCard({ check, precondition, ev, open, base, until, wait, live, flip, stub, first, second }) {
  const card = () => ev(() => {
    const c = document.querySelector('.away');
    return c && { title: c.querySelector('.away-title')?.textContent ?? null, rows: [...c.querySelectorAll('.away-bot')].map((b) => b.textContent) };
  });
  const setup = () => ev(() => {
    window.__focused = true;
    document.hasFocus = () => window.__focused;
    if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
    window.__skew = 0;
    // A blur heard before the stubs went in is ended here, so the control starts at home.
    window.dispatchEvent(new Event('focus'));
  });
  const leave = () => ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
  const back = (ms) => ev((s) => { window.__skew += s; window.__focused = true; window.dispatchEvent(new Event('focus')); }, ms);
  const endTurn = async () => {
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && stub.rowsBy.has(second.session), { header: (await live()).header });
    await setup();

    // Control: the window focused the whole time; the flip shows no card.
    await endTurn();
    await back(130000);
    await wait(300);
    const here = await card();
    check(`control: with ${first.name} open and the window focused, ${second.name} working then idle shows no While you were away card`, here === null, here);

    // Control: away under two minutes; no card.
    await leave();
    await endTurn();
    await back(60000);
    await wait(300);
    const short = await card();
    check(`control: away for one minute while ${second.name} ends a turn, coming back shows no card`, short === null, short);

    // The visible Working ends on unknown. The away card needs a confirmed idle.
    const rows = stub.rowsBy.get(second.session);
    const answer = 'The pears are ready.';
    precondition('a numbered preview to replace', Number.isFinite(rows?.at(-1)?.seq), rows?.length);
    try {
      for (const ended of [false, true]) {
        await leave();
        flip(second.session, 'working');
        await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, 'Working before the uncertain status');
        flip(second.session, 'unknown');
        await until(async () => (await live()).tiles.includes(`${second.name}, Unread activity`), 5000, 'the captured live dot on leaving Working');
        flip(second.session, 'unknown');
        if (ended) {
          const start = stub.rowReads.length;
          stub.rowsBy.set(second.session, [...rows, { seq: rows.at(-1).seq + 1, role: 'assistant', source_markdown: answer }]);
          flip(second.session, 'idle');
          flip(second.session, 'idle');
          await until(() => stub.rowReads.slice(start).some((r) => r.id === second.session), 5000, 'the new answer read').catch(() => {});
        }
        await back(130000);
        await wait(400);
        const result = await card();
        const said = await ev(() => document.querySelector('.away-said')?.textContent);
        check(ended ? 'one confirmed answer after unknown, with the new preview' : 'unknown alone makes no claim on return',
          ended ? result?.rows.length === 1 && result.rows[0] === second.name + 'replied' + answer && said === `While you were away: ${second.name} replied` :
            result === null && said === '', { result, said });
        await ev(() => document.querySelector('.away-dismiss')?.click());
        await until(async () => !(await card()) && (await live()).tiles.includes(second.name), 5000, 'ready for the next absence');
      }
    } finally {
      stub.rowsBy.set(second.session, rows);
      flip(second.session, 'idle');
    }

    // Away two minutes and more: the card names the other bot as replied, and not the open one.
    await leave();
    await endTurn();
    await back(130000);
    await until(async () => (await card()) !== null, 3000, 'the away card').catch(() => {});
    const away = await card();
    check(`with the window unfocused for 2 min (clock advanced), ${second.name}'s working-to-idle flip shows While you were away naming it as replied, and not ${first.name}`,
      away?.title === 'While you were away' && away.rows.length === 1 && away.rows[0].includes(second.name) && away.rows[0].includes('replied') && !away.rows[0].includes(first.name), away);

    // Its button opens that bot, and the card goes with it.
    await ev(() => document.querySelector('.away-bot')?.click());
    await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
    await wait(300);
    const opened = { header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')), card: await card() };
    check(`a press on ${second.name} in the away card opens ${second.name} and the card is gone`, opened.header === second.name && opened.bot === second.id && opened.card === null, opened);
  } catch (e) {
    check('the away-card checks ran to their end', false, String(e));
  } finally {
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
