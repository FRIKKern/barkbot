// A hover preview's cut keeps whole graphemes (chat/previews.ts previewCut). Before, it counted code
// points, so a flag (two) or a family emoji (seven, joiners included) at the 200th place was split:
// a lone regional letter or one person of the family before the ellipsis. `session`'s last row's
// words are swapped here (its seq kept) and put back after.
export async function previewCutGraphemes({ check, precondition, ev, stub, session }) {
  const kept = stub.rowsBy.get(session) ?? [];
  precondition(`${session}'s conversation has a last row to swap`, kept.length > 0, { rows: kept.length });
  const withLast = (md) => stub.rowsBy.set(session, [...kept.slice(0, -1), { ...kept.at(-1), source_markdown: md }]);
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const head = 'a'.repeat(199);
  const wholeOrNone = (line, g) => line === head + g + '…' || line === head + '…';
  try {
    for (const [name, g] of [['a Danish flag', '\u{1F1E9}\u{1F1F0}'], ['a family emoji', '\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}']]) {
      withLast(head + g + 'b'.repeat(500));
      const got = await read();
      check(`199 letters, ${name}, then 500 more: the preview ends in the whole of it or none before the ellipsis`,
        wholeOrNone(got.line, g), { tail: Array.from(got.line?.slice(-16) ?? '').map((c) => c.codePointAt(0).toString(16)), threw: got.threw });
    }
    const ascii = 'z'.repeat(200);
    withLast(ascii);
    const whole = await read();
    check('control: a 200-character line comes back whole, with no ellipsis', whole.line === ascii, { length: whole.line?.length, threw: whole.threw });
  } finally {
    stub.rowsBy.set(session, kept);
  }
}
