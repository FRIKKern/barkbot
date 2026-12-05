// A bot hidden from the rail (Settings > General > Bots in the rail, kept in localStorage
// barkbot.hiddenBots) that halts to ask (the fleet stream says blocked) puts the waiting mark on the
// account button, labelled 'Waiting for you in a hidden bot', as its unread replies put a dot there
// (Rail.tsx hiddenWaiting). Before, a hidden bot has no tile, so its waiting mark was drawn nowhere.
// Control: Bea not hidden and blocked marks her own tile, not the account button. Idle takes it away.
export async function railHiddenWaiting({ check, precondition, ev, open, base, until, wait, live, flip, first, second }) {
  const tileMark = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-tile[aria-label]:not(.rail-me)')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n); return t ? !!t.querySelector('.rail-waiting') : null; }, n);
  const account = () => ev(() => document.querySelector('.rail-me .rail-waiting')?.getAttribute('aria-label') ?? null);
  const load = async (hide) => {
    await ev((v) => { if (v) localStorage.setItem('barkbot.hiddenBots', v); else localStorage.removeItem('barkbot.hiddenBots'); }, hide ? JSON.stringify([second.id]) : '');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(800);
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await load(false);
    const before = { header: (await live()).header, tile: await tileMark(second.name), account: await account() };
    precondition(`${first.name}'s page is open with ${second.name}'s tile in the rail, no waiting mark anywhere`, before.header === first.name && before.tile === false && before.account === null, before);

    // Control: Bea shown and blocked marks her own tile, not the account button.
    flip(second.session, 'blocked');
    await until(async () => (await tileMark(second.name)) === true, 5000, `${second.name}'s waiting mark`).catch(() => {});
    await wait(300);
    const shown = { tile: await tileMark(second.name), account: await account() };
    check(`control: ${second.name} not hidden and blocked marks her own tile, not the account button`, shown.tile === true && shown.account === null, shown);
    flip(second.session, 'idle');
    await until(async () => (await tileMark(second.name)) === false, 5000, `${second.name}'s plain tile`).catch(() => {});

    // Bea hidden: no tile; blocked puts the mark on the account button with its label.
    await load(true);
    const off = { tile: await tileMark(second.name), account: await account() };
    precondition(`${second.name} hidden has no tile and the account button has no waiting mark`, off.tile === null && off.account === null, off);
    flip(second.session, 'blocked');
    await until(async () => (await account()) !== null, 5000, 'the account button\'s waiting mark').catch(() => {});
    await wait(300);
    const asking = { tile: await tileMark(second.name), account: await account() };
    check(`${second.name} hidden and blocked while ${first.name} is open: the account button shows the waiting mark labelled 'Waiting for you in a hidden bot'`, asking.tile === null && asking.account === 'Waiting for you in a hidden bot', asking);

    // Idle again takes the mark away.
    flip(second.session, 'idle');
    await until(async () => (await account()) === null, 5000, 'the account button\'s mark to go').catch(() => {});
    const done = { account: await account() };
    check(`${second.name} idle again: the account button has no waiting mark`, done.account === null, done);
  } finally {
    flip(second.session, 'idle');
    await ev(() => localStorage.removeItem('barkbot.hiddenBots')).catch(() => {});
  }
}
