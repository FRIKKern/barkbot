// The rail's bot tiles answer Up, Down, Home and End (Rail.tsx walk): with the focus on Ada's tile,
// Down focuses Bea's, Up Ada's again, Home the Main Bot's and End Bea's. Only the open bot's tile is
// a Tab stop. Control: the arrows open nothing (the page, its ?bot= and the current tile stay).
// Read on the live page with three bots: the Main Bot first, then `first` and `second` ({name, id}).
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';

export async function railArrows({ check, precondition, ev, open, base, until, wait, key, first, second }) {
  const look = () => ev((sel) => {
    const tiles = [...document.querySelectorAll(sel)];
    const name = (t) => t?.getAttribute('aria-label').split(', ')[0] ?? null;
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      current: name(tiles.find((t) => t.getAttribute('aria-current') === 'page')),
      focus: tiles.includes(f) ? f.getAttribute('aria-label') : null,
      main: tiles[0]?.closest('.rail-main') ? tiles[0].getAttribute('aria-label') : null,
      stops: tiles.filter((t) => t.tabIndex === 0).map(name),
      tiles: tiles.length,
    };
  }, TILES);
  const named = (l, n) => l.focus?.split(', ')[0] === n;

  await open(`${base}/?bot=${first.id}`);
  await until(async () => { const l = await look(); return l.bot === first.id && l.current === first.name && l.tiles === 3; }, 15000, `${first.name}'s page with three bots`).catch(() => {});
  await wait(300);
  await ev(([sel, n]) => [...document.querySelectorAll(sel)].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.focus(), [TILES, first.name]);
  const start = await look();
  precondition(`the live page is on ${first.name} with three bots and the focus on ${first.name}'s tile`, start.bot === first.id && start.tiles === 3 && named(start, first.name) && !!start.main, start);
  check(`only one bot tile is a Tab stop, ${first.name}'s, the open bot's`, JSON.stringify(start.stops) === JSON.stringify([first.name]), start);

  await key('ArrowDown'); await wait(200);
  const down = await look();
  await key('ArrowUp'); await wait(200);
  const up = await look();
  check(`with the focus on ${first.name}'s tile, Down focuses ${second.name}'s and Up focuses ${first.name}'s again`, named(down, second.name) && named(up, first.name), { down, up });

  await key('Home'); await wait(200);
  const home = await look();
  await key('End'); await wait(200);
  const end = await look();
  await key('ArrowDown'); await wait(200);
  const past = await look();
  check(`Home focuses the Main Bot's tile, End ${second.name}'s, and Down on the last tile stays there (no wrap)`,
    home.focus === home.main && named(end, second.name) && named(past, second.name), { home, end, past });

  await wait(500);
  const after = await look();
  check(`control: the arrows open nothing (the page, its ?bot= and the current tile stay ${first.name}'s)`,
    after.bot === first.id && after.current === first.name && JSON.stringify(after.stops) === JSON.stringify([first.name]), after);
}
