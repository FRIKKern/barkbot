// A bot's rail tile carries its last message and how long ago it came as its aria-description, so a
// screen reader moving along the rail hears what the hover preview shows (Rail.tsx Tile). Before,
// the tile's name held only the bot's name and states, and the preview is a dialog at the page's
// end tied to no tile, so the last line was never heard.
// `second`'s stored last row reads Deploy is green, stamped 5 min 10 s before now; `first` is opened,
// so the page's preview read brings both. `none` has no conversation: its tile has no description.
export async function tileDescription({ check, precondition, ev, open, base, until, live, stub, first, second, none }) {
  const said = (n) => ev((n) => {
    const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    return t ? { tile: true, description: t.getAttribute('aria-description') } : { tile: false };
  }, n);
  const kept = stub.rowsBy.get(second.session) ?? [];
  precondition(`${second.name} has stored rows to stamp`, kept.length > 0, { rows: kept.length });
  const stamped = new Date(Date.now() - 310000).toISOString();
  const rows = kept.map((r) => ({ ...r, inserted_at: stamped }));
  rows[rows.length - 1] = { ...rows[rows.length - 1], role: 'assistant', source_markdown: 'Deploy is green' };
  stub.rowsBy.set(second.session, rows);
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    precondition(`${first.name} is open`, (await live()).header === first.name, await live());
    await until(async () => /Deploy is green/.test((await said(second.name)).description ?? ''), 8000, `${second.name}'s tile description`).catch(() => {});
    const got = await said(second.name);
    check(`with a stored last row Deploy is green, ${second.name}'s tile's aria-description includes Deploy is green and 5 min ago`,
      got.tile && /Deploy is green/.test(got.description ?? '') && /, 5 min ago$/.test(got.description ?? ''), { ...got, stamped });
    const bare = await said(none);
    check(`control: ${none}, a bot with no conversation, has no description on its tile`, bare.tile && bare.description === null, bare);
  } finally {
    stub.rowsBy.set(second.session, kept);
  }
}
