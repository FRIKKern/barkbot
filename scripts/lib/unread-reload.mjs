// A bot's unread dot outlives a reload (chat/unread-kept.ts, localStorage barkbot.botSeen.<bot id>):
// Ada, then Bea, are opened, so each has a seen time; the stand-in adds a later reply row to Ada;
// a reload on Bea shows Ada's tile as Unread activity and the tab '(1) Bea · BarkBot'; opening Ada
// (a DOM click, so the window keeps no focus) clears both. Control: with no new row, a reload on
// Bea shows no dot. Before, the dots were React state only and every reload cleared them.
// Run on the picking-a-bot stand-in (behaviour.mjs); its rows are put back after; leaves focus on.
export async function unreadReload({ check, precondition, ev, open, reload, base, until, wait, windowFocus, live, stub, first, second }) {
  const ago = (ms) => new Date(Date.now() - ms).toISOString();
  const keptRows = { a: stub.rowsBy.get(first.session), b: stub.rowsBy.get(second.session) };
  const rowsA = [{ seq: 1, role: 'user', source_markdown: 'apples please', inserted_at: ago(120000) }, { seq: 2, role: 'assistant', source_markdown: 'Here are the apples.', inserted_at: ago(60000) }];
  stub.rowsBy.set(first.session, rowsA);
  stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: 'bananas please', inserted_at: ago(120000) }, { seq: 2, role: 'assistant', source_markdown: 'Here are the bananas.', inserted_at: ago(60000) }]);
  const look = () => ev((n) => ({
    title: document.title,
    label: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')).find((l) => l.split(', ')[0] === n) ?? null,
  }), first.name);
  const seen = (id) => ev((id) => localStorage.getItem(`barkbot.botSeen.${id}`), id);
  const onBea = async () => {
    await reload();
    await until(async () => (await live()).header === second.name, 15000, `${second.name}'s page`).catch(() => {});
  };
  try {
    await windowFocus(true);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await seen(first.id)), 15000, `${first.name} seen`).catch(() => {});
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
    await until(async () => (await live()).header === second.name && !!(await seen(second.id)), 10000, `${second.name} seen`).catch(() => {});
    await windowFocus(false);
    precondition(`${first.name} then ${second.name} opened, each with a seen time kept, the window unfocused`, (await live()).header === second.name && !!(await seen(first.id)) && !!(await seen(second.id)) && !(await ev(() => document.hasFocus())), { header: (await live()).header, a: await seen(first.id), b: await seen(second.id) });

    // Control: nothing new for Ada, so a reload shows no dot.
    await onBea();
    await wait(1500);
    const quiet = await look();
    check(`control: with no new row a reload on ${second.name} shows ${first.name}'s tile with no dot and the tab '${second.name} · BarkBot'`, quiet.label === first.name && quiet.title === `${second.name} · BarkBot`, quiet);

    stub.rowsBy.set(first.session, [...rowsA, { seq: 3, role: 'assistant', source_markdown: 'More apples are here.', inserted_at: new Date(Date.now() + 1000).toISOString() }]);
    await onBea();
    await until(async () => /Unread activity/.test((await look()).label ?? ''), 8000, `${first.name}'s dot`).catch(() => {});
    await wait(300);
    const dotted = await look();
    check(`a later reply row in ${first.name}'s conversation: a reload on ${second.name} shows '${first.name}, Unread activity' and the tab '(1) ${second.name} · BarkBot'`, dotted.label === `${first.name}, Unread activity` && dotted.title === `(1) ${second.name} · BarkBot`, dotted);

    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), first.name);
    await until(async () => (await live()).header === first.name && (await look()).title === `${first.name} · BarkBot`, 10000, `${first.name}'s page`).catch(() => {});
    await wait(300);
    const read = { header: (await live()).header, ...(await look()), focus: await ev(() => document.hasFocus()) };
    check(`opening ${first.name} clears its dot and the count: '${first.name} · BarkBot'`, read.header === first.name && read.label === first.name && read.title === `${first.name} · BarkBot` && !read.focus, read);
  } finally {
    if (keptRows.a) stub.rowsBy.set(first.session, keptRows.a); else stub.rowsBy.delete(first.session);
    if (keptRows.b) stub.rowsBy.set(second.session, keptRows.b); else stub.rowsBy.delete(second.session);
    await windowFocus(true);
  }
}
