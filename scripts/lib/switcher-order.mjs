// ⌘K's Go to bot (Switcher.tsx) lists the bots in the rail's own order (chat/railOrder.ts), and Tab or
// Shift+Tab keeps the focus in its box. Control: before any move, the rail tiles and the rows both read
// the record order. Then with `second`'s tile focused, Option+Up moves it above `first`, and ⌘K's rows
// read as the tiles do. Before, the rows kept the record order and Tab walked out into the rail.
// Read on the live page with three bots: the Main Bot (`mainName`), then `first` and `second` ({name, id}).
// The kept order (localStorage barkbot.railOrder) is cleared before and after.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const BOX = '[role=dialog][aria-label="Go to bot"]';
const KEY = 'barkbot.railOrder';
const ALT = { key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const CTRL = { key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 };
const F = { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70 };
const SHIFT = { key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 };
const UP = { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 };
const K = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
const ESC = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };

export async function switcherOrder({ check, precondition, ev, open, base, until, wait, page, mainName, first, second }) {
  const send = (type, k, modifiers = 0) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const chord = async (mod, bit, k) => { await send('rawKeyDown', mod, bit); await send('rawKeyDown', k, bit); await send('keyUp', k, bit); await send('keyUp', mod, 0); await wait(200); };
  const press = async (k) => { await send('rawKeyDown', k); await send('keyUp', k); await wait(200); };
  const look = () => ev(([tiles, box]) => {
    const name = (t) => t?.getAttribute('aria-label').split(', ')[0] ?? null;
    const b = document.querySelector(box);
    return {
      tiles: [...document.querySelectorAll(tiles)].map(name),
      box: !!b,
      find: !!document.querySelector('.find-bar'),
      rows: b ? [...b.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [],
      inBox: !!b && b.contains(document.activeElement),
      focus: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? null,
    };
  }, [TILES, BOX]);
  const focusOn = (n) => ev(([sel, n]) => [...document.querySelectorAll(sel)].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.focus(), [TILES, n]);
  const openBox = async () => {
    await chord(CMD, 4, K);
    await until(async () => (await look()).inBox, 5000, 'the Go to bot field').catch(() => {});
    return look();
  };
  const was = [mainName, first.name, second.name].join();
  const moved = [mainName, second.name, first.name].join();

  try {
    await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await look()).tiles.length === 3, 15000, 'three bot tiles').catch(() => {});
    await wait(300);
    const start = await look();
    precondition(`the live rail reads ${was} and no Go to bot box is open`, start.tiles.join() === was && !start.box, start);

    // Control: before any move, the rail and the rows both read the record order.
    const before = await openBox();
    check(`control: before any move ⌘K's rows read ${was}, as the rail tiles do`, before.rows.join() === was && before.tiles.join() === was, before);
    await press(ESC);

    await focusOn(second.name);
    await chord(ALT, 1, UP);
    const up = await look();
    precondition(`Option+Up on ${second.name}'s tile gives the rail ${moved}`, up.tiles.join() === moved && !up.box, up);

    await ev(() => { window.__beforeBox = document.activeElement; });
    const after = await openBox();
    check(`after the move ⌘K's rows read ${moved}, the rail tiles' order`, after.rows.join() === moved && after.tiles.join() === moved, after);

    await press(TAB);
    const tab = await look();
    await send('rawKeyDown', SHIFT, 8); await press({ ...TAB, modifiers: 8 }); await send('keyUp', SHIFT, 0); await wait(200);
    const back = await look();
    check('Tab and then Shift+Tab keep the focus inside the open Go to bot box', tab.box && tab.inBox && back.box && back.inBox, { tab, back });
    const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
    const find = () => chord(mac ? CMD : CTRL, mac ? 4 : 2, F);
    await find();
    const over = await look();
    check('the Find key leaves focus in Go to bot and opens no bar behind it', over.inBox && !over.find, over);
    await press(ESC);
    const closed = await look();
    check('one Escape closes Go to bot and returns focus to the same control',
      !closed.box && !closed.find && await ev(() => document.activeElement === window.__beforeBox), { up, closed });
    await find();
    const plain = await look();
    check('control: the same key opens Find with Go to bot closed', !plain.box && plain.find, plain);
    await press(ESC);
  } finally {
    await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
  }
}
