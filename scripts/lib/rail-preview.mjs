// Hovering a bot's rail tile shows its preview card: the bot's name and its conversation's last
// message on one line (oracle-hover-bot-tile-2). Before, the live page passed no line, so the card
// was always empty. The open bot is another one; `second`'s stored rows end in `stored`, markdown
// whose plain words are `line` (the card shows no ** or ` marks); `none` has no conversation, so its
// card shows its name alone.
export async function railPreview({ check, precondition, ev, mouse, wait, until, tileOf, second, none }) {
  const card = () => ev(() => { const c = document.querySelector('.preview'); return c ? { name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null } : null; });
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const hoverOn = async (n, ready) => {
    const at = await tileOf(n);
    if (!at) return { tile: false };
    await mouse('mouseMoved', ...at);
    await until(async () => ready(await card()), 8000, `${n}'s preview card`).catch(() => {});
    return { tile: true, card: await card() };
  };
  await away();
  precondition('no preview card is up before the hover', (await card()) === null, { card: await card() });
  precondition(`${second.name}'s stored last reply carries markdown marks its card should not show`, second.stored !== second.line && /[*`]/.test(second.stored), second);
  const got = await hoverOn(second.name, (c) => c?.name === second.name && !!c.line);
  check(`hovering ${second.name}'s tile shows its stored last reply on its card, in plain words`, got.tile && got.card?.name === second.name && got.card?.line === second.line, got);
  await away();
  const bare = await hoverOn(none, (c) => c?.name === none);
  await wait(500);
  const settled = { ...bare, card: await card() };
  check(`control: ${none}, with no conversation, shows its name and no line`, settled.tile && settled.card?.name === none && settled.card?.line === '', settled);
  await away();
}
