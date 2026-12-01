// Pinned bots reorder (Rail.tsx move, useKeptOrder): with Bea's tile focused, Option+Up gives the
// order BarkBot, Bea, Ada, the focus stays on Bea, ⌘2 then opens Bea, and a reload keeps the order.
// Control: Up without Option only moves the focus and keeps the order. Read on the live page with
// three bots: the Main Bot first, then `first` and `second` ({name, id}). Clears its stored order.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const ORDER_KEY = 'barkbot.rail.order';

export async function railOrder({ check, precondition, ev, open, base, until, wait, page, first, second }) {
  const look = () => ev((sel) => {
    const tiles = [...document.querySelectorAll(sel)];
    const name = (t) => t?.getAttribute('aria-label').split(', ')[0] ?? null;
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      order: tiles.map(name),
      focus: tiles.includes(f) ? name(f) : null,
      said: document.querySelector('.rail-said')?.textContent ?? null,
    };
  }, TILES);
  const arrow = async (k, alt) => {
    const vk = k === 'ArrowUp' ? 38 : 40, modifiers = alt ? 1 : 0;
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: vk, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk, modifiers });
    await wait(200);
  };
  const cmd2 = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: '2', code: 'Digit2', windowsVirtualKeyCode: 50, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '2', code: 'Digit2', windowsVirtualKeyCode: 50, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const focusOn = (n) => ev(([sel, n]) => [...document.querySelectorAll(sel)].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.focus(), [TILES, n]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const clear = () => ev((k) => { try { localStorage.removeItem(k); } catch {} }, ORDER_KEY);

  try {
    await open(`${base}/?bot=${first.id}`);
    await clear();
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await look()).order.length === 3, 15000, `${first.name}'s page with three bots`).catch(() => {});
    await wait(300);
    const start = await look();
    const main = start.order[0];
    precondition(`the live page is on ${first.name} with three bots in record order: the Main Bot, ${first.name}, ${second.name}`,
      start.bot === first.id && same(start.order.slice(1), [first.name, second.name]), start);

    // Control: Up without Option only moves the focus.
    await focusOn(second.name); await wait(100);
    await arrow('ArrowUp', false);
    const plain = await look();
    check(`control: Up without Option on ${second.name}'s tile focuses ${first.name}'s and keeps the order`,
      plain.focus === first.name && same(plain.order, start.order), plain);

    await focusOn(second.name); await wait(100);
    await arrow('ArrowUp', true);
    const moved = await look();
    check(`Option+Up on ${second.name}'s tile gives ${main}, ${second.name}, ${first.name}, the focus stays on ${second.name} and a line says her new place`,
      same(moved.order, [main, second.name, first.name]) && moved.focus === second.name && !!moved.said?.startsWith(`${second.name}, place 1 of 2`), moved);

    await cmd2();
    await until(async () => (await look()).bot === second.id, 10000, `⌘2 to open ${second.name}`).catch(() => {});
    const went = await look();
    check(`⌘2 follows the shown order and opens ${second.name}`, went.bot === second.id, went);

    await open(`${base}/?bot=${first.id}`);
    await until(async () => same((await look()).order, [main, second.name, first.name]), 15000, 'the kept order after a reload').catch(() => {});
    const back = await look();
    check(`after a reload the order is kept: ${main}, ${second.name}, ${first.name}`, same(back.order, [main, second.name, first.name]), back);
  } finally {
    await clear().catch(() => {});
    await open(`${base}/?bot=${first.id}`).catch(() => {});
  }
}
