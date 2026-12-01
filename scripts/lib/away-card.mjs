// While you were away (components/Away.tsx): the rail's dots and the notifications clear the moment
// the window gets focus, so after a long break nothing said which bots did something. Coming back
// after two minutes or more without focus, a card lists each other bot whose turn ended (working,
// then idle) meanwhile; its button opens that bot. The page's clock is moved on (Date.now) rather
// than waited out. Control first: the same flip while the window has focus, then two minutes away
// with nothing happening, shows no card. `first` is open; `second` flips on the fleet stream.
export async function awayCard({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const later = (ms) => ev((ms) => { window.__realNow ??= Date.now; window.__skew = (window.__skew ?? 0) + ms; Date.now = () => window.__realNow() + window.__skew; }, ms);
  const card = () => ev(() => { const c = document.querySelector('.away'); return c ? { label: c.getAttribute('aria-label'), rows: [...c.querySelectorAll('.away-bot')].map((b) => b.getAttribute('aria-label')), preview: c.querySelector('.away-preview')?.textContent ?? null } : null; });
  const endTurn = async () => {
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working to go`).catch(() => {});
    await wait(500);
  };
  try {
    await windowFocus(true);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open with focus, and no away card`, (await live()).header === first.name && (await ev(() => document.hasFocus())) && (await card()) === null, { header: (await live()).header });

    // Control: the flip lands while the window has focus; then two minutes away with nothing new.
    await endTurn();
    await windowFocus(false);
    await later(121000);
    await windowFocus(true);
    await wait(500);
    const seen = await card();
    check(`control: ${second.name}'s working-to-idle flip while the window has focus, then two minutes unfocused with nothing new, shows no While you were away card`, seen === null, seen);

    // Away: the window loses focus, the flip lands, two minutes pass, the window gets focus back.
    await windowFocus(false);
    precondition('the window has no focus', !(await ev(() => document.hasFocus())), null);
    await endTurn();
    await later(121000);
    await windowFocus(true);
    await until(async () => (await card()) !== null, 5000, 'the away card').catch(() => {});
    const shown = await card();
    check(`with the window unfocused for two minutes, ${second.name}'s working-to-idle flip shows While you were away naming ${second.name} as replied, and not ${first.name}`,
      shown?.label === 'While you were away' && shown.rows.length === 1 && shown.rows[0] === `Open ${second.name}, replied`, shown);

    // Its button opens that bot, and the card goes.
    await ev(() => document.querySelector('.away-bot')?.click());
    await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
    await wait(300);
    const picked = { header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')), card: await card() };
    check(`the away card's ${second.name} button opens ${second.name}, and the card is gone`, picked.header === second.name && picked.bot === second.id && picked.card === null, picked);
  } catch (e) {
    check('the away card checks ran to their end', false, String(e));
  } finally {
    await windowFocus(true).catch(() => {});
  }
}
