// Closing While you were away (components/Away.tsx) from the keyboard hands the focus to Prompt: Tab
// to Dismiss and Enter, or Escape there, and the card is gone with the focus in .prompt, not on the
// page's body. Before, the card's section unmounted under the focused button and the focus was lost.
// Control: with the card up, Tab from its last bot row puts the focus on Dismiss. The card comes up as
// in away-card.mjs (document.hasFocus stubbed, Date.now skewed by 130 s); `first` is open. It leaves
// the page's clock and focus as found.
export async function awayDismissFocus({ check, precondition, ev, open, base, until, wait, live, flip, page, key, first, second }) {
  const setup = () => ev(() => {
    window.__focused = true;
    document.hasFocus = () => window.__focused;
    if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
    window.__skew = 0;
    window.dispatchEvent(new Event('focus'));
  });
  const focus = () => ev(() => {
    const a = document.activeElement;
    return { card: !!document.querySelector('.away'), dismiss: !!a?.classList.contains('away-dismiss'), prompt: !!a?.classList.contains('prompt'), tag: a?.tagName ?? null };
  });
  // Away 2 min while the second bot ends a turn: the card comes up naming it.
  const cardUp = async () => {
    await ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
    await ev(() => { window.__skew += 130000; window.__focused = true; window.dispatchEvent(new Event('focus')); });
    await until(async () => (await focus()).card, 3000, 'the away card').catch(() => {});
    precondition(`away 2 min while ${second.name} ends a turn, While you were away is up`, (await focus()).card, await focus());
  };
  // Tab from the card's last bot row: the next stop is Dismiss.
  const toDismiss = async () => {
    await ev(() => [...document.querySelectorAll('.away-bot')].at(-1)?.focus());
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await wait(100);
    return focus();
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open`, (await live()).header === first.name, { header: (await live()).header });
    await setup();

    await cardUp();
    const on = await toDismiss();
    check('control: with While you were away up, Tab from its last bot row puts the focus on Dismiss', on.card && on.dismiss, on);
    await key('Enter');
    await until(async () => !(await focus()).card, 3000, 'the card to go').catch(() => {});
    const byEnter = await focus();
    check('Enter on Dismiss closes While you were away and the focus is in Prompt', !byEnter.card && byEnter.prompt, byEnter);

    await cardUp();
    const again = await toDismiss();
    precondition('the card is up again with the focus on Dismiss', again.card && again.dismiss, again);
    await key('Escape');
    await until(async () => !(await focus()).card, 3000, 'the card to go').catch(() => {});
    const byEscape = await focus();
    check('Escape with the focus on Dismiss closes While you were away and the focus is in Prompt', !byEscape.card && byEscape.prompt, byEscape);
  } catch (e) {
    check('the away-dismiss-focus checks ran to their end', false, String(e));
  } finally {
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
