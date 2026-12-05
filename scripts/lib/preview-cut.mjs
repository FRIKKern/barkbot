// A hover preview's line is at most 200 characters and an ellipsis (chat/previews.ts lastMessage).
// Before, the whole plain line went out on every hover, so a reply holding a long log sent all of
// it to the browser for a card that shows one line. Now the line is cut at 200 code points, never
// half an emoji. `session`'s last row's words are swapped here (its seq kept, so the newest seq
// lastMessage remembers stays right for later rules) and put back after.
export async function previewCut({ check, precondition, ev, stub, session }) {
  const kept = stub.rowsBy.get(session) ?? [];
  precondition(`${session}'s conversation has a last row to swap`, kept.length > 0, { rows: kept.length });
  const withLast = (md) => stub.rowsBy.set(session, [...kept.slice(0, -1), { ...kept.at(-1), source_markdown: md }]);
  const read = () => ev(async (id) => { const m = await import('/src/chat/previews.ts'); try { return { line: (await m.lastMessage({ data: { id } })).line }; } catch (e) { return { threw: String(e?.message ?? e) }; } }, session);
  const cps = (s) => Array.from(s ?? '');
  const lone = (s) => /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s ?? '');
  const long = 'x'.repeat(20000);
  withLast(long);
  const big = await read();
  check('a stored reply of 20,000 characters answers a preview line of 201 characters ending in an ellipsis',
    cps(big.line).length === 201 && big.line === 'x'.repeat(200) + '…', { length: big.line?.length, threw: big.threw });
  const emoji = 'a'.repeat(199) + '\u{1F600}' + 'b'.repeat(500);
  withLast(emoji);
  const cut = await read();
  check('an emoji at the cut is whole: 199 letters, the emoji, then the ellipsis, and no half of it',
    cut.line === 'a'.repeat(199) + '\u{1F600}…' && !lone(cut.line), { tail: cut.line?.slice(-6), length: cps(cut.line).length, threw: cut.threw });
  const short = 'y'.repeat(150);
  withLast(short);
  const whole = await read();
  check('control: a 150-character reply comes back whole, with no ellipsis', whole.line === short, { length: whole.line?.length, threw: whole.threw });
  stub.rowsBy.set(session, kept);
}
