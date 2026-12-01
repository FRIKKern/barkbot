// A reply that is a table or a task list previews as its plain words (chat/previews.ts plainText).
// Before, plainText knew neither form, so a bot whose last reply was a table showed
// '| Name | Size | |---|---|' on its preview card and in its notification. `second`'s stored last
// reply is set to a two-row table, then to a task list, with the `first` bot's page open; its rows
// are put back after.
export async function previewTable({ check, precondition, ev, open, base, mouse, wait, until, tileOf, live, stub, first, second }) {
  const card = () => ev(() => { const c = document.querySelector('.preview'); return c ? { name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null } : null; });
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const kept = stub.rowsBy.get(second.session);
  const hoverWith = async (markdown) => {
    stub.rowsBy.set(second.session, [kept[0], { ...kept[1], role: 'assistant', source_markdown: markdown }]);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await tileOf(second.name)), 15000, `${first.name}'s page`).catch(() => {});
    await away();
    const at = await tileOf(second.name);
    if (!at) return { tile: false };
    await mouse('mouseMoved', ...at);
    await until(async () => { const c = await card(); return c?.name === second.name && !!c.line; }, 8000, `${second.name}'s preview card`).catch(() => {});
    const got = { tile: true, card: await card() };
    await away();
    return got;
  };
  const table = '| Name | Size |\n|---|---|\n| note.txt | 2 KB |\n| todo.md | 1 KB |';
  const tasks = '- [x] Buy bananas\n- [ ] Peel them';
  precondition(`${second.name}'s table and task list carry the | --- and [x] marks her card should not show`, /\|/.test(table) && /---/.test(table) && /\[x\]/.test(tasks), { table, tasks });
  const t = await hoverWith(table);
  check(`${second.name}'s stored last reply is a two-row table: hovering her tile shows its cell words with no | and no ---`, t.tile && t.card?.line === 'Name Size note.txt 2 KB todo.md 1 KB', t);
  const l = await hoverWith(tasks);
  check(`a stored task list shows its items with no [x] or [ ]`, l.tile && l.card?.line === 'Buy bananas Peel them', l);
  stub.rowsBy.set(second.session, kept);
}
