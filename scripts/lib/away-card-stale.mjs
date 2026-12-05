// While you were away (components/Away.tsx) forgets a bot once it is opened any way, not only by a
// press on its own row, and stops saying waiting once that bot is no longer blocked. Before, opening
// a bot from the rail only hid its entry while it was open; moving on brought it back as replied, and
// a waiting line stayed after the fleet said idle. `first` is open; document.hasFocus is stubbed and
// Date.now skewed as in away-card.mjs. Control: a bot not opened stays on the card while another is.
// It leaves the page's clock and focus as found, and `second` idle.
export async function awayCardStale({ check, precondition, ev, open, base, until, wait, live, flip, stub, main, first, second }) {
  const card = () => ev(() => {
    const c = document.querySelector('.away');
    return c && { rows: [...c.querySelectorAll('.away-bot')].map((b) => b.textContent) };
  });
  const setup = () => ev(() => {
    window.__focused = true;
    document.hasFocus = () => window.__focused;
    if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
    window.__skew = 0;
    window.dispatchEvent(new Event('focus'));
  });
  const leave = () => ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
  const back = (ms) => ev((s) => { window.__skew += s; window.__focused = true; window.dispatchEvent(new Event('focus')); }, ms);
  const pick = async (n) => {
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), n);
    await until(async () => (await live()).header === n, 10000, `${n}'s page`).catch(() => {});
    await wait(300);
    return { header: (await live()).header, card: await card() };
  };
  const lists = (c, word) => !!c && c.rows.length === 1 && c.rows[0].includes(second.name) && c.rows[0].includes(word);
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && stub.rowsBy.has(second.session), { header: (await live()).header });
    await setup();

    // Away two minutes while the second bot ends a turn: the card names it as replied.
    await leave();
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
    await back(130000);
    await until(async () => (await card()) !== null, 3000, 'the away card').catch(() => {});
    const shown = await card();
    precondition(`away 2 min while ${second.name} ends a turn, the card names ${second.name} as replied`, lists(shown, 'replied'), shown);

    // Control: opening another bot from the rail leaves the second bot on the card.
    const other = await pick(main.name);
    check(`control: opening ${main.name} from the rail keeps ${second.name} on the While you were away card`, other.header === main.name && lists(other.card, 'replied'), other);

    // Open the second bot from the rail, then move on: it does not come back.
    const seenIt = await pick(second.name);
    const after = await pick(first.name);
    check(`${second.name} opened from the rail, then ${first.name}: the card no longer lists ${second.name}`, seenIt.header === second.name && after.header === first.name && after.card === null, { seenIt, after });

    // Away while the second bot stops to ask: waiting; then the fleet says idle, and the line goes.
    await leave();
    flip(second.session, 'blocked');
    await until(async () => (await live()).tiles.includes(`${second.name}, Waiting for you`), 5000, `${second.name}'s Waiting for you`).catch(() => {});
    await wait(300);
    await back(130000);
    await until(async () => (await card()) !== null, 3000, 'the away card').catch(() => {});
    const asking = await card();
    precondition(`away 2 min while ${second.name} stops to ask, the card says ${second.name} is waiting for you`, lists(asking, 'is waiting for you'), asking);
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Waiting for you`), 5000, `${second.name} idle`).catch(() => {});
    await wait(300);
    const idle = await card();
    check(`${second.name} flipped from blocked to idle: the card no longer says ${second.name} is waiting for you`, !idle?.rows.some((r) => r.includes('is waiting for you')), idle);
  } catch (e) {
    check('the away-card-stale checks ran to their end', false, String(e));
  } finally {
    flip(second.session, 'idle');
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
