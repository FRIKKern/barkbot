// Pinned bots can be put in the person's own order (Rail.tsx useRailOrder): Option+Up or Option+Down
// moves the focused pinned tile one place, and the order is kept in this browser by bot id.
// Read on the live page with three bots, the Main Bot first, then `first` (Ada) and `second` (Bea)
// in record order. Control: Up without Option only moves the focus and keeps the order.
// The stored order is cleared at the start and at the end, so no other rule sees it.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const KEY = 'barkbot.railOrder';

export async function railOrder({ check, precondition, ev, open, base, until, wait, page, first, second }) {
  const look = () => ev((sel) => {
    const tiles = [...document.querySelectorAll(sel)];
    const name = (t) => t?.getAttribute('aria-label').split(', ')[0] ?? null;
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      order: tiles.map(name),
      focus: tiles.includes(f) ? name(f) : null,
    };
  }, TILES);
  const focusOn = (n) => ev(([sel, n]) => [...document.querySelectorAll(sel)].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.focus(), [TILES, n]);
  const arrow = async (k, modifiers) => {
    const vk = k === 'ArrowUp' ? 38 : 40;
    if (modifiers) await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: vk, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk, modifiers });
    if (modifiers) await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 0 });
    await wait(200);
  };
  const cmd2 = async () => {
    const d = { key: '2', code: 'Digit2', windowsVirtualKeyCode: 50 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...d, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...d, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const openFirst = async () => {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const l = await look(); return l.bot === first.id && l.order.length === 3; }, 15000, `${first.name}'s page with three bots`).catch(() => {});
    await wait(300);
    return look();
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const recorded = ['BarkBot', first.name, second.name], moved = ['BarkBot', second.name, first.name];

  await openFirst(); await ev((k) => localStorage.removeItem(k), KEY);
  const start = await openFirst();
  precondition(`the live page is on ${first.name} with the rail in record order, BarkBot, ${first.name}, ${second.name}, and no kept order`, same(start.order, recorded), start);

  await focusOn(second.name);
  await arrow('ArrowUp', 0);
  const plain = await look();
  check(`control: with ${second.name}'s tile focused, Up without Option only moves the focus to ${first.name}'s and keeps the order`,
    plain.focus === first.name && same(plain.order, recorded), plain);

  await focusOn(second.name);
  await arrow('ArrowUp', 1);
  const up = await look();
  check(`with ${second.name}'s tile focused, Option+Up gives the order BarkBot, ${second.name}, ${first.name}, and the focus stays on ${second.name}'s tile`,
    same(up.order, moved) && up.focus === second.name, up);

  await cmd2();
  await until(async () => (await look()).bot === second.id, 10000, `⌘2 to open ${second.name}`).catch(() => {});
  await wait(300);
  const went = await look();
  check(`⌘2 follows the shown order and opens ${second.name}`, went.bot === second.id, went);

  const again = await openFirst();
  check(`after a reload the order is kept: BarkBot, ${second.name}, ${first.name}`, same(again.order, moved), again);

  await ev((k) => localStorage.removeItem(k), KEY);
  const cleared = await openFirst();
  check(`with the kept order cleared, the rail is back in record order`, same(cleared.order, recorded), cleared);
}
