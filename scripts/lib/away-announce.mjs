// While you were away (components/Away.tsx) is said to a screen reader, not only shown: an
// always-present polite role=status (.away-said) reads 'While you were away: <second> replied' when
// the card comes up. Before, the card was a section with only aria-labelledby, and nothing was said.
// Control: away for under two minutes while `second` ends a turn, the status is there and empty.
// The card comes up as in away-card.mjs (document.hasFocus stubbed, Date.now skewed); `first` is open.
// It leaves the page's clock and focus as found.
export async function awayAnnounce({ check, precondition, ev, open, base, until, wait, live, flip, first, second }) {
  const said = () => ev(() => {
    const s = document.querySelector('.away-said');
    return { status: !!s, role: s?.getAttribute('role') ?? null, live: s?.getAttribute('aria-live') ?? null, text: s?.textContent ?? null, card: !!document.querySelector('.away') };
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
    precondition(`${first.name}'s page is open`, (await live()).header === first.name, { header: (await live()).header });
    await setup();

    // Control: away one minute; no card, and the status is there but says nothing.
    await leave();
    await endTurn();
    await back(60000);
    await wait(300);
    const short = await said();
    check(`control: away for one minute while ${second.name} ends a turn, the away role=status is there, polite, and empty`,
      short.status && short.role === 'status' && short.live === 'polite' && short.text === '' && !short.card, short);

    // Away two minutes and more: the card comes up and the status says who replied.
    await leave();
    await endTurn();
    await back(130000);
    await until(async () => !!(await said()).text, 3000, 'the away status').catch(() => {});
    const away = await said();
    check(`with the window unfocused for 2 min (clock advanced) and ${second.name} working then idle, a role=status reads While you were away: ${second.name} replied`,
      away.card && away.role === 'status' && away.text === `While you were away: ${second.name} replied`, away);
  } catch (e) {
    check('the away-announce checks ran to their end', false, String(e));
  } finally {
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
