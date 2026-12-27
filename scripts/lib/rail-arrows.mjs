// The rail's bot tiles answer Up, Down, Home and End (Rail.tsx walk): with the focus on Ada's tile,
// Down focuses Bea's, Up Ada's again, Home the Main Bot's and End Bea's. Only the open bot's tile is
// a Tab stop. Control: the arrows open nothing (the page, its ?bot= and the current tile stay).
// Then Enter on Bea's tile opens her, and the focus is on her tile on the page made anew, with no preview card over her
// conversation; Up goes on to Ada's and shows Ada's card. Before, the focus was on the page's body and Up did nothing.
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
      seen: !!f?.matches(':focus-visible'),
      cards: [...document.querySelectorAll('.preview[role=dialog]')].map((c) => c.getAttribute('aria-label')),
      // The page's own frame, to tell the page made anew from the one left, which names the picked bot too while it loads.
      old: window.__railArrowsApp?.isConnected ?? null,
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

  // The focus is on the second bot's tile, its card up. Enter opens it: the whole page is made anew.
  await ev(() => { window.__railArrowsApp = document.querySelector('.app'); });
  const before = await look();
  precondition(`the keyboard is on ${second.name}'s tile with ${second.name}'s card up, ${first.name} still open`,
    named(before, second.name) && before.seen && before.old === true && before.cards.join() === `${second.name} chat preview` && before.bot === first.id, before);
  await key('Enter');
  await until(async () => { const l = await look(); return l.old === false && l.bot === second.id && l.current === second.name; }, 15000, `${second.name}'s page, made anew`).catch(() => {});
  await wait(300); // a card would come 1 ms after the focus
  const opened = await look();
  precondition(`Enter opened ${second.name} on a page made anew`, opened.old === false && opened.bot === second.id && opened.current === second.name, opened);
  check(`Enter on ${second.name}'s tile opens ${second.name} and the keyboard's focus is on that tile still, with no preview card over the conversation`,
    named(opened, second.name) && opened.seen && opened.cards.length === 0, opened);
  await key('ArrowUp');
  await until(async () => (await look()).cards.length > 0, 2000, `${first.name}'s card`).catch(() => {});
  const on = await look();
  check(`Up then walks on to ${first.name}'s tile and shows ${first.name}'s card; ${second.name} stays open`,
    named(on, first.name) && on.cards.join() === `${first.name} chat preview` && on.bot === second.id && on.old === false, on);
}
