// A Create or rename body a page never sends is refused before Barkpark (app/src/chat/api.ts MALFORMED).
// createBot's validator read d.name first, so a null body threw a TypeError ('Cannot read properties of
// null') that reached the page as a bare 500. Run beside fnShapes: the page is open, and nothing else
// reads or writes prefs while it sits (its only timer asks about the computer).

const MALFORMED = /not in the shape BarkBot sends/;

export async function createShape({ check, precondition, ev, stub }) {
  const call = (cases) => ev(async (c) => {
    const m = await import('/src/chat/api.ts'); const out = {};
    for (const [k, [fn, data]] of Object.entries(c)) { try { out[k] = await m[fn]({ data }); } catch (e) { out[k] = { threw: String(e?.message ?? e) }; } }
    return out;
  }, cases);
  const reached = () => ({ reads: stub.reads, writes: stub.writes.length, made: stub.made.length });

  // Control: a well-shaped body with a blank name gets past the shape check and is refused by the name
  // check, so the refusals below are the shape's own.
  const r0 = reached();
  const ok = await call({
    create: ['createBot', { name: '' }],
    rename: ['renameBot', { id: '00000000-0000-4000-8000-000000000991', name: '' }],
  });
  precondition('a well-shaped Create or rename with a blank name is refused for its name, not its shape, and reaches nothing', Object.values(ok).every((x) => /1 to 200 characters/.test(x?.threw ?? '')) && JSON.stringify(reached()) === JSON.stringify(r0), { ok, r0, now: reached() });

  const bad = await call({
    createNull: ['createBot', null],
    createString: ['createBot', 'Named'],
    createArray: ['createBot', [{ name: 'Named' }]],
    renameNull: ['renameBot', null],
  });
  const all = Object.values(bad).every((x) => MALFORMED.test(x?.threw ?? ''));
  check('createBot with a null body, a string body or an array, and renameBot with a null body, are each refused with the shape line and no prefs read or write reaches the stand-in', all && JSON.stringify(reached()) === JSON.stringify(r0), { bad, r0, now: reached() });
}
