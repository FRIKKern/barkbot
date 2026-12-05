// A bot hidden from the rail (Settings > General > Bots in the rail, kept in localStorage
// barkbot.hiddenBots) has no tile, so its reply that lands while the window has no focus puts a dot
// on the account button instead, labelled 'Unread activity in a hidden bot' (Rail.tsx hiddenUnread).
// Opening that bot with ⌘K gives it a tile again (', Hidden'), so the account button's dot goes.
// Before, the open hidden bot's dot stayed on the account button too: a page's dots last until the
// window gets focus (Shell.tsx useUnread), and hiddenUnread did not leave out the open bot.
// Control: the same flip with the bot shown marks its own tile, not the account button.
// ⌘K, the name and Enter are page events, not Input.dispatchKeyEvent: real input gives the window
// focus, and focus clears every dot by itself (seen in CI), so it would hide the fault.
// Run on the picking-a-bot stand-in (behaviour.mjs); leaves focus on.
export async function hiddenUnreadDot({ check, precondition, ev, open, base, until, wait, windowFocus, live, flip, first, second }) {
  const tile = (n) => ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]:not(.rail-me)')].map((t) => t.getAttribute('aria-label')).find((l) => l.split(', ')[0] === n) ?? null, n);
  const account = () => ev(() => document.querySelector('.rail-me .unread')?.getAttribute('aria-label') ?? null);
  const turn = async () => {
    flip(second.session, 'working');
    await wait(500);
    flip(second.session, 'idle');
  };
  const load = async (hide) => {
    await windowFocus(true);
    await ev((v) => { if (v) localStorage.setItem('barkbot.hiddenBots', v); else localStorage.removeItem('barkbot.hiddenBots'); }, hide ? JSON.stringify([second.id]) : '');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(800);
    await windowFocus(false);
  };
  try {
    // Control: Bea shown; her reply with no focus marks her own tile, not the account button.
    await load(false);
    const before = { header: (await live()).header, tile: await tile(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    precondition(`${first.name}'s page is open with no focus, ${second.name}'s plain tile in the rail and no dot on the account button`, before.header === first.name && before.tile === second.name && before.account === null && !before.focus, before);
    await turn();
    await until(async () => /Unread activity/.test((await tile(second.name)) ?? ''), 5000, `${second.name}'s dot`).catch(() => {});
    await wait(300);
    const shown = { tile: await tile(second.name), account: await account() };
    check(`control: ${second.name} shown works then goes idle with no focus: her own tile says Unread activity, the account button has no dot`, (shown.tile ?? '').startsWith(`${second.name}, Unread activity`) && shown.account === null, shown);

    // Bea hidden: no tile; the same flip puts the dot on the account button with its label.
    await load(true);
    const off = { tile: await tile(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    precondition(`${second.name} hidden has no tile, the account button has no dot and the window has no focus`, off.tile === null && off.account === null && !off.focus, off);
    await turn();
    await until(async () => (await account()) !== null, 5000, 'the account button\'s dot').catch(() => {});
    await wait(300);
    const dot = { tile: await tile(second.name), account: await account() };
    check(`${second.name} hidden works then goes idle with no focus while ${first.name} is open: the account button has a dot labelled 'Unread activity in a hidden bot'`, dot.tile === null && dot.account === 'Unread activity in a hidden bot', dot);

    // ⌘K, her name, Enter: she opens with a tile of her own and the account button's dot goes.
    await ev(() => {
      document.activeElement?.blur();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', metaKey: true, bubbles: true, cancelable: true }));
    });
    await until(() => ev(() => !!document.querySelector('[role=dialog][aria-label="Go to bot"] input')), 5000, 'the Go to bot field').catch(() => {});
    await ev((n) => {
      const field = document.querySelector('[role=dialog][aria-label="Go to bot"] input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, n);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }, second.name);
    await wait(300);
    await ev(() => document.querySelector('[role=dialog][aria-label="Go to bot"] input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })));
    await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
    await until(async () => (await account()) === null, 3000, 'the account button\'s dot to go').catch(() => {});
    await wait(300);
    const opened = { header: (await live()).header, tile: await tile(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    check(`opening the hidden ${second.name} with ⌘K, still with no focus: her tile says Hidden and the account button has no dot`, opened.header === second.name && (opened.tile ?? '').startsWith(`${second.name}, Hidden`) && opened.account === null && !opened.focus, opened);
  } finally {
    flip(second.session, 'idle');
    await ev(() => localStorage.removeItem('barkbot.hiddenBots')).catch(() => {});
    await windowFocus(true).catch(() => {});
  }
}
