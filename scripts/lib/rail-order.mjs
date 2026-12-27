// A pinned bot moves up or down the rail with Option+Up or Option+Down (Rail.tsx walk, chat/railOrder.ts):
// with `second`'s tile focused, Option+Up gives the Main Bot, `second`, `first`; the focus stays on
// `second`'s tile, ⌘2 then opens `second`, and a reload keeps the order. Control: Up without Option
// only moves the focus and keeps the order. Before, the rail showed the bots in record order only.
// A move made in another window (a frame of the same address writes the order; the browser tells this page) is drawn here at
// once, with no reload and the focus where it was, and a move here goes on from it. Before, this page kept its old order.
// Read on the live page with three bots: the Main Bot (`mainName`) first, then `first` and `second`
// ({name, id}). The kept order (localStorage barkbot.railOrder) is cleared before and after.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const KEY = 'barkbot.railOrder';
const ALT = { key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const UP = { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 };

export async function railOrder({ check, precondition, ev, open, reload, base, until, wait, key, page, mainName, first, second }) {
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const chord = async (mod, bit, k) => { await send('rawKeyDown', mod, bit); await send('rawKeyDown', k, bit); await send('keyUp', k, bit); await send('keyUp', mod, 0); await wait(200); };
  const look = () => ev(([sel]) => {
    const tiles = [...document.querySelectorAll(sel)];
    const name = (t) => t?.getAttribute('aria-label').split(', ')[0] ?? null;
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      names: tiles.map(name),
      focus: tiles.includes(f) ? name(f) : null,
      current: name(tiles.find((t) => t.getAttribute('aria-current') === 'page')),
      said: document.querySelector('.rail-said')?.textContent.trim() ?? null,
    };
  }, [TILES]);
  const focusOn = (n) => ev(([sel, n]) => [...document.querySelectorAll(sel)].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.focus(), [TILES, n]);
  const was = [mainName, first.name, second.name].join();
  const moved = [mainName, second.name, first.name].join();

  try {
    await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await look()).names.length === 3, 15000, 'three bot tiles').catch(() => {});
    await wait(300);
    await focusOn(second.name);
    const start = await look();
    precondition(`the live rail reads ${was} with the focus on ${second.name}'s tile`, start.names.join() === was && start.focus === second.name && start.bot === first.id, start);

    await key('ArrowUp'); await wait(200);
    const plain = await look();
    check(`control: Up without Option only moves the focus to ${first.name}'s tile and keeps the order ${was}`, plain.focus === first.name && plain.names.join() === was, plain);

    await focusOn(second.name);
    await chord(ALT, 1, UP);
    const up = await look();
    check(`with ${second.name}'s tile focused, Option+Up gives the order ${moved}, the focus stays on ${second.name}'s tile and the page says where it went`,
      up.names.join() === moved && up.focus === second.name && up.bot === first.id && up.said === `${second.name} moved to 1 of 2 in Pinned Bots`, up);

    await chord(CMD, 4, { key: '2', code: 'Digit2', windowsVirtualKeyCode: 50 });
    await until(async () => (await look()).bot === second.id, 5000, `⌘2 to open ${second.name}`).catch(() => {});
    const cmd = await look();
    check(`⌘2 then opens ${second.name}, the bot now second in the rail`, cmd.bot === second.id && cmd.current === second.name, cmd);

    await reload();
    await until(async () => (await look()).names.length === 3, 15000, 'three bot tiles after the reload').catch(() => {});
    const kept = await look();
    check(`after a reload the rail still reads ${moved}`, kept.names.join() === moved, kept);

    // Another window moves them back. The page counts what the browser tells it, and is marked, so a reload would show.
    await focusOn(second.name);
    await ev(([k, ids]) => {
      window.__orderHeard = 0;
      window.addEventListener('storage', (e) => { if (e.key === k) window.__orderHeard++; });
      const other = document.createElement('iframe');
      other.hidden = true;
      document.body.append(other);
      other.contentWindow.localStorage.setItem(k, JSON.stringify(ids));
      window.__orderOther = other;
    }, [KEY, [first.id, second.id]]);
    await until(async () => (await ev(() => window.__orderHeard)) > 0, 3000, 'the storage event').catch(() => {});
    await wait(200);
    const heard = await ev((k) => { window.__orderOther?.remove(); return { times: window.__orderHeard ?? null, kept: localStorage.getItem(k) }; }, KEY);
    precondition('the browser told this page once that another window wrote the order, and no reload came', heard.times === 1 && heard.kept === JSON.stringify([first.id, second.id]), heard);
    const told = await look();
    check(`moved in another window, the bots read ${was} here too, at once, and the focus stays on ${second.name}'s tile`, told.names.join() === was && told.focus === second.name, told);
    await chord(ALT, 1, UP);
    const after = { ...(await look()), kept: await ev((k) => localStorage.getItem(k), KEY) };
    check(`Option+Up here then goes on from the other window's order: ${moved}, and that is kept`, after.names.join() === moved && after.focus === second.name && after.kept === JSON.stringify([second.id, first.id]), after);
  } finally {
    await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
  }
}
