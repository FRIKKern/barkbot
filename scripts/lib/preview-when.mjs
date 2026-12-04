// A bot's hover preview says when its last message was written, and says Working while its turn
// runs (tips.tsx Preview, chat/when.ts agoWord, chat/previews.ts lastMessage's `at`). Before, the
// card showed only the last line, so a reply from last week and one from a minute ago looked the
// same, and a bot mid-turn showed its previous reply as if it were current.
// `first` is opened; `second`'s stored rows (its line `line`) are stamped 5 min 10 s before now, so
// the page's first preview read brings that time. Then the fleet stream says `second` is working
// (its card reads Working...), then idle (control: its line again).
export async function previewWhen({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, flip, stub, first, second }) {
  const card = () => ev(() => { const c = document.querySelector('.preview'); return c ? { name: c.querySelector('.preview-name')?.textContent ?? null, when: c.querySelector('.preview-when')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null } : null; });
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
  precondition(`${first.name} is open and ${second.name} is not working`, (await live()).header === first.name && !(await working()), await live());
  const idle = await hoverOn(second.name, (c) => c?.name === second.name && !!c.line && !!c.when);
  check(`a stored last row inserted 5 minutes before now shows 5 min ago in ${second.name}'s tile's preview, after its name, over its line`,
    idle.tile && idle.card?.when === '5 min ago' && idle.card?.line === second.line, { ...idle, stamped });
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
