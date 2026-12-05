// A bot hidden from the rail (Settings > General > Bots in the rail, kept in localStorage
// barkbot.hiddenBots) has no tile, so its reply puts the unread dot on the account button instead,
// labelled 'Unread activity in a hidden bot' (Rail.tsx hiddenUnread). Opening that bot with ⌘K
// gives it a dimmed tile, which carries its own dot, so the account button's dot goes. Before, the
// page's unread list keeps a bot through a pick while the window has no focus, so the account
// button kept the dot for the bot on screen. Control: the same flip on a shown bot marks its tile,
// not the account button. The window has no focus throughout, as a reply is marked unread only then.
const K = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };

export async function hiddenUnreadDot({ check, precondition, ev, open, base, until, wait, windowFocus, page, live, flip, first, second }) {
  const tileDot = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-tile[aria-label]:not(.rail-me)')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n); return t ? t.getAttribute('aria-label') : null; }, n);
  const account = () => ev(() => document.querySelector('.rail-me .unread')?.getAttribute('aria-label') ?? null);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdK = async () => { await send('rawKeyDown', { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 }, 4); await send('rawKeyDown', K, 4); await send('keyUp', K, 4); await send('keyUp', { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 }, 0); };
  const box = () => ev(() => { const b = document.querySelector('[role=dialog][aria-label="Go to bot"]'); return b ? { lit: b.querySelector('[role=option][aria-selected=true]')?.textContent.trim() ?? null, inBox: b.contains(document.activeElement) } : null; });
  const load = async (hide) => {
    await ev((v) => { if (v) localStorage.setItem('barkbot.hiddenBots', v); else localStorage.removeItem('barkbot.hiddenBots'); }, hide ? JSON.stringify([second.id]) : '');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await windowFocus(false);
    await wait(500);
  };
  const reply = async (done) => {
    flip(second.session, 'working'); await wait(500);
    flip(second.session, 'idle');
    await until(done, 5000, `${second.name}'s reply marked unread`).catch(() => {});
    await wait(300);
  };
  try {
    // Control: Bea shown; her reply marks her own tile, not the account button.
    await load(false);
    const before = { header: (await live()).header, tile: await tileDot(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    precondition(`${first.name}'s page is open with no focus, ${second.name}'s tile plain and no dot on the account button`, before.header === first.name && before.tile === second.name && before.account === null && !before.focus, before);
    await reply(async () => (await tileDot(second.name))?.includes('Unread activity'));
    const shown = { tile: await tileDot(second.name), account: await account() };
    check(`control: ${second.name} shown, working then idle with no focus: her tile says Unread activity and the account button has no dot`, shown.tile === `${second.name}, Unread activity` && shown.account === null, shown);

    // Bea hidden: no tile; her reply puts the dot on the account button, with its label.
    await windowFocus(true);
    await load(true);
    const off = { tile: await tileDot(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    precondition(`${second.name} hidden has no tile, the account button has no dot and the window has no focus`, off.tile === null && off.account === null && !off.focus, off);
    await reply(async () => (await account()) !== null);
    const marked = { tile: await tileDot(second.name), account: await account() };
    check(`${second.name} hidden, working then idle while ${first.name} is open: the account button has a dot labelled 'Unread activity in a hidden bot'`, marked.tile === null && marked.account === 'Unread activity in a hidden bot', marked);

    // ⌘K, her name, Enter: she opens and the account button's dot goes.
    await ev(() => document.activeElement?.blur());
    await cmdK();
    await until(async () => (await box())?.inBox, 5000, 'the Go to bot field').catch(() => {});
    await page.send('Input.insertText', { text: second.name });
    await until(async () => (await box())?.lit === second.name, 5000, `${second.name} highlighted`).catch(() => {});
    await send('rawKeyDown', { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, 0);
    await send('keyUp', { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, 0);
    await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
    await wait(500);
    const opened = { header: (await live()).header, tile: await tileDot(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    check(`opening ${second.name} with ⌘K takes the dot off the account button`, opened.header === second.name && opened.account === null, opened);
  } finally {
    flip(second.session, 'idle');
    await ev(() => localStorage.removeItem('barkbot.hiddenBots')).catch(() => {});
    await windowFocus(true).catch(() => {});
  }
}
