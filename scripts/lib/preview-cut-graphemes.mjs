// A hover preview's line is cut at 200 characters (chat/previews.ts previewCut). Before, it counted
// code points, so a flag (two) or a family emoji (five, joined) at the cut lost its tail and left a
// lone regional letter or a joiner before the ellipsis. Now it counts what a reader sees as one
// character. `session`'s last row's words are swapped here and put back after.
export async function previewCutGraphemes({ check, precondition, ev, stub, session }) {
  const kept = stub.rowsBy.get(session) ?? [];
  precondition(`${session}'s conversation has a last row to swap`, kept.length > 0, { rows: kept.length });
  const withLast = (md) => stub.rowsBy.set(session, [...kept.slice(0, -1), { ...kept.at(-1), source_markdown: md }]);
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const head = 'a'.repeat(199);
  // The line before the ellipsis ends in the whole grapheme or in none of it.
  const wholeOrNone = (line, g) => typeof line === 'string' && line.endsWith('…') && [head + g + '…', head + '…'].includes(line);
  for (const [name, g] of [['a Danish flag', '\u{1F1E9}\u{1F1F0}'], ['a family emoji', '\u{1F468}‍\u{1F469}‍\u{1F467}']]) {
    withLast(head + g + 'b'.repeat(500));
    const cut = await read();
    check(`199 letters, ${name}, then 500 more: the preview ends in the whole of it or none before the ellipsis`,
      wholeOrNone(cut.line, g), { tail: cut.line && Array.from(cut.line.slice(-12)).map((c) => c.codePointAt(0).toString(16)), threw: cut.threw });
  }
  const ascii = 'z'.repeat(200);
  withLast(ascii);
  const whole = await read();
  check('control: a 200-character ASCII line comes back whole, with no ellipsis', whole.line === ascii, { length: whole.line?.length, threw: whole.threw });
  stub.rowsBy.set(session, kept);
}
