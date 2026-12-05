// A bot stopped on a question says so on its hover preview, Waiting for you, as its rail tile does
// (Rail.tsx passes the tile's `waiting` to tips.tsx Preview). Before, the card kept the bot's last
// reply, as if nothing needed you. `first` is open; the fleet stream says `second` is blocked, then
// idle. Control: idle, its preview shows its last line (`line`) again.
export async function previewWaiting({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, flip, first, second }) {
  const card = () => ev(() => { const c = document.querySelector('.preview'); return c ? { name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null } : null; });
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hoverOn = async (n, ready) => {
    await away();
    const at = await tileOf(n);
    if (!at) return { tile: false };
    await mouse('mouseMoved', ...at);
    await until(async () => ready(await card()), 8000, `${n}'s preview card`).catch(() => {});
    return { tile: true, card: await card() };
  };
  const asking = async () => (await live()).tiles.some((t) => t.split(', ')[0] === second.name && t.split(', ').includes('Waiting for you'));
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  precondition(`${first.name} is open and ${second.name} is not waiting`, (await live()).header === first.name && !(await asking()), await live());

  // Control first: idle, the card shows the last line.
  const idle = await hoverOn(second.name, (c) => c?.name === second.name && c.line === second.line);
  check(`control: ${second.name} idle, its preview shows its last line`, idle.tile && idle.card?.name === second.name && idle.card?.line === second.line, idle);

  flip(second.session, 'blocked');
  await until(asking, 5000, `${second.name}'s Waiting for you`).catch(() => {});
  const blocked = await hoverOn(second.name, (c) => c?.line === 'Waiting for you');
  check(`${second.name} stopped on a question while ${first.name} is open: hovering her tile shows a preview line reading Waiting for you, not her last line`,
    blocked.tile && blocked.card?.name === second.name && blocked.card?.line === 'Waiting for you', blocked);

  flip(second.session, 'idle');
  await until(async () => !(await asking()), 5000, `${second.name} idle`).catch(() => {});
  const back = await hoverOn(second.name, (c) => c?.line === second.line);
  check(`control: ${second.name} idle again, her preview shows her last line, not Waiting for you`, back.tile && back.card?.line === second.line, back);
  await away();
}
