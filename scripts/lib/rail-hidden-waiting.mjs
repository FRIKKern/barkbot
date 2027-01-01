// A bot hidden from the rail (Settings > General > Bots in the rail, kept in localStorage
// barkbot.hiddenBots) that halts to ask (the fleet stream says blocked) puts the waiting mark on the
// account button, labelled 'Waiting for you in a hidden bot', as its unread replies put a dot there
// (Rail.tsx hiddenWaiting). Before, a hidden bot has no tile, so its waiting mark was drawn nowhere.
// Control: Bea not hidden and blocked marks her own tile, not the account button. Idle takes it away.
export async function railHiddenWaiting(args) {
  const { check, precondition, ev, open, base, until, wait, live, flip, first, second } = args;
  const tileMark = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-tile[aria-label]:not(.rail-me)')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n); return t ? !!t.querySelector('.rail-waiting') : null; }, n);
  const account = () => ev(() => document.querySelector('.rail-me .rail-waiting')?.getAttribute('aria-label') ?? null);
  const list = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    const rows = [...(box?.querySelectorAll('[role=option]') ?? [])];
    return {
      focused: document.hasFocus() && !!box?.querySelector('[role=combobox]:focus'),
      text: rows.map((row) => row.innerText.trim().replace(/\s+/g, ' ')),
      labels: rows.map((row) => row.getAttribute('aria-label') ?? row.innerText.trim()),
      selected: rows.findIndex((row) => row.getAttribute('aria-selected') === 'true'),
    };
  });
  const load = async (hide) => {
    const bot = hide ? await ev(() => {
      const tile = document.querySelector('.rail-main [data-pick-bot]');
      return { id: tile?.dataset.pickBot, name: tile?.getAttribute('aria-label').split(', ')[0] };
    }) : first;
    if (hide) precondition('the Main Bot has a tile', !!bot.id && !!bot.name, bot);
    await ev((v) => { if (v) localStorage.setItem('barkbot.hiddenBots', v); else localStorage.removeItem('barkbot.hiddenBots'); }, hide ? JSON.stringify([first.id, second.id]) : '');
    await open(`${base}/?bot=${bot.id}`);
    await until(async () => (await live()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
    await wait(800);
    return bot;
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await accountFocus(args);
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

    // Hide both pinned bots and open the Main Bot. Only Bea will ask.
    const main = await load(true);
    const off = { header: (await live()).header, first: await tileMark(first.name), second: await tileMark(second.name), account: await account(), focus: await ev(() => document.hasFocus()) };
    precondition(`${main.name} is open and focused, both other tiles hidden, account unmarked`,
      off.header === main.name && off.first === null && off.second === null && off.account === null && off.focus, off);
    flip(second.session, 'blocked');
    await until(async () => (await account()) !== null, 5000, 'the account button\'s waiting mark').catch(() => {});
    await wait(300);
    const asking = { tile: await tileMark(second.name), account: await account() };
    check(`${second.name} hidden and blocked while ${main.name} is open: the account button shows the waiting mark labelled 'Waiting for you in a hidden bot'`, asking.tile === null && asking.account === 'Waiting for you in a hidden bot', asking);

    // Switcher listens for Meta+K on every platform. Send that DOM event directly.
    await ev(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', metaKey: true, bubbles: true, cancelable: true })));
    await until(async () => (await list()).focused, 5000, 'the Go to bot field').catch(() => {});
    const listed = await list();
    const names = [main.name, first.name, second.name];
    precondition('Go to bot has focus and lists all three bots in order', listed.focused && listed.text.length === 3 && names.every((name, i) => listed.text[i].startsWith(name)), listed);
    check(`only ${second.name} ends in Waiting for you in Go to bot, on screen and by accessible name`,
      listed.text[0] === main.name && listed.text[1] === first.name && listed.text[2].slice(second.name.length).trim() === 'Waiting for you' &&
      listed.labels[0] === main.name && listed.labels[1] === first.name && listed.labels[2] === `${second.name}, Waiting for you`, listed);

    // The status is not part of the searchable name.
    const search = (text) => ev((text) => {
      const field = document.querySelector('.switcher-field');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, text);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
    await search('waiting for you');
    await until(() => ev(() => !!document.querySelector('.switcher-none:not(:empty)')), 3000, 'no bot by that name').catch(() => {});
    const filtered = await list();
    check('control: waiting for you matches no bot name', filtered.focused && filtered.text.length === 0, filtered);
    await search('');
    await until(async () => (await list()).text.length === 3, 3000, 'all three names again');

    // Choose a non-default row, then leave the list open through the fleet change.
    for (let i = 0; i < 2; i++) await ev(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })));
    await until(async () => (await list()).selected === 2, 5000, `${second.name} selected`).catch(() => {});
    const chosen = await list();
    precondition(`${second.name} is highlighted with focus in the field`, chosen.focused && chosen.selected === 2, chosen);
    flip(second.session, 'idle');
    await until(async () => (await account()) === null, 5000, 'the account button\'s mark to go').catch(() => {});
    const done = { account: await account() };
    check(`${second.name} idle again: the account button has no waiting mark`, done.account === null, done);
    const idle = await list();
    check('control: nobody waits, all three rows read only their names and the same bot stays highlighted',
      idle.focused && idle.selected === chosen.selected && idle.text.length === names.length &&
      names.every((name, i) => idle.text[i] === name && idle.labels[i] === name), idle);
  } finally {
    await ev(() => document.querySelector('.switcher-field')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))).catch(() => {});
    flip(second.session, 'idle');
    await ev(() => localStorage.removeItem('barkbot.hiddenBots')).catch(() => {});
  }
}

// A separate visit with Go to bot closed. The mark is already there when Tab reaches the button.
async function accountFocus({ check, precondition, page, ev, open, base, until, live, flip, first, second }) {
  const waiting = 'Waiting for you in a hidden bot';
  const press = async (key, windowsVirtualKeyCode) => {
    const event = { key, code: key, windowsVirtualKeyCode };
    await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: key === 'Enter' ? '\r' : '' });
    await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  };
  const read = async (when, expected) => {
    const { root } = await page.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'button.rail-me:focus' });
    precondition(`${when}: the account button has focus`, !!nodeId, nodeId);
    const { nodes } = await page.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    const [button] = nodes;
    precondition(`${when}: the accessibility tree has the focused button`, button?.role?.value === 'button' && button.properties?.some((p) => p.name === 'focused' && p.value.value), button?.role);
    const name = button.name?.value, description = button.description?.value ?? '';
    check(`${when}: Open account menu ${expected ? 'describes the hidden bot waiting' : 'has no description'}`,
      name === 'Open account menu' && description === expected, { name, description });
  };

  await ev((id) => localStorage.setItem('barkbot.hiddenBots', JSON.stringify([id])), second.id);
  await open(`${base}/?bot=${first.id}`);
  await page.send('Page.bringToFront');
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`);
  const mark = () => ev(() => document.querySelector('.rail-me .rail-waiting')?.getAttribute('aria-label'));
  precondition('Bea is hidden and the account button starts unmarked', await ev((id) =>
    !document.querySelector(`[data-pick-bot="${id}"], .rail-me .rail-waiting, .rail-me .unread, .switcher-field`), second.id));
  flip(second.session, 'blocked');
  await until(async () => (await mark()) === waiting, 5000, 'the waiting mark before Tab');
  precondition('Connect apps has focus before Tab', await ev(() => {
    const start = document.querySelector('.rail-foot button[aria-label="Connect apps"]');
    start?.focus();
    return document.hasFocus() && document.activeElement === start;
  }));
  await press('Tab', 9);
  await read('after Tab', waiting);
  await press('Enter', 13);
  await until(() => ev(() => !!document.activeElement.closest('[data-overlay="account-menu"]')), 5000, 'focus inside the account menu');
  await press('Escape', 27);
  await until(() => ev(() => !document.querySelector('[data-overlay="account-menu"]') && document.activeElement.matches('.rail-me')), 5000, 'focus back on the account button');
  await read('after Escape', waiting);
  flip(second.session, 'idle');
  await until(async () => !(await mark()), 5000, 'the waiting mark to go');
  await read('after Bea becomes idle', '');
}
