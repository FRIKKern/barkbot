// ⌘K opens Go to bot on the bot open before this one (Switcher.tsx `last`, Shell.tsx lastBot), so ⌘K
// then Enter goes back to it. Read on the live page with three bots, the Main Bot (`mainName`) first,
// then `first` and `second` ({name, id}). Load on `first`; control: ⌘K highlights the Main Bot, the
// first row, as bot-switcher.mjs expects. A tile press on `second`, then ⌘K highlights `first` and
// Enter opens it; one more ⌘K highlights `second`. Keys are sent as macOS sends them: ⌘ held, a key
// down with no text.
// Then the two ways it opened another bot than was meant: after the browser's Back, and over a mouse that lies still.
// Last, the wheel turned over the list with the mouse still: the row that comes in under it is lit, and Up then keeps its own,
// also while a trackpad rolls on.
export async function switcherPrevious(args) {
  const { check, precondition, ev, open, base, until, wait, page, mainName, first, second } = args;
  const state = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      box: !!box,
      rows: box ? [...box.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [],
      lit: box?.querySelector('[role=option][aria-selected=true]')?.textContent.trim() ?? null,
      inBox: !!box && box.contains(document.activeElement),
    };
  });
  const K = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
  const cmdK = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...K, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const press = async (key, code, vk) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  };
  const boxOpen = async () => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await cmdK();
    await until(async () => (await state()).inBox, 5000, 'the Go to bot field').catch(() => {});
    await wait(200);
    return state();
  };
  const shut = async () => {
    await press('Escape', 'Escape', 27);
    await until(async () => !(await state()).box, 5000, 'the Go to bot box to close').catch(() => {});
  };
  const onBot = async (b) => {
    await until(async () => (await state()).bot === b.id, 10000, `${b.name}'s ?bot=`).catch(() => {});
    await until(async () => (await state()).header === b.name, 10000, `${b.name}'s header`).catch(() => {});
    await wait(300);
    return state();
  };
  const all = JSON.stringify([mainName, first.name, second.name]);

  await open(`${base}/?bot=${first.id}`);
  const start = await onBot(first);
  precondition(`the live page is on ${first.name} and no Go to bot box is open`, start.bot === first.id && !start.box, start);

  // Control: with no pick since the load, ⌘K highlights the first row, the Main Bot.
  const fresh = await boxOpen();
  check(`control: the first ⌘K after a load lists ${mainName}, ${first.name}, ${second.name} with ${mainName} highlighted`,
    JSON.stringify(fresh.rows) === all && fresh.lit === mainName && fresh.inBox, fresh);
  await shut();

  // A tile press on `second`: the bot open before it is `first`.
  await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  const there = await onBot(second);
  precondition(`a press on ${second.name}'s tile opens ${second.name}`, there.bot === second.id && there.header === second.name && !there.box, there);

  const back = await boxOpen();
  check(`after picking ${second.name} from ${first.name}, ⌘K lists every bot with ${first.name} highlighted`,
    JSON.stringify(back.rows) === all && back.lit === first.name && back.inBox, back);
  await press('Enter', 'Enter', 13);
  const went = await onBot(first);
  check(`Enter then opens ${first.name}: the box is gone, the page is on its ?bot= and the header names it`, !went.box && went.bot === first.id && went.header === first.name, went);

  // And back again: the bot open before `first` is now `second`.
  const again = await boxOpen();
  check(`one more ⌘K, now on ${first.name}, highlights ${second.name}`, again.lit === second.name && again.inBox, again);
  await shut();

  // By the browser's Back, not by a pick in the page: the bot open before `second` is now `first`. Before, it was `second` itself.
  await ev(() => history.back());
  const by = await onBot(second);
  precondition(`Back opens ${second.name}`, by.bot === second.id && by.header === second.name && !by.box, by);
  const came = await boxOpen();
  check(`after Back to ${second.name}, ⌘K highlights ${first.name}, the bot that was open`, came.lit === first.name && came.inBox, came);

  // A mouse that lies still where the box comes up takes no row: Enter would open the bot that came to lie under it. The page
  // says itself that the row is under the mouse (:hover), or the check would pass with no mouse there at all.
  const row = () => ev((n) => {
    const o = [...document.querySelectorAll('.switcher [role=option]')].find((x) => x.textContent.trim() === n), r = o?.getBoundingClientRect();
    return r ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), under: o.matches(':hover') } : null;
  }, mainName);
  const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const spot = await row();
  await shut();
  try {
    await mouse(spot.x + 40, spot.y);
    await mouse(spot.x, spot.y);
    await wait(100);
    await boxOpen();
    await until(async () => (await row())?.under, 3000, `${mainName}'s row under the mouse`).catch(() => {});
    const still = { ...(await state()), row: await row() };
    precondition(`the box is open with ${mainName}'s row under the mouse`, still.inBox && still.row?.under === true, still);
    check(`⌘K over a mouse that lies still on ${mainName}'s row highlights ${first.name}`, still.lit === first.name, still);
    await mouse(spot.x + 3, spot.y);
    await until(async () => (await state()).lit === mainName, 3000, `${mainName} to light up`).catch(() => {});
    const moved = await state();
    check(`control: the mouse moved by hand on ${mainName}'s row highlights it`, moved.lit === mainName, moved);

    // The list made two rows tall, so three bots scroll, and the mouse left on the middle row. From here on it lies still.
    const rolled = () => ev(() => {
      const l = document.querySelector('.switcher-list'), under = [...(l?.querySelectorAll('[role=option]') ?? [])].find((o) => o.matches(':hover'));
      return { lit: l?.querySelector('[aria-selected=true]')?.textContent.trim() ?? null, under: under?.textContent.trim() ?? null, top: l?.scrollTop ?? null, room: l ? l.scrollHeight - l.clientHeight : 0 };
    });
    const middle = await ev((n) => {
      const l = document.querySelector('.switcher-list'), o = [...l.querySelectorAll('[role=option]')].find((x) => x.textContent.trim() === n), r = o.getBoundingClientRect();
      l.style.maxHeight = `${2 * r.height + 8}px`;
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }, first.name);
    await mouse(middle.x, middle.y);
    await until(async () => (await rolled()).lit === first.name, 3000, `${first.name} to light up`).catch(() => {});
    const rest = await rolled();
    precondition(`the list is at its top with room to scroll, the mouse on ${first.name}'s row`, rest.top === 0 && rest.room > 8 && rest.under === first.name && rest.lit === first.name, rest);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...middle, deltaX: 0, deltaY: 300 });
    await until(async () => { const r = await rolled(); return r.top > 0 && r.under === second.name; }, 3000, `${second.name}'s row under the mouse`).catch(() => {});
    await wait(200);
    const turned = await rolled();
    precondition(`the wheel brought ${second.name}'s row in under the mouse`, turned.top > 0 && turned.under === second.name, turned);
    check(`the wheel turned over the list, the mouse still, highlights ${second.name}, the row that came in under it`, turned.lit === second.name, turned);
    await press('ArrowUp', 'ArrowUp', 38);
    await press('ArrowUp', 'ArrowUp', 38);
    await until(async () => (await rolled()).under === first.name, 3000, `${first.name}'s row under the mouse again`).catch(() => {});
    await wait(200);
    const upped = await rolled();
    precondition(`Up twice scrolled the list back, ${first.name}'s row under the mouse`, upped.top < turned.top && upped.under === first.name, upped);
    check(`Up twice then highlights ${mainName} and keeps it, whatever row the mouse lies on`, upped.lit === mainName, upped);

    // A trackpad rolls on after the fingers left it: here each key is followed at once by one more turn, 20 ms after the last by
    // its own stamp. (Sent by the page, so it scrolls nothing itself.) The key still ends it, or Enter would open the row under the mouse.
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...middle, deltaX: 0, deltaY: 300 });
    await until(async () => (await rolled()).lit === second.name, 3000, `${second.name} to light up again`).catch(() => {});
    await wait(200);
    const more = await rolled();
    precondition(`the wheel turned once more, after a rest, lights ${second.name} again`, more.top > 0 && more.under === second.name && more.lit === second.name, more);
    await ev(() => {
      const list = document.querySelector('.switcher-list');
      let at = performance.now();
      window.rolledOn = 0;
      window.rollOn = () => {
        const turn = new WheelEvent('wheel', { bubbles: true, deltaY: 1 });
        Object.defineProperty(turn, 'timeStamp', { value: (at += 20) });
        list.dispatchEvent(turn);
        window.rolledOn += 1;
      };
      window.rollOn();
      window.addEventListener('keydown', window.rollOn);
    });
    await press('ArrowUp', 'ArrowUp', 38);
    await press('ArrowUp', 'ArrowUp', 38);
    await until(async () => (await rolled()).under === first.name, 3000, `${first.name}'s row under the mouse once more`).catch(() => {});
    await wait(200);
    const kept = { ...(await rolled()), turns: await ev(() => (window.removeEventListener('keydown', window.rollOn), window.rolledOn)) };
    precondition(`Up twice scrolled the list back while the wheel rolled on, ${first.name}'s row under the mouse`, kept.turns === 3 && kept.top < more.top && kept.under === first.name, kept);
    check(`Up twice while the wheel rolls on highlights ${mainName} and keeps it`, kept.lit === mainName, kept);
    await shut();
  } finally {
    await mouse(1, 1);
  }

  const bo = { ...second, name: 'Bo' }, cy = { id: crypto.randomUUID(), name: 'Cy' };
  await refusedPick(args, [first, bo, cy], async (refuse) => {
    await refuse();
    const here = await state();
    precondition('back on Bo before Command K', here.bot === bo.id && here.header === 'Bo' && !here.box, here);
    await cmdK();
    await until(async () => (await state()).inBox, 5000, 'Go to bot after the refusal');
    const box = await state();
    precondition('the field has focus and all four bots are there', box.inBox && box.rows.length === 4 &&
      [mainName, first.name, 'Bo', 'Cy'].every((n) => box.rows.includes(n)) && !!box.lit, box);
    check('after the pick of Cy falls through, Go to bot highlights Ada', box.lit === first.name, box);
    await press('Enter', 'Enter', 13);
    await until(async () => {
      const s = await state();
      return !s.box && [first, cy].some((b) => s.bot === b.id && s.header === b.name);
    }, 10000, 'the highlighted bot to open');
    const there = await state();
    check('Enter opens Ada, the bot before Bo', there.bot === first.id && there.header === first.name && !there.box, there);
  });
}

// The last pick waits on the first message to the bot before it. Refuse the actual request
// once the rule has seen the pick, without racing the page's six-second hold.
export async function refusedPick({ stub, open, base, ev, until, page, precondition }, bots, run) {
  const { prefs, failCreate } = stub, url = await ev(() => location.href);
  const from = bots.at(-2), to = bots.at(-1), words = 'first message to ' + from.name;
  const showing = (bot, opening = false) => ev(([b, held, id]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return new URLSearchParams(location.search).get('bot') === (held ? id : b.id) &&
      document.querySelector('.bot-pill [role=heading]')?.textContent.trim() === b.name &&
      p?.dataset.bot === b.id && !!p.closest('.composer-opening') === held;
  }, [bot, opening, from.id]);
  const pick = async (bot) => {
    const picked = await ev((name) => {
      const tile = [...document.querySelectorAll('.rail-tile')].find((t) => t.ariaLabel?.split(', ')[0] === name);
      if (!tile || tile.hasAttribute('aria-current')) return false;
      tile.click();
      return true;
    }, bot.name);
    precondition('picked another tile: ' + bot.name, picked, bot);
  };
  let release;
  try {
    stub.prefs = new Map(prefs);
    const ids = new Set(prefs.get('barkbot.bots').ids);
    for (const bot of bots) {
      ids.add(bot.id);
      stub.prefs.set('barkbot.bot.' + bot.id, { ...prefs.get('barkbot.bot.' + bots[0].id), name: bot.name, colour: bot.colour ?? 'Green', session_id: null });
    }
    stub.prefs.set('barkbot.bots', { ids: [...ids] });
    await open(base + '/?bot=' + bots[0].id);
    await until(() => showing(bots[0]), 10000, 'Ada open');
    if (from !== bots[0]) await pick(from);
    await until(() => showing(from), 10000, from.name + ' open');
    const empty = await ev(() => {
      const p = document.querySelector('.convo .prompt');
      p.focus();
      return document.activeElement === p && !p.innerText.trim();
    });
    precondition('empty Prompt on ' + from.name, empty, from);
    await page.send('Input.insertText', { text: words });
    stub.failCreate = (fail) => { release = fail; };
    const send = '.convo button[aria-label="Send message"]';
    await until(() => ev(([s, w]) => !!document.querySelector(s) && document.querySelector('.convo .prompt').innerText.trim() === w, [send, words]), 3000, 'the first message ready');
    await ev((s) => document.querySelector(s).click(), send);
    await until(() => !!release, 5000, 'the request to open a conversation');
    precondition('the opening is held on ' + from.name, await showing(from), from);
    await pick(to);
    await until(() => showing(to, true), 3000, to.name + ' shown while the page waits');
    await run(async () => {
      precondition('still showing ' + to.name + ' before refusal', !!release && await showing(to, true), to);
      release();
      release = null;
      await until(async () => await showing(from) && await ev((w) =>
        document.querySelector('.convo .prompt').innerText.trim() === w &&
        /could not make it/.test(document.querySelector('.composer-refused')?.textContent), words), 5000, from.name + ' back with the refused message');
    });
  } finally {
    release?.();
    Object.assign(stub, { prefs, failCreate });
    await open(url);
  }
}
