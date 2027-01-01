// On a phone (under 600; styles/phone.css) the 88 rail is not drawn beside the conversation: the
// transcript spans the window, and a round Bots button at the header's left opens the rail as a
// drawer over a dimmed backdrop (Shell.tsx railOpen). A tile press opens that bot and closes the
// drawer; a press on the backdrop and Escape close it too. Before, a 390 window gave 88 of its width
// to the rail at x 0 and had no Bots button. Control: at 1040 there is no Bots button and the rail is
// at x 0, 88 wide, as captured.
// The keyboard's focus (components/railDrawer.ts): opening puts it on the open bot's tile, a pick puts it
// on the picked page's Bots button, Escape on Bots, and a focus moved out into the conversation closes the
// drawer. Before, it stayed on Bots at open, dropped to the body after a pick, and left the drawer open
// over a focused conversation. Not captured on the oracle (nothing under 720).
// The phone turned with the drawer open, and turned back: it stays shut. Before, it came back by itself, over what had the focus.
// `show(n)` loads the live page with n bots: the Main Bot ("Kept Name") first, then "Bot 0", …
export async function railPhone({ check, precondition, ev, wait, until, page, click, show }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { left: r.left, right: r.right, width: r.width, top: r.top, height: r.height } : null; };
    const rail = document.querySelector('aside.rail'), bots = document.querySelector('.convo-head button.rail-toggle');
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === 'Bot 0');
    return {
      w: innerWidth, rail: box(rail), railShown: rail ? getComputedStyle(rail).visibility === 'visible' : null,
      log: box(document.querySelector('[role=log][aria-label="Conversation transcript"]')),
      bots: box(bots), expanded: bots?.getAttribute('aria-expanded') ?? null,
      find: !!document.querySelector('.find-bar'),
      scrim: box(document.querySelector('.rail-scrim')), tile: box(tile), pinned: document.querySelectorAll('.rail-list .rail-tile').length,
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      focus: document.activeElement?.matches('.convo-head button.rail-toggle') ? 'Bots'
        : document.activeElement?.matches('aside.rail .rail-tile') ? `tile ${document.activeElement.getAttribute('aria-label').split(', ')[0]}${document.activeElement.getAttribute('aria-current') === 'page' ? ' (open)' : ''}`
        : document.activeElement?.matches('.convo-head .bot-pill') ? 'pill' : document.activeElement?.tagName ?? null,
    };
  });
  const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.5;
  const shut = (l) => !!l.rail && l.rail.right <= 0.5 && !l.railShown && l.expanded === 'false';
  const out = (l) => !!l.rail && near(l.rail.left, 0) && near(l.rail.width, 88) && l.railShown && l.expanded === 'true' && !!l.scrim && near(l.scrim.width, l.w);
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what); await wait(350); return look(); };
  const centre = (b) => [b.left + b.width / 2, b.top + b.height / 2];
  const openRail = async () => { const l = await look(); if (l.bots) await click(...centre(l.bots)); return settle(out, 'the rail drawer to open'); };
  const press = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers });
  };
  const escape = () => press('Escape', 'Escape', 27);

  try {
    await size(390, 800);
    await show(3);
    const phone = await settle(shut, 'the rail off screen');
    precondition('the live page shows Kept Name at 390x800 with a transcript', phone.w === 390 && phone.header === 'Kept Name' && !!phone.log, phone);
    check('at 390x800 the rail is off screen and hidden, the transcript spans the window (x 0 to 390), and a 36 round Bots button sits at the header\'s left, closed',
      shut(phone) && near(phone.log.left, 0) && near(phone.log.right, 390) && !!phone.bots && near(phone.bots.width, 36) && near(phone.bots.left, 12), phone);

    const opened = await openRail();
    check('a press on Bots shows the rail at x 0, 88 wide, over a backdrop the width of the window, and Bots says it is open', out(opened), opened);
    check('opening the drawer puts the focus on the open bot\'s tile, Kept Name, not on Bots under the drawer', opened.focus === 'tile Kept Name (open)', opened);

    const tile = opened.tile;
    if (tile) await click(...centre(tile));
    await until(async () => (await look()).header === 'Bot 0', 15000, 'Bot 0 to open');
    const picked = await settle(shut, 'the rail to close after the pick');
    check('a press on the Bot 0 tile opens Bot 0 and closes the rail', !!tile && picked.header === 'Bot 0' && shut(picked), { tile, picked });
    await until(async () => (await look()).focus === 'Bots', 3000, 'the focus on Bot 0\'s Bots button');
    const landed = await look();
    check('after a pick in the drawer the focus is on the picked page\'s Bots button, not the page\'s body', landed.focus === 'Bots' && landed.header === 'Bot 0', landed);

    const again = await openRail();
    await click(again.w - 40, 400);
    const backdrop = await settle(shut, 'the backdrop press to close the rail');
    check('a press on the backdrop closes the rail', out(again) && shut(backdrop), { again, backdrop });
    check('a press on the backdrop returns focus to Bots', again.focus === 'tile Bot 0 (open)' && backdrop.focus === 'Bots', { again, backdrop });

    const third = await openRail();
    await escape();
    const escaped = await settle(shut, 'Escape to close the rail');
    check('Escape closes the rail', out(third) && shut(escaped), { third, escaped });
    check('Escape puts the focus back on Bots', third.focus === 'tile Bot 0 (open)' && escaped.focus === 'Bots', { third, escaped });

    const fourth = await openRail();
    await ev(() => document.querySelector('.convo-head .bot-pill')?.focus());
    const left = await settle(shut, 'a focus in the conversation to close the rail');
    check('a focus moved out of the drawer into the conversation closes it, so nothing focused sits under it', out(fourth) && shut(left) && left.focus === 'pill', { fourth, left });

    // Turned to 844 x 390, where the rail is an ordinary column, on to the conversation there, and turned back.
    const fifth = await openRail();
    await size(844, 390);
    const turned = await settle((l) => l.w === 844 && l.railShown && near(l.rail?.left, 0) && l.scrim?.width === 0, 'the rail beside the conversation');
    await ev(() => document.querySelector('.convo-head .bot-pill')?.focus());
    const went = (await look()).focus;
    await size(390, 800);
    const back = await settle((l) => l.w === 390 && shut(l), 'the phone turned back');
    const onTop = await ev(() => { const p = document.querySelector('.convo-head .bot-pill'), r = p?.getBoundingClientRect(); return !!r && p.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
    check('the phone turned with the drawer open, and turned back with the focus in the conversation: the drawer stays shut, and nothing lies over what has the focus',
      out(fifth) && turned.w === 844 && turned.railShown && turned.scrim?.width === 0 && went === 'pill' && back.w === 390 && shut(back) && back.focus === 'pill' && onTop, { fifth, turned, went, back, onTop });

    // A tile has its own Escape for its preview. Use the account button to test the drawer itself.
    await press('f', 'KeyF', 70, (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2);
    await until(async () => (await look()).find, 3000, 'Find on the phone');
    await openRail();
    const account = await ev(() => {
      const button = document.querySelector('aside.rail button[aria-label^="Open account menu"]');
      button?.focus();
      return !!button && document.activeElement === button;
    });
    const both = await look();
    precondition('at 390 wide the account button has focus in the drawer over Find', both.w === 390 && out(both) && both.find && account, { both, account });
    await escape();
    const one = await settle(shut, 'the drawer to close first');
    check('one Escape closes just the drawer and puts focus on Bots', shut(one) && one.focus === 'Bots' && one.find, one);
    await escape();
    const two = await settle((l) => !l.find, 'the second Escape to close Find');
    check('a second Escape closes Find', one.find && !two.find && shut(two), two);

    // A press in the padding above the first tile blurs it before typing moves focus to Prompt.
    const drawer = await openRail();
    await click(44, 24);
    const blank = await look();
    precondition('the drawer stays open with no control focused after a press above the first tile',
      out(drawer) && out(blank) && blank.focus === 'BODY' && !blank.find, blank);
    const type = async (key) => {
      const event = { key, code: `Key${key.toUpperCase()}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) };
      await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: key, unmodifiedText: key });
      await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
    };
    await type('x');
    await until(async () => shut(await look()), 3000, 'typing to close the drawer').catch(() => {});
    const typed = await look();
    const box = await ev(() => {
      const prompt = document.querySelector('main .prompt'), r = prompt?.getBoundingClientRect();
      return { focused: document.activeElement === prompt, typed: prompt?.textContent.endsWith('x'),
        hit: !!r && prompt.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
    });
    check('typing after a press on empty drawer space leaves Prompt focused and in reach, with the drawer shut',
      shut(typed) && box.focused && box.typed && box.hit, { typed, box });
    if (box.focused && box.typed) await press('Backspace', 'Backspace', 8);

    await size(1040, 720);
    await show(3);
    const wide = await look();
    precondition('the live page shows Kept Name at 1040x720', wide.w === 1040 && wide.header === 'Kept Name', wide);
    check('control: at 1040 there is no Bots button and no backdrop drawn, and the rail is at x 0, 88 wide, as captured',
      !!wide.bots && wide.bots.width === 0 && !!wide.scrim && wide.scrim.width === 0 && near(wide.rail?.left, 0) && near(wide.rail?.width, 88) && wide.railShown, wide);

    // A tile in a list of height zero still has a rectangle inside the window. Try its middle.
    const target = () => ev(() => {
      const rail = document.querySelector('aside.rail'), f = document.activeElement;
      const r = f.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return {
        name: f.getAttribute('aria-label'), account: f.matches('aside.rail button[aria-label^="Open account menu"]'),
        x, y, hit: x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && f.contains(document.elementFromPoint(x, y)),
        room: rail.scrollHeight - rail.clientHeight,
      };
    });
    await size(320, 190);
    await until(async () => {
      const l = await look();
      return l.w === 320 && l.rail?.height === 190 && shut(l) && l.bots?.width === 36 && l.tile && l.pinned === 2 && l.header === 'Kept Name';
    }, 5000, 'the closed drawer at 320 x 190');
    await click(...centre((await look()).bots));
    await until(async () => { const l = await look(); return out(l) && l.focus === 'tile Kept Name (open)'; }, 5000, 'the drawer open on the main bot');
    await press('ArrowDown', 'ArrowDown', 40);
    await until(async () => (await look()).focus === 'tile Bot 0', 5000, 'Down to focus Bot 0');
    const pinned = await target();
    check('at 320 x 190 Down reaches Bot 0 and its middle hits the tile', pinned.name === 'Bot 0' && pinned.hit, pinned);
    for (let n = 0; n < 4 && !(await target()).account; n++) await press('Tab', 'Tab', 9);
    const foot = await target();
    check('Tab reaches Account and its middle hits the button at 320 x 190', foot.account && foot.hit, foot);
    await size(320, 340);
    await until(async () => { const l = await look(); return l.w === 320 && l.rail?.height === 340 && out(l); }, 5000, 'the open drawer at 320 x 340');
    const taller = await target();
    check('control: at 320 x 340 Account is in reach with no scrolling of the drawer', taller.account && taller.hit && taller.room === 0, taller);
    await escape();
    await until(async () => shut(await look()), 5000, 'the low drawer to close');
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
