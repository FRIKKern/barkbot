// A bot's hover preview says when its last message was written, and says Working while its turn
// runs (tips.tsx Preview, chat/when.ts agoWord, chat/previews.ts lastMessage's `at`). Before, the
// card showed only the last line, so a reply from last week and one from a minute ago looked the
// same, and a bot mid-turn showed its previous reply as if it were current.
// The time goes with that message: a card that reads Working... or Waiting for you has none. Before, a
// question just asked had "5 min ago", or "Yesterday", over it: the time of the bot's older message.
// `first` is opened; `second`'s stored rows (its line `line`) are stamped 5 min 10 s before now, so
// the page's first preview read brings that time. Then the fleet stream says `second` is working,
// idle, blocked, idle. Red before: the two checks that want no time. Controls, the same before and
// after: at each idle the line has its time, read by the same `card` that finds none in between.
export async function previewWhen({ check, precondition, ev, open, base, mouse, until, tileOf, live, flip, stub, first, second }) {
  const card = () => ev(() => { const c = document.querySelector('.preview'); return c ? { name: c.querySelector('.preview-name')?.textContent ?? null, when: c.querySelector('.preview-when')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null } : null; });
  // Null once `ready` holds, else what did not come. Every check and precondition asks that it is null.
  const late = (ready, ms, what) => until(ready, ms, what).then(() => null, (e) => e.message);
  const leave = async () => mouse('mouseMoved', ...(await ev(() => [innerWidth - 40, innerHeight / 2])));
  const stamped = new Date(Date.now() - 310000).toISOString();
  const word = () => `${Math.floor((Date.now() - Date.parse(stamped)) / 60000)} min ago`;
  // The pointer comes to `second`'s tile from a place where no card shows. `words`: what the time may read, from just
  // before the pointer came to just after the card was read, as a slow run can pass into the next minute.
  const hover = async (ready) => {
    await leave();
    const over = await late(async () => (await card()) === null, 5000, 'no card with the pointer away');
    const at = await tileOf(second.name);
    precondition(`no card shows, and ${second.name}'s tile is there to point at`, !over && !!at, { over, at });
    const from = word();
    await mouse('mouseMoved', ...at);
    const missing = await late(async () => ready(await card()), 8000, `${second.name}'s preview card`);
    return { late: missing, card: await card(), words: [from, word()] };
  };
  // What the tile says of `second`, in the fleet stream's words; null with no tile.
  const state = async () => {
    const said = (await live()).tiles.map((t) => t.split(', ')).find((t) => t[0] === second.name);
    return !said ? null : said.includes('Waiting for you') ? 'blocked' : said.includes('Working') ? 'working' : 'idle';
  };
  const turn = async (from, to) => {
    const was = await state();
    precondition(`${second.name}'s tile says ${from} right before the stream says ${to}`, was === from, { was });
    flip(second.session, to);
    const missing = await late(async () => (await state()) === to, 5000, `${second.name}'s tile to say ${to}`);
    precondition(`${second.name}'s tile says ${to}`, !missing, { missing });
  };
  const shows = (h, line) => !h.late && h.card?.name === second.name && h.card.line === line;
  const timed = (h) => shows(h, second.line) && h.words.includes(h.card.when);
  const itsLine = (c) => c?.line === second.line && !!c.when;

  const kept = stub.rowsBy.get(second.session) ?? [], before = stub.stateBy.get(second.session);
  try {
    stub.rowsBy.set(second.session, kept.map((r) => ({ ...r, inserted_at: stamped })));
    await open(`${base}/?bot=${first.id}`);
    const missing = await late(async () => (await live()).header === first.name && (await state()) === 'idle', 15000, `${first.name}'s page with ${second.name} idle`);
    precondition(`${first.name} is open and ${second.name} is not working`, !missing, { missing, ...(await live()) });
    const idle = await hover((c) => c?.name === second.name && !!c.line && !!c.when);
    check(`a stored last row inserted 5 minutes before now shows 5 min ago in ${second.name}'s tile's preview, after its name, over its line`,
      shows(idle, second.line) && idle.card.when === '5 min ago', { ...idle, stamped });

    await turn('idle', 'working');
    const busy = await hover((c) => c?.line === 'Working...');
    check(`with ${second.name} working, its preview reads Working... in place of its last line`, shows(busy, 'Working...'), busy);
    check(`with ${second.name} working, no time stands over Working... (its last line had one right before)`, timed(idle) && shows(busy, 'Working...') && busy.card.when === null, { idle, busy });
    await turn('working', 'idle');
    const back = await hover(itsLine);
    check(`control: ${second.name} idle again, its preview shows its line, not Working...`, shows(back, second.line), back);
    check(`control: ${second.name} idle again, its line has its time again`, timed(back), back);

    await turn('idle', 'blocked');
    const asks = await hover((c) => c?.line === 'Waiting for you');
    check(`with ${second.name} stopped on a question, no time stands over Waiting for you (its last line had one right before)`, timed(back) && shows(asks, 'Waiting for you') && asks.card.when === null, { back, asks });
    await turn('blocked', 'idle');
    const after = await hover(itsLine);
    check(`control: ${second.name} no longer waiting, its line has its time again`, timed(after), after);
  } finally {
    stub.rowsBy.set(second.session, kept);
    flip(second.session, before ?? 'idle');
    await leave();
  }
}
