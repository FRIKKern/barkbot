// Hovering a bot's rail tile shows its preview card: the bot's name and its conversation's last
// message on one line (oracle-hover-bot-tile-2). Before, the live page passed no line, so the card
// was always empty. The open bot is another one; `second`'s stored rows end in `stored`, markdown
// whose plain words are `line` (the card shows no ** or ` marks); `none` has no conversation, so its
// card shows its name alone.
// Then `second` replies in the background: its rows gain a new last reply and the fleet stream says
// working, then idle. Before, the lines were read once per Home, so its card kept the old line, and
// every pick (which remounts Home) read the other bots' whole conversations again. The preview
// reads (any ?since= that asks for rows) are counted at the stand-in (stub.rowReads).
export async function railPreview({ check, precondition, ev, mouse, click, wait, until, tileOf, live, flip, stub, second, none }) {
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
  const kept = stub.rowsBy.get(second.session), fresh = 'The **ripe** ones are ready.', freshLine = 'The ripe ones are ready.';
  const reads = () => stub.rowReads.filter((r) => r.id === second.session).length;
  stub.rowsBy.set(second.session, [...kept, { ...kept.at(-1), seq: Math.max(...kept.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: fresh }]);
  const stale = await hoverOn(second.name, (c) => c?.name === second.name && !!c.line);
  precondition(`${second.name}'s new reply is stored but its turn has not ended: the card still shows the old line`, stale.card?.line === second.line, stale);
  await away();
  const r0 = reads();
  flip(second.session, 'working');
  await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
  flip(second.session, 'idle');
  await until(async () => reads() > r0, 5000, `${second.name}'s preview read again`).catch(() => {});
  const ended = await hoverOn(second.name, (c) => c?.name === second.name && c.line === freshLine);
  check(`a background bot that finishes a turn shows its new last message on hover (${second.name}'s line read again: ${reads() - r0})`, ended.tile && ended.card?.line === freshLine && reads() - r0 === 1, { ...ended, reads: reads() - r0 });
  await away();
  const all0 = stub.rowReads.length, at = await tileOf(second.name);
  if (at) await click(...at);
  await until(async () => (await live()).header === second.name, 15000, `${second.name}'s page`).catch(() => {});
  await wait(1000);
  const picked = { header: (await live()).header, reads: stub.rowReads.slice(all0) };
  // The pick draws the rail anew under a pointer that has not moved (tips.tsx `pressed`).
  const stays = await card(); await away();
  const back = await hoverOn(second.name, (c) => c?.name === second.name);
  check(`${second.name}'s card does not stay over the page its tile opened, and comes again when the pointer does`, ended.card?.name === second.name && picked.header === second.name && stays === null && back.card?.name === second.name, { stays, back });
  await away();
  check(`control: a pick reads no preview again (picking ${second.name} reads no conversation's every row)`, picked.header === second.name && picked.reads.length === 0, picked);
  stub.rowsBy.set(second.session, kept);
}
