// ⌘K opens Go to bot on the bot open before this one (Switcher.tsx `last`, Shell.tsx lastBot), so ⌘K
// then Enter goes back to it. Read on the live page with three bots, the Main Bot (`mainName`) first,
// then `first` and `second` ({name, id}). Load on `first`; control: ⌘K highlights the Main Bot, the
// first row, as bot-switcher.mjs expects. A tile press on `second`, then ⌘K highlights `first` and
// Enter opens it; one more ⌘K highlights `second`. Keys are sent as macOS sends them: ⌘ held, a key
// down with no text.
export async function switcherPrevious({ check, precondition, ev, open, base, until, wait, page, mainName, first, second }) {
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
}
