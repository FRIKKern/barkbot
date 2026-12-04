// A hover preview of a long conversation reads its newest rows, not every row (chat/previews.ts
// lastMessage). Before, every preview read asked ?since=0, so a bot with thousands of rows sent its
// whole conversation for one line. Now lastMessage keeps each conversation's newest seq and a repeat
// read asks only after that seq minus 20. `session` is one of ours with a page open; its rows are
// set to 60 here and put back after, with one last read that leaves their newest seq remembered,
// so a later rule's single read stays single. Reads are counted at the stand-in (stub.rowReads).
export async function previewTail({ check, precondition, ev, stub, session }) {
  const rows = Array.from({ length: 60 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Row ${i + 1}.` }));
  const kept = stub.rowsBy.get(session) ?? [];
  stub.rowsBy.set(session, rows);
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const mine = (from) => stub.rowReads.slice(from).filter((r) => r.id === session);
  const r0 = stub.rowReads.length;
  const first = await read();
  const firstReads = mine(r0);
  precondition('the first preview read of the 60-row conversation answers its newest row from one read from 0', first.line === 'Row 60.' && firstReads.length === 1 && firstReads[0].since === 0, { first, reads: firstReads });
  stub.rowsBy.set(session, [...rows, { seq: 61, role: 'assistant', source_markdown: 'The **new** row.' }]);
  const r1 = stub.rowReads.length;
  const second = await read();
  const secondReads = mine(r1);
  check('two preview reads of a 60-row conversation make one read from 0, the second asks after seq 40, and a row added between them is the line the second answers',
    second.line === 'The new row.' && secondReads.length === 1 && secondReads[0].since === 40 && mine(r0).filter((r) => r.since === 0).length === 1,
    { first, second, reads: mine(r0) });
  // Control, and the way back: the rows put back end before seq 41, so the read after 41 has no
  // words and a second read from 0 answers the last line.
  stub.rowsBy.set(session, kept);
  const r2 = stub.rowReads.length;
  const back = await read();
  check('control: when the newest rows hold no words (after seq 41 there are none), the preview reads again from 0 and answers the last line',
    typeof back.line === 'string' && back.line.length > 0 && JSON.stringify(mine(r2).map((r) => r.since)) === '[41,0]', { back, reads: mine(r2) });
}
