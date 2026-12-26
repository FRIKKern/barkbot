// A bot's hover preview holds its name and its last words and nothing else (tips.tsx Preview), as Grok Bot 1.11.1's:
// no time ("5 min ago" stood after the name), and no hole where it stood: the card is as high as before, 60 for one
// line, and the name has the head's whole width. The time is still known: a screen reader hears it of the tile
// (tile-description.mjs). While the bot's turn runs the card says Working: before that it showed the previous reply as
// if it were current.
// `first` is opened; `second`'s stored rows (its line `line`) are stamped 5 min 10 s before now, so
// the page's first preview read brings that time. Then the fleet stream says `second` is working
// (its card reads Working...), then idle (control: its line again).
export async function previewWhen({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, flip, stub, first, second }) {
  const card = () => ev(() => {
    const c = document.querySelector('.preview');
    if (!c) return null;
    const head = c.querySelector('.preview-head'), name = c.querySelector('.preview-name'), line = c.querySelector('.preview-line');
    const h = head.getBoundingClientRect(), n = name.getBoundingClientRect();
    // `room`: how wide the name may be before it is cut: from where it begins to the head's end, less what stands after it.
    const after = [...head.children].slice([...head.children].indexOf(name) + 1).reduce((w, e) => w + e.getBoundingClientRect().width, 0);
    // `full`: how wide a name longer than the card is really drawn, tried with such a name in Bea's place for one moment.
    const words = name.firstChild, kept = words.data;
    words.data = 'a very long name '.repeat(12);
    const drawn = getComputedStyle(name), full = { width: Math.round(name.getBoundingClientRect().width * 10) / 10, cut: name.scrollWidth > name.clientWidth, dots: drawn.textOverflow === 'ellipsis' && drawn.whiteSpace === 'nowrap' && drawn.overflowX === 'hidden' };
    words.data = kept;
    return { full, name: name.textContent, line: line?.textContent ?? null, all: c.textContent, height: Math.round(c.getBoundingClientRect().height * 10) / 10, room: Math.round((h.right - n.left - after) * 10) / 10 };
  });
  const said = () => ev((n) => [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.getAttribute('aria-description') ?? null, second.name);
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hoverOn = async (n, ready) => {
    await away();
    const at = await tileOf(n);
    if (!at) return { tile: false };
    await mouse('mouseMoved', ...at);
    await until(async () => ready(await card()), 8000, `${n}'s preview card`).catch(() => {});
    return { tile: true, card: await card() };
  };
  const working = async () => (await live()).tiles.some((t) => t.split(', ')[0] === second.name && t.endsWith(', Working'));
  const kept = stub.rowsBy.get(second.session) ?? [];
  const stamped = new Date(Date.now() - 310000).toISOString();
  stub.rowsBy.set(second.session, kept.map((r) => ({ ...r, inserted_at: stamped })));
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await until(async () => (await said()) === `${second.line}, 5 min ago`, 8000, `the time of ${second.name}'s line`).catch(() => {});
  precondition(`${first.name} is open, ${second.name} is not working, and the page knows that its line came 5 min ago`, (await live()).header === first.name && !(await working()) && (await said()) === `${second.line}, 5 min ago`, { ...(await live()), said: await said(), stamped });
  const idle = await hoverOn(second.name, (c) => c?.name === second.name && !!c.line);
  check(`with a last row of 5 minutes ago ${second.name}'s preview holds her name and her line and nothing else, no time`,
    idle.tile && idle.card?.name === second.name && idle.card?.line === second.line && idle.card?.all === `${second.name}${second.line}`, { ...idle, stamped });
  // 10 round it, the head's 18, 4, the line's 18, 10; the name after the 16 face and 4, to the card's inside, 240.
  check('the card is 60 high with one line, and a name too long is drawn 220 wide and ends in three dots: no hole where the time stood', idle.card?.height === 60 && idle.card?.room === 220 && idle.card?.full.width === 220 && idle.card?.full.cut && idle.card?.full.dots, idle);
  flip(second.session, 'working');
  await until(working, 5000, `${second.name}'s Working`).catch(() => {});
  const busy = await hoverOn(second.name, (c) => c?.line === 'Working...');
  check(`with ${second.name} working, its preview reads Working... in place of its last line`, busy.tile && busy.card?.name === second.name && busy.card?.line === 'Working...', busy);
  flip(second.session, 'idle');
  await until(async () => !(await working()), 5000, `${second.name} idle`).catch(() => {});
  const back = await hoverOn(second.name, (c) => c?.line === second.line);
  check(`control: ${second.name} idle again, its preview shows its line, not Working...`, back.tile && back.card?.line === second.line, back);
  await away();
  stub.rowsBy.set(second.session, kept);
}
