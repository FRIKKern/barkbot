// A tile describes the start of the reply and its age. Opening the conversation used to
// replace that start with the whole reply, pushing the age to the end of a long reading.
export async function tileDescription({ check, precondition, ev, open, base, until, live, stub, pickTile, key, first, second, none }) {
  const said = (n) => ev((n) => {
    const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    return t ? { tile: true, description: t.getAttribute('aria-description'), current: t.getAttribute('aria-current') === 'page', focused: t === document.activeElement } : { tile: false };
  }, n);
  const firstRows = stub.rowsBy.get(first.session);
  precondition(`${first.name} has a row to replace`, firstRows?.length > 0, { rows: firstRows?.length });
  const kept = stub.rowsBy.get(second.session) ?? [];
  precondition(`${second.name} has stored rows to stamp`, kept.length > 0, { rows: kept.length });
  const start = 'a'.repeat(199) + '🇳🇴';
  const reply = start + 'b'.repeat(500);
  const expected = start + '…, 5 min ago';
  const stamped = new Date(Date.now() - 310000).toISOString();
  const rows = kept.map((r) => ({ ...r, inserted_at: stamped }));
  rows[rows.length - 1] = { ...rows[rows.length - 1], role: 'assistant', source_markdown: 'Deploy is green' };
  try {
    stub.rowsBy.set(first.session, [{ seq: firstRows.at(-1).seq, role: 'assistant', source_markdown: reply, inserted_at: stamped }]);
    stub.rowsBy.set(second.session, rows);
    await open(`${base}/?bot=${second.id}`);
    const shortShown = () => ev(() => document.querySelector('.transcript')?.textContent.includes('Deploy is green'));
    await until(shortShown, 15000, `${second.name}'s short reply`).catch(() => {});
    const short = await said(second.name);
    precondition(`${second.name} is open with the short reply`, short.current && await shortShown(), short);
    check('the open tile reads a short reply whole, then its age', short.description === 'Deploy is green, 5 min ago', short);

    await until(async () => (await said(first.name)).description, 8000, `${first.name}'s stored preview`).catch(() => {});
    const stored = await said(first.name);
    check(`with ${second.name} open, ${first.name}'s preview ends after the whole flag, then the age`,
      !stored.current && stored.description === expected, stored);

    const picked = await pickTile(first.name, new RegExp(reply));
    precondition(`${first.name}'s full reply is in the transcript`, picked.header === first.name && picked.t.includes(reply), picked);
    // The Main Bot precedes the pinned list. Tab from there, without focusing the expected tile directly.
    await ev(() => document.querySelector('.rail-main .rail-tile')?.focus());
    precondition('the Main Bot has focus before Tab', (await said(none)).focused, await live());
    await key('Tab');
    const opened = await said(first.name);
    precondition(`Tab reached ${first.name}'s current tile`, opened.focused && opened.current, opened);
    check(`after opening ${first.name}, Tab finds the same 199 letters, whole flag, ellipsis and age`,
      opened.description === expected && opened.description === stored.description, opened);

    await until(async () => /Deploy is green/.test((await said(second.name)).description ?? ''), 8000, `${second.name}'s tile description`).catch(() => {});
    const got = await said(second.name);
    check(`with a stored last row Deploy is green, ${second.name}'s tile's aria-description includes Deploy is green and 5 min ago`,
      got.tile && /Deploy is green/.test(got.description ?? '') && /5 min ago/.test(got.description ?? ''), { ...got, stamped });
    const bare = await said(none);
    check(`control: ${none}, a bot with no conversation, has no description on its tile`, bare.tile && bare.description === null, bare);
  } finally {
    stub.rowsBy.set(first.session, firstRows);
    stub.rowsBy.set(second.session, kept);
  }
}
